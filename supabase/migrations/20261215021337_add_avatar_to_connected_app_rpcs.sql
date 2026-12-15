begin;

-- 1. Include full_name and _avatar_object_key in resolve_app_access (service_role only)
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

-- 2. Include avatar_object_key in reconcile_app_members return table
drop function if exists public.reconcile_app_members (text, text[]);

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
