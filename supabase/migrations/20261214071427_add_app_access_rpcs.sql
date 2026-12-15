begin;

-- 1. Core decision RPC (service_role only)
create or replace function public.resolve_app_access (p_auth_user_id uuid, p_app_slug text) returns jsonb language plpgsql security definer
set
  search_path = public,
  auth as $$
declare
  v_auth_email text;
  v_email_verified boolean := false;
  v_app_active boolean;
  v_member_count integer := 0;
  v_user_id uuid;
  v_member_id text;
  v_full_name text;
  v_avatar_object_key text;
  v_member_active boolean := false;
  v_grant_enabled boolean := false;
  v_grant_roles text[] := '{}'::text[];
  v_grant_expires_at timestamptz := null;
  v_reason text := null;
  v_access_enabled boolean := false;
  v_cache_ttl integer := 0;
begin
  -- Look up auth user
  select au.email, (au.email_confirmed_at is not null)
  into v_auth_email, v_email_verified
  from auth.users au
  where au.id = p_auth_user_id;

  -- Look up connected app
  select ca.is_active
  into v_app_active
  from public.connected_apps ca
  where ca.slug = p_app_slug;

  -- Look up member: auth_user_id first, then fallback to case-insensitive email match
  select u.id, u.member_id, u.full_name, u.avatar_object_key, coalesce(u.is_active, false)
  into v_user_id, v_member_id, v_full_name, v_avatar_object_key, v_member_active
  from public.users u
  where u.auth_user_id = p_auth_user_id
  limit 1;

  if v_user_id is null and v_auth_email is not null then
    select count(*)
    into v_member_count
    from public.users u
    where lower(u.email) = lower(v_auth_email);

    if v_member_count = 1 then
      select u.id, u.member_id, u.full_name, u.avatar_object_key, coalesce(u.is_active, false)
      into v_user_id, v_member_id, v_full_name, v_avatar_object_key, v_member_active
      from public.users u
      where lower(u.email) = lower(v_auth_email)
      limit 1;
    end if;
  end if;

  -- Evaluate decision rules in strict fail-closed order
  if v_app_active is distinct from true then
    v_reason := 'app_disabled';
  elsif v_user_id is null and v_member_count > 1 then
    v_reason := 'ambiguous_member';
  elsif v_user_id is null then
    v_reason := 'no_member';
  elsif not v_member_active then
    v_reason := 'inactive_member';
  else
    select g.enabled, coalesce(g.roles, '{}'::text[]), g.expires_at
    into v_grant_enabled, v_grant_roles, v_grant_expires_at
    from public.app_access_grants g
    where g.user_id = v_user_id
      and g.app_slug = p_app_slug;

    if not found or not coalesce(v_grant_enabled, false) then
      v_reason := 'not_granted';
      v_grant_roles := '{}'::text[];
      v_grant_expires_at := null;
    elsif v_grant_expires_at is not null and v_grant_expires_at <= now() then
      v_reason := 'expired';
      v_grant_roles := '{}'::text[];
    else
      v_access_enabled := true;
      v_reason := null;
      v_cache_ttl := 300;
    end if;
  end if;

  return jsonb_build_object(
    'app', p_app_slug,
    'auth_user_id', p_auth_user_id,
    'email', v_auth_email,
    'email_verified', v_email_verified,
    'member_id', v_member_id,
    'full_name', v_full_name,
    'member_active', v_member_active,
    'access', jsonb_build_object(
      'enabled', v_access_enabled,
      'roles', to_jsonb(coalesce(v_grant_roles, '{}'::text[])),
      'expires_at', v_grant_expires_at
    ),
    'reason', v_reason,
    'cache_ttl_seconds', v_cache_ttl,
    '_user_id', v_user_id,
    '_avatar_object_key', v_avatar_object_key
  );
end;
$$;

revoke
execute on function public.resolve_app_access (uuid, text)
from
  public,
  anon,
  authenticated;

grant
execute on function public.resolve_app_access (uuid, text) to service_role;

-- 2. Populate users.auth_user_id on first verified sign-in (service_role only)
create or replace function public.link_member_auth_user (p_auth_user_id uuid) returns uuid language plpgsql security definer
set
  search_path = public,
  auth as $$
declare
  v_existing_user_id uuid;
  v_auth_email text;
  v_email_verified boolean;
  v_match_count integer;
  v_target_user_id uuid;
