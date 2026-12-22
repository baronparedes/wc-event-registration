begin;

create or replace function public.is_recruitment_reviewer () returns boolean language sql security definer stable
set
  search_path = public as $$
  select public.has_admin_permission('canReviewRecruitment');
$$;

revoke
execute on function public.is_recruitment_reviewer ()
from
  public,
  anon;

grant
execute on function public.is_recruitment_reviewer () to authenticated,
service_role;

create or replace function public.list_rbac_roles () returns table (
  key text,
  label text,
  description text,
  is_system boolean,
  is_assignable boolean,
  permissions text[],
  assigned_user_count bigint,
  created_at timestamptz,
  updated_at timestamptz
) language plpgsql security definer stable
set
  search_path = public as $$
begin
  if not (
    exists (
      select 1
      from public.admins a
      where a.auth_user_id = auth.uid()
    )
    or auth.role() = 'service_role'
    or current_user = 'service_role'
  ) then
    raise exception 'unauthorized';
  end if;

  return query
  with perm_agg as (
    select
      rp.role,
      array_agg(rp.permission order by rp.permission) as permissions
    from public.admin_role_permissions rp
    group by rp.role
  ),
  user_counts as (
    select
      a.role,
      count(*)::bigint as assigned_user_count
    from public.admins a
    group by a.role
  )
  select
    r.key,
    r.label,
    r.description,
    r.is_system,
    r.is_assignable,
    coalesce(p.permissions, '{}'::text[]) as permissions,
    coalesce(u.assigned_user_count, 0::bigint) as assigned_user_count,
    r.created_at,
    r.updated_at
  from public.admin_roles r
  left join perm_agg p on p.role = r.key
  left join user_counts u on u.role = r.key
  order by
    case when r.key = 'super_admin' then 0 else 1 end,
    r.is_system desc,
    lower(r.label) asc;
end;
$$;

revoke
execute on function public.list_rbac_roles ()
from
  public,
  anon,
  authenticated;

grant
execute on function public.list_rbac_roles () to authenticated,
service_role;

commit;
