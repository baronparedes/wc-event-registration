-- Migration: Add search_approver_candidates RPC returning both admin users and active registered members
begin;

create or replace function public.search_approver_candidates (
  p_search text default null,
  p_limit int default 50
) returns table (
  auth_user_id uuid,
  member_user_id uuid,
  email text,
  name text,
  role text,
  avatar_object_key text,
  source text
) language plpgsql security definer stable
set
  search_path = public as $$
declare
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_limit int := least(greatest(coalesce(p_limit, 50), 1), 100);
begin
  if not (
    public.has_admin_permission('canReadAdminData')
    or auth.role() = 'service_role'
    or current_user = 'service_role'
  ) then
    raise exception 'unauthorized';
  end if;

  return query
  with admin_candidates as (
    select
      a.auth_user_id,
      m.id as member_user_id,
      btrim(u.email::text) as email,
      coalesce(
        nullif(btrim(m.full_name), ''),
        nullif(btrim(u.raw_user_meta_data ->> 'name'), ''),
        nullif(btrim(u.raw_user_meta_data ->> 'full_name'), ''),
        nullif(btrim(u.raw_user_meta_data ->> 'display_name'), ''),
        split_part(btrim(u.email::text), '@', 1)
      ) as name,
      a.role::text as role,
      m.avatar_object_key,
      'admin'::text as source,
      1 as priority
    from public.admins a
    join auth.users u on u.id = a.auth_user_id
    left join public.users m on lower(btrim(m.email)) = lower(btrim(u.email::text))
    where u.email is not null
      and btrim(u.email::text) <> ''
  ),
  member_candidates as (
    select
      null::uuid as auth_user_id,
      m.id as member_user_id,
      btrim(m.email) as email,
      coalesce(
        nullif(btrim(m.full_name), ''),
        split_part(btrim(m.email), '@', 1)
      ) as name,
      coalesce(nullif(btrim(m.role), ''), 'Member') as role,
      m.avatar_object_key,
      'member'::text as source,
      2 as priority
    from public.users m
    where m.email is not null
      and btrim(m.email) <> ''
      and coalesce(m.is_active, true) = true
  ),
  combined as (
    select * from admin_candidates
    union all
    select * from member_candidates
  ),
  deduped as (
    select distinct on (lower(c.email))
      c.auth_user_id,
      c.member_user_id,
      c.email,
      c.name,
      c.role,
      c.avatar_object_key,
      c.source,
      c.priority
    from combined c
    order by lower(c.email), c.priority asc, c.name asc
  )
  select
    d.auth_user_id,
    d.member_user_id,
    d.email,
    d.name,
    d.role,
    d.avatar_object_key,
    d.source
  from deduped d
  where (
    v_search is null
    or d.name ilike '%' || v_search || '%'
    or d.email ilike '%' || v_search || '%'
    or d.role ilike '%' || v_search || '%'
  )
  order by d.priority asc, d.name asc
  limit v_limit;
end;
$$;

revoke
execute on function public.search_approver_candidates (text, int)
from
  public,
  anon,
  authenticated;

grant
execute on function public.search_approver_candidates (text, int) to authenticated,
service_role;

commit;