begin
  select u.id into v_existing_user_id
  from public.users u
  where u.auth_user_id = p_auth_user_id
  limit 1;

  if v_existing_user_id is not null then
    return v_existing_user_id;
  end if;

  select au.email, (au.email_confirmed_at is not null)
  into v_auth_email, v_email_verified
  from auth.users au
  where au.id = p_auth_user_id;

  if v_auth_email is null or not coalesce(v_email_verified, false) then
    return null;
  end if;

  select count(*)
  into v_match_count
  from public.users u
  where lower(u.email) = lower(v_auth_email);

  if v_match_count <> 1 then
    return null;
  end if;

  update public.users u
  set auth_user_id = p_auth_user_id
  where lower(u.email) = lower(v_auth_email)
    and u.is_active = true
    and u.auth_user_id is null
  returning u.id into v_target_user_id;

  return v_target_user_id;
end;
$$;

revoke
execute on function public.link_member_auth_user (uuid)
from
  public,
  anon,
  authenticated;

grant
execute on function public.link_member_auth_user (uuid) to service_role;

-- 3. Atomically consume one-time auth code and record app_user_links (service_role only)
create or replace function public.consume_app_auth_code (
  p_code_hash text,
  p_app_slug text,
  p_redirect_uri text
) returns uuid language plpgsql security definer
set
  search_path = public as $$
declare
  v_auth_user_id uuid;
begin
  update public.app_auth_codes c
  set consumed_at = now()
  where c.code_hash = p_code_hash
    and c.app_slug = p_app_slug
    and c.redirect_uri = p_redirect_uri
    and c.consumed_at is null
    and c.expires_at > now()
  returning c.auth_user_id into v_auth_user_id;

  if v_auth_user_id is null then
    return null;
  end if;

  insert into public.app_user_links (app_slug, auth_user_id, first_linked_at, last_exchanged_at)
  values (p_app_slug, v_auth_user_id, now(), now())
  on conflict (app_slug, auth_user_id) do update
  set last_exchanged_at = now();

  return v_auth_user_id;
end;
$$;

revoke
execute on function public.consume_app_auth_code (text, text, text)
from
  public,
  anon,
  authenticated;

grant
execute on function public.consume_app_auth_code (text, text, text) to service_role;

-- 4. Admin RPC: fetch all connected apps and current grants for a specific member
create or replace function public.get_member_app_access (p_user_id uuid) returns table (
  app_slug text,
  app_name text,
  app_description text,
  app_is_active boolean,
  allowed_roles text[],
  grant_id uuid,
  enabled boolean,
  roles text[],
  expires_at timestamptz,
  updated_by uuid,
  updated_at timestamptz
) language plpgsql security definer
set
  search_path = public as $$
begin
  if coalesce(auth.role(), '') <> 'service_role'
     and current_user <> 'service_role'
     and session_user <> 'service_role'
     and not public.has_admin_permission('canManageAppAccess') then
    raise exception 'Forbidden: canManageAppAccess permission required' using errcode = '42501';
  end if;

  return query
  select
    ca.slug as app_slug,
    ca.name as app_name,
    ca.description as app_description,
    ca.is_active as app_is_active,
    ca.allowed_roles,
    g.id as grant_id,
    coalesce(g.enabled, false) as enabled,
    coalesce(g.roles, '{}'::text[]) as roles,
    g.expires_at,
    g.updated_by,
    g.updated_at
  from public.connected_apps ca
  left join public.app_access_grants g
    on g.app_slug = ca.slug
    and g.user_id = p_user_id
  order by ca.name asc;
end;
$$;

revoke
execute on function public.get_member_app_access (uuid)
from
  public,
  anon,
  authenticated;

grant
execute on function public.get_member_app_access (uuid) to authenticated,
service_role;

-- 5. Member RPC: fetch active connected apps the signed-in member has enabled access to
create or replace function public.get_my_connected_apps () returns table (
  slug text,
  name text,
  description text,
  icon_url text,
  launch_url text,
  roles text[],
  expires_at timestamptz
) language plpgsql security definer
set
  search_path = public as $$
declare
  v_user_id uuid;
  v_jwt_email text;
  v_match_count integer;
begin
  select u.id into v_user_id
  from public.users u
  where u.auth_user_id = auth.uid()
    and u.is_active = true
  limit 1;

  if v_user_id is null then
    v_jwt_email := auth.jwt() ->> 'email';
    if v_jwt_email is not null then
      select count(*) into v_match_count
      from public.users u
      where lower(u.email) = lower(v_jwt_email);

      if v_match_count = 1 then
        select u.id into v_user_id
        from public.users u
        where lower(u.email) = lower(v_jwt_email)
          and u.is_active = true
        limit 1;
      end if;
    end if;
  end if;

  if v_user_id is null then
    return;
  end if;

  return query
  select
    ca.slug,
    ca.name,
    ca.description,
    ca.icon_url,
    ca.launch_url,
    g.roles,
    g.expires_at
  from public.app_access_grants g
  join public.connected_apps ca on ca.slug = g.app_slug
  where g.user_id = v_user_id
    and g.enabled = true
    and ca.is_active = true
    and (g.expires_at is null or g.expires_at > now())
  order by ca.name asc;
