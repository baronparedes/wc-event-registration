begin;

-- 1. Keyset-paginated, filterable RPC for reading admin_audit_logs
create or replace function public.list_admin_audit_logs (
  p_cursor_created_at timestamptz default null,
  p_cursor_id uuid default null,
  p_limit integer default 50,
  p_action text default null,
  p_resource_type text default null,
  p_resource_id text default null,
  p_actor_email text default null,
  p_source text default null,
  p_request_id text default null,
  p_date_from timestamptz default null,
  p_date_to timestamptz default null,
  p_search text default null
) returns table (
  id uuid,
  admin_id uuid,
  actor_auth_user_id uuid,
  actor_email text,
  actor_role text,
  actor_name text,
  actor_avatar_object_key text,
  action text,
  resource_type text,
  resource_id text,
  request_id text,
  source text,
  metadata jsonb,
  created_at timestamptz
) language plpgsql security definer stable
set
  search_path = public as $$
declare
  v_limit integer := greatest(1, least(coalesce(p_limit, 50), 1000));
  v_action text := nullif(btrim(p_action), '');
  v_resource_type text := nullif(btrim(p_resource_type), '');
  v_resource_id text := nullif(btrim(p_resource_id), '');
  v_actor_email text := nullif(lower(btrim(p_actor_email)), '');
  v_source text := nullif(btrim(p_source), '');
  v_request_id text := nullif(btrim(p_request_id), '');
  v_search text := nullif(btrim(p_search), '');
  v_search_like text := case
    when nullif(btrim(p_search), '') is not null then '%' || replace(replace(btrim(p_search), '%', '\%'), '_', '\_') || '%'
    else null
  end;
begin
  if current_user <> 'service_role'
    and coalesce(auth.role(), '') <> 'service_role'
    and not public.has_admin_permission('canViewAuditLogs') then
    raise exception 'Unauthorized' using errcode = '42501';
  end if;

  return query
  select
    l.id,
    l.admin_id,
    l.actor_auth_user_id,
    l.actor_email,
    l.actor_role,
    u_profile.full_name as actor_name,
    u_profile.avatar_object_key as actor_avatar_object_key,
    l.action,
    l.resource_type,
    l.resource_id,
    l.request_id,
    l.source,
    l.metadata,
    l.created_at
  from
    public.admin_audit_logs l
    left join lateral (
      select
        u.full_name,
        u.avatar_object_key
      from
        public.users u
      where
        l.actor_email is not null
        and lower(u.email) = lower(l.actor_email)
      order by
        u.is_active desc,
        u.created_at desc
      limit 1
    ) u_profile on true
  where
    (
      p_cursor_created_at is null
      or p_cursor_id is null
      or (l.created_at, l.id) < (p_cursor_created_at, p_cursor_id)
    )
    and (v_action is null or l.action = v_action)
    and (v_resource_type is null or l.resource_type = v_resource_type)
    and (v_resource_id is null or l.resource_id = v_resource_id)
    and (v_actor_email is null or lower(l.actor_email) = v_actor_email)
    and (v_source is null or l.source = v_source)
    and (v_request_id is null or l.request_id = v_request_id)
    and (p_date_from is null or l.created_at >= p_date_from)
    and (p_date_to is null or l.created_at <= p_date_to)
    and (
      v_search_like is null
      or l.action ilike v_search_like
      or l.resource_type ilike v_search_like
      or coalesce(l.resource_id, '') ilike v_search_like
      or coalesce(l.actor_email, '') ilike v_search_like
      or coalesce(u_profile.full_name, '') ilike v_search_like
      or coalesce(l.request_id, '') ilike v_search_like
      or coalesce(l.metadata ->> 'title', '') ilike v_search_like
      or coalesce(l.metadata ->> 'full_name', '') ilike v_search_like
      or coalesce(l.metadata ->> 'applicant_name', '') ilike v_search_like
      or coalesce(l.metadata ->> 'slug', '') ilike v_search_like
      or coalesce(l.metadata ->> 'app_slug', '') ilike v_search_like
      or coalesce(l.metadata ->> 'setting_key', '') ilike v_search_like
    )
  order by
    l.created_at desc,
    l.id desc
  limit
    v_limit;
end;
$$;

revoke
execute on function public.list_admin_audit_logs (
  timestamptz,
  uuid,
  integer,
  text,
  text,
  text,
  text,
  text,
  text,
  timestamptz,
  timestamptz,
  text
)
from
  public,
  anon;

grant
execute on function public.list_admin_audit_logs (
  timestamptz,
  uuid,
  integer,
  text,
  text,
  text,
  text,
  text,
  text,
  timestamptz,
  timestamptz,
  text
) to authenticated,
service_role;

-- 2. Facets RPC for dynamic filter dropdowns on /admin/settings/audit-logs
create or replace function public.get_admin_audit_log_facets () returns jsonb language plpgsql security definer stable
set
  search_path = public as $$
declare
  v_actions jsonb;
  v_resource_types jsonb;
  v_actors jsonb;
begin
  if current_user <> 'service_role'
    and coalesce(auth.role(), '') <> 'service_role'
    and not public.has_admin_permission('canViewAuditLogs') then
    raise exception 'Unauthorized' using errcode = '42501';
  end if;

  select coalesce(jsonb_agg(action_item order by action_item), '[]'::jsonb)
  into v_actions
  from (
    select distinct l.action as action_item
    from public.admin_audit_logs l
    where l.action is not null and btrim(l.action) <> ''
  ) a;

  select coalesce(jsonb_agg(rt_item order by rt_item), '[]'::jsonb)
  into v_resource_types
  from (
    select distinct l.resource_type as rt_item
    from public.admin_audit_logs l
    where l.resource_type is not null and btrim(l.resource_type) <> ''
  ) rt;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'email', actor_rows.email,
        'name', actor_rows.full_name,
        'role', actor_rows.actor_role,
        'avatar_object_key', actor_rows.avatar_object_key
      )
      order by coalesce(actor_rows.full_name, actor_rows.email)
    ),
    '[]'::jsonb
  )
  into v_actors
  from (
    select
      distinct_actors.email,
      distinct_actors.actor_role,
      u_profile.full_name,
      u_profile.avatar_object_key
    from (
      select distinct on (lower(l.actor_email))
        lower(btrim(l.actor_email)) as email,
        l.actor_role
      from public.admin_audit_logs l
      where l.actor_email is not null and btrim(l.actor_email) <> ''
      order by lower(l.actor_email), l.created_at desc
    ) distinct_actors
    left join lateral (
      select
        u.full_name,
        u.avatar_object_key
      from
        public.users u
      where
        lower(u.email) = distinct_actors.email
      order by
        u.is_active desc,
        u.created_at desc
      limit 1
    ) u_profile on true
    limit 200
  ) actor_rows;

  return jsonb_build_object(
    'actions', v_actions,
    'resource_types', v_resource_types,
    'actors', v_actors
  );
end;
$$;

revoke
execute on function public.get_admin_audit_log_facets ()
from
  public,
  anon;

grant
execute on function public.get_admin_audit_log_facets () to authenticated,
service_role;

commit;
