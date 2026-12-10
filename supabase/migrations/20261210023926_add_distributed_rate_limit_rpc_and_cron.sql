begin;

create or replace function public.check_and_increment_rate_limit (
  p_key text,
  p_window_ms integer,
  p_max_hits integer
) returns table (
  allowed boolean,
  remaining integer,
  retry_after_seconds integer
) language plpgsql security definer
set
  search_path = public as $$
declare
  v_now timestamptz := clock_timestamp();
  v_window_seconds double precision := greatest(p_window_ms, 1) / 1000.0;
  v_max_hits integer := greatest(p_max_hits, 1);
  v_hit_count integer;
  v_window_expires_at timestamptz;
begin
  if p_key is null or btrim(p_key) = '' then
    raise exception 'Rate limit key is required';
  end if;

  insert into public.edge_rate_limit_buckets (
    bucket_key,
    hit_count,
    window_expires_at,
    updated_at
  )
  values (
    p_key,
    1,
    v_now + make_interval(secs => v_window_seconds),
    v_now
  )
  on conflict (bucket_key) do update
  set
    hit_count = case
      when public.edge_rate_limit_buckets.window_expires_at <= v_now then 1
      else public.edge_rate_limit_buckets.hit_count + 1
    end,
    window_expires_at = case
      when public.edge_rate_limit_buckets.window_expires_at <= v_now
        then v_now + make_interval(secs => v_window_seconds)
      else public.edge_rate_limit_buckets.window_expires_at
    end,
    updated_at = v_now
  returning
    public.edge_rate_limit_buckets.hit_count,
    public.edge_rate_limit_buckets.window_expires_at
  into
    v_hit_count,
    v_window_expires_at;

  return query
  select
    (v_hit_count <= v_max_hits) as allowed,
    greatest(0, v_max_hits - v_hit_count) as remaining,
    case
      when v_hit_count > v_max_hits then greatest(
        1,
        ceil(extract(epoch from (v_window_expires_at - v_now)))::integer
      )
      else 0
    end as retry_after_seconds;
end;
$$;

revoke
execute on function public.check_and_increment_rate_limit (text, integer, integer)
from
  public,
  anon,
  authenticated;

grant
execute on function public.check_and_increment_rate_limit (text, integer, integer) to service_role;

create or replace function public.cleanup_expired_edge_rate_limit_buckets () returns integer language plpgsql security definer
set
  search_path = public as $$
declare
  v_deleted integer;
begin
  delete from public.edge_rate_limit_buckets
  where window_expires_at < now() - interval '5 minutes';

  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

revoke
execute on function public.cleanup_expired_edge_rate_limit_buckets ()
from
  public,
  anon,
  authenticated;

grant
execute on function public.cleanup_expired_edge_rate_limit_buckets () to service_role;

do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    begin
      perform cron.unschedule('cleanup_expired_edge_rate_limit_buckets');
    exception when others then
      null;
    end;

    perform cron.schedule(
      'cleanup_expired_edge_rate_limit_buckets',
      '0 * * * *',
      $cron$select public.cleanup_expired_edge_rate_limit_buckets();$cron$
    );
  end if;
end $$;

commit;
