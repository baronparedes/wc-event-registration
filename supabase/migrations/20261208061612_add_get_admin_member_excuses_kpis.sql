begin;

create or replace function public.get_admin_member_excuses_kpis () returns table (
  today_date date,
  next_sunday_date date,
  returning_soon_end_date date,
  currently_on_long_leave_count bigint,
  upcoming_sunday_excuses_count bigint,
  pending_long_leaves_count bigint,
  returning_soon_count bigint,
  total_excuses_count bigint
) language plpgsql security definer
set
  search_path = public as $$
declare
  v_today date;
  v_dow integer;
  v_next_sunday date;
  v_returning_soon_end date;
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

  return query
  with normalized as (
    select
      ser.is_long_leave,
      ser.status,
      coalesce(ser.start_date, ser.request_date) as eff_start,
      coalesce(ser.end_date, ser.start_date, ser.request_date) as eff_end
    from public.service_excuse_requests ser
  )
  select
    v_today as today_date,
    v_next_sunday as next_sunday_date,
    v_returning_soon_end as returning_soon_end_date,
    count(*) filter (
      where n.is_long_leave
        and n.status = 'approved'
        and n.eff_start <= v_today
        and n.eff_end >= v_today
    )::bigint as currently_on_long_leave_count,
    count(*) filter (
      where n.status = 'approved'
        and n.eff_start <= v_next_sunday
        and n.eff_end >= v_next_sunday
    )::bigint as upcoming_sunday_excuses_count,
    count(*) filter (
      where n.is_long_leave
        and n.status = 'pending'
    )::bigint as pending_long_leaves_count,
    count(*) filter (
      where n.is_long_leave
        and n.status = 'approved'
        and n.eff_end >= v_today
        and n.eff_end <= v_returning_soon_end
    )::bigint as returning_soon_count,
    count(*)::bigint as total_excuses_count
  from normalized n;
end;
$$;

revoke
execute on function public.get_admin_member_excuses_kpis ()
from
  public,
  anon,
  authenticated;

grant
execute on function public.get_admin_member_excuses_kpis () to authenticated,
service_role;

commit;