end;
$$;

revoke
execute on function public.get_my_connected_apps ()
from
  public,
  anon,
  authenticated;

grant
execute on function public.get_my_connected_apps () to authenticated,
service_role;

-- 6. Admin RPC: bulk set app access for multiple members
create or replace function public.bulk_set_app_access (
  p_app_slug text,
  p_user_ids uuid[],
  p_enabled boolean,
  p_roles text[] default null,
  p_expires_at timestamptz default null
) returns integer language plpgsql security definer
set
  search_path = public as $$
declare
  v_actor_id uuid;
  v_default_roles text[];
  v_effective_roles text[];
  v_count integer := 0;
begin
  if coalesce(auth.role(), '') <> 'service_role'
     and current_user <> 'service_role'
     and session_user <> 'service_role'
     and not public.has_admin_permission('canManageAppAccess') then
    raise exception 'Forbidden: canManageAppAccess permission required' using errcode = '42501';
  end if;

  select allowed_roles into v_default_roles
  from public.connected_apps
  where slug = p_app_slug;

  if not found then
    raise exception 'Connected app % not found', p_app_slug using errcode = '22023';
  end if;

  v_actor_id := auth.uid();
  v_effective_roles := coalesce(
    p_roles,
    case when p_enabled then coalesce(v_default_roles, '{}'::text[]) else '{}'::text[] end
  );

  insert into public.app_access_grants (user_id, app_slug, enabled, roles, expires_at, updated_by)
  select
    u.id,
    p_app_slug,
    p_enabled,
    v_effective_roles,
    p_expires_at,
    v_actor_id
  from public.users u
  where u.id = any(p_user_ids)
  on conflict (user_id, app_slug) do update
  set
    enabled = excluded.enabled,
    roles = excluded.roles,
    expires_at = excluded.expires_at,
    updated_by = excluded.updated_by,
    updated_at = now();

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke
execute on function public.bulk_set_app_access (text, uuid[], boolean, text[], timestamptz)
from
  public,
  anon,
  authenticated;

grant
execute on function public.bulk_set_app_access (text, uuid[], boolean, text[], timestamptz) to authenticated,
service_role;

-- 7. Admin RPC: reconcile external email list against Welcome Hub members
create or replace function public.reconcile_app_members (p_app_slug text, p_emails text[]) returns table (
  email text,
  status text,
  user_id uuid,
  member_id text,
  full_name text,
  avatar_object_key text,
  currently_enabled boolean
) language plpgsql security definer
set
  search_path = public as $$
begin
  if coalesce(auth.role(), '') <> 'service_role'
     and current_user <> 'service_role'
     and session_user <> 'service_role'
     and not public.has_admin_permission('canManageAppAccess') then
    raise exception 'Forbidden: canManageAppAccess permission required' using errcode = '42501';
  end if;

  return query
  with normalized_emails as (
    select distinct lower(trim(e)) as clean_email
    from unnest(coalesce(p_emails, '{}'::text[])) as e
    where trim(e) <> ''
  ),
  member_matches as (
    select
      ne.clean_email,
      count(u.id) as match_count,
      (array_agg(u.id order by u.created_at asc))[1] as first_user_id,
      (array_agg(u.member_id order by u.created_at asc))[1] as first_member_id,
      (array_agg(u.full_name order by u.created_at asc))[1] as first_full_name,
      (array_agg(u.avatar_object_key order by u.created_at asc))[1] as first_avatar_object_key,
      (array_agg(coalesce(u.is_active, false) order by u.created_at asc))[1] as first_is_active
    from normalized_emails ne
    left join public.users u on lower(u.email) = ne.clean_email
    group by ne.clean_email
  )
  select
    mm.clean_email as email,
    case
      when mm.match_count = 0 then 'no_match'
      when mm.match_count > 1 then 'ambiguous'
      when not mm.first_is_active then 'inactive'
      else 'matched'
    end as status,
    case when mm.match_count = 1 then mm.first_user_id else null end as user_id,
    case when mm.match_count = 1 then mm.first_member_id else null end as member_id,
    case when mm.match_count = 1 then mm.first_full_name else null end as full_name,
    case when mm.match_count = 1 then mm.first_avatar_object_key else null end as avatar_object_key,
    coalesce(g.enabled, false) as currently_enabled
  from member_matches mm
  left join public.app_access_grants g
    on mm.match_count = 1
    and g.user_id = mm.first_user_id
    and g.app_slug = p_app_slug
  order by mm.clean_email asc;
end;
$$;

revoke
execute on function public.reconcile_app_members (text, text[])
from
  public,
  anon,
  authenticated;

grant
execute on function public.reconcile_app_members (text, text[]) to authenticated,
service_role;

commit;
