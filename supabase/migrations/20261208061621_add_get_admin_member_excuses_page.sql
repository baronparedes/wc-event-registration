begin;

create or replace function public.get_admin_member_excuses_page (
  p_kpi_filter text default 'all',
  p_type_filter text default 'all',
  p_status_filter text default 'all',
  p_search text default null,
  p_limit integer default 25,
  p_offset integer default 0
) returns table (
  id uuid,
  user_id uuid,
  member_id text,
  request_date date,
  start_date date,
  end_date date,
  is_long_leave boolean,
  services text[],
  reason text,
  status text,
  approval_request_id uuid,
  created_at timestamptz,
  updated_at timestamptz,
  user_member_id text,
  user_full_name text,
  user_avatar_object_key text,
  user_role text,
  user_category text,
  user_is_active boolean,
  user_email text,
  total_count bigint
) language plpgsql security definer
set
  search_path = public as $$
declare
  v_today date;
  v_dow integer;
  v_next_sunday date;
  v_returning_soon_end date;
  v_search text;
  v_limit integer;
  v_offset integer;
begin
  if not (
    public.is_admin_viewer()
    or public.is_admin_member_viewer()
    or auth.role() = 'service_role'
    or current_user = 'service_role'
  ) then
    raise exception 'Access denied: Requires admin member viewer role';
  end if;

  v_today := (now() at time zone 'Asia/Manila')::date;
  v_dow := extract(dow from v_today)::integer;
  v_next_sunday := v_today + (case when v_dow = 0 then 0 else 7 - v_dow end);
  v_returning_soon_end := v_today + 14;
  v_search := nullif(trim(coalesce(p_search, '')), '');
  v_limit := greatest(1, least(coalesce(p_limit, 25), 200));
  v_offset := greatest(0, coalesce(p_offset, 0));

  return query
  with filtered as (
    select
      ser.id,
      ser.user_id,
      ser.member_id,
      ser.request_date,
      ser.start_date,
      ser.end_date,
      ser.is_long_leave,
      ser.services,
      ser.reason,
      ser.status,
      ser.approval_request_id,
      ser.created_at,
      ser.updated_at,
      u.member_id as user_member_id,
      u.full_name as user_full_name,
      u.avatar_object_key as user_avatar_object_key,
      u.role as user_role,
      u.category as user_category,
      u.is_active as user_is_active,
      u.email as user_email
    from public.service_excuse_requests ser
    left join public.users u on u.id = ser.user_id
    cross join lateral (
      select
        coalesce(ser.start_date, ser.request_date) as eff_start,
        coalesce(ser.end_date, ser.start_date, ser.request_date) as eff_end
    ) dates
    where
      (
        coalesce(p_kpi_filter, 'all') = 'all'
        or (
          p_kpi_filter = 'on_long_leave'
          and ser.is_long_leave = true
          and ser.status = 'approved'
          and dates.eff_start <= v_today
          and dates.eff_end >= v_today
        )
        or (
          p_kpi_filter = 'upcoming_sunday'
          and ser.status = 'approved'
          and dates.eff_start <= v_next_sunday
          and dates.eff_end >= v_next_sunday
        )
        or (
          p_kpi_filter = 'pending_long_leave'
          and ser.is_long_leave = true
          and ser.status = 'pending'
        )
        or (
          p_kpi_filter = 'returning_soon'
          and ser.is_long_leave = true
          and ser.status = 'approved'
          and dates.eff_end >= v_today
          and dates.eff_end <= v_returning_soon_end
        )
      )
      and (
        coalesce(p_type_filter, 'all') = 'all'
        or (p_type_filter = 'long_leave' and ser.is_long_leave = true)
        or (p_type_filter = 'single_sunday' and ser.is_long_leave = false)
      )
      and (
        coalesce(p_status_filter, 'all') = 'all'
        or (
          p_status_filter = 'active_upcoming'
          and ser.status in ('approved', 'pending')
          and dates.eff_end >= v_today
        )
        or (
          p_status_filter in ('pending', 'approved', 'rejected', 'cancelled')
          and ser.status = p_status_filter
        )
      )
      and (
        v_search is null
        or coalesce(u.full_name, '') ilike '%' || v_search || '%'
        or coalesce(u.member_id, '') ilike '%' || v_search || '%'
        or coalesce(ser.member_id, '') ilike '%' || v_search || '%'
        or coalesce(u.role, '') ilike '%' || v_search || '%'
        or coalesce(u.email, '') ilike '%' || v_search || '%'
        or coalesce(ser.reason, '') ilike '%' || v_search || '%'
        or coalesce(array_to_string(ser.services, ' '), '') ilike '%' || v_search || '%'
      )
  )
  select
    f.id,
    f.user_id,
    f.member_id,
    f.request_date,
    f.start_date,
    f.end_date,
    f.is_long_leave,
    f.services,
    f.reason,
    f.status,
    f.approval_request_id,
    f.created_at,
    f.updated_at,
    f.user_member_id,
    f.user_full_name,
    f.user_avatar_object_key,
    f.user_role,
    f.user_category,
    f.user_is_active,
    f.user_email,
    count(*) over ()::bigint as total_count
  from filtered f
  order by f.created_at desc, f.id desc
  limit v_limit
  offset v_offset;
end;
$$;

revoke
execute on function public.get_admin_member_excuses_page (text, text, text, text, integer, integer)
from
  public,
  anon,
  authenticated;

grant
execute on function public.get_admin_member_excuses_page (text, text, text, text, integer, integer) to authenticated,
service_role;

commit;
