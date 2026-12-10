begin;

create temporary table tap_results (name text not null, pass boolean not null) on
commit
drop;

do $$
declare
  v_key text := 'test:distributed-rate-limit:' || gen_random_uuid()::text;
  v_first record;
  v_second record;
  v_third record;
  v_after_reset record;
  v_deleted integer;
begin
  -- First hit allowed (remaining = 1)
  select * into v_first from public.check_and_increment_rate_limit(v_key, 60000, 2);
  insert into tap_results (name, pass)
  values (
    'First hit within window is allowed with remaining = 1',
    v_first.allowed is true and v_first.remaining = 1 and v_first.retry_after_seconds = 0
  );

  -- Second hit allowed (remaining = 0)
  select * into v_second from public.check_and_increment_rate_limit(v_key, 60000, 2);
  insert into tap_results (name, pass)
  values (
    'Second hit at max_hits is allowed with remaining = 0',
    v_second.allowed is true and v_second.remaining = 0 and v_second.retry_after_seconds = 0
  );

  -- Third hit blocked (retry_after_seconds >= 1)
  select * into v_third from public.check_and_increment_rate_limit(v_key, 60000, 2);
  insert into tap_results (name, pass)
  values (
    'Third hit exceeding max_hits is blocked with retry_after_seconds >= 1',
    v_third.allowed is false and v_third.remaining = 0 and v_third.retry_after_seconds >= 1
  );

  -- Simulate expired window and verify automatic rollover
  update public.edge_rate_limit_buckets
  set window_expires_at = now() - interval '1 second'
  where bucket_key = v_key;

  select * into v_after_reset from public.check_and_increment_rate_limit(v_key, 60000, 2);
  insert into tap_results (name, pass)
  values (
    'Expired window resets hit count to 1 and allows request',
    v_after_reset.allowed is true and v_after_reset.remaining = 1 and v_after_reset.retry_after_seconds = 0
  );

  -- Verify cleanup deletes stale expired buckets without deleting active buckets
  insert into public.edge_rate_limit_buckets (bucket_key, hit_count, window_expires_at)
  values (v_key || ':stale', 5, now() - interval '10 minutes');

  v_deleted := public.cleanup_expired_edge_rate_limit_buckets();
  insert into tap_results (name, pass)
  values (
    'cleanup_expired_edge_rate_limit_buckets removes stale rows and keeps active rows',
    v_deleted >= 1
    and not exists (select 1 from public.edge_rate_limit_buckets where bucket_key = v_key || ':stale')
    and exists (select 1 from public.edge_rate_limit_buckets where bucket_key = v_key)
  );

  -- Verify anon and authenticated roles have no execute privilege on rate limit RPC
  insert into tap_results (name, pass)
  values (
    'check_and_increment_rate_limit is restricted to service_role only',
    not has_function_privilege('anon', 'public.check_and_increment_rate_limit(text, integer, integer)', 'EXECUTE')
    and not has_function_privilege('authenticated', 'public.check_and_increment_rate_limit(text, integer, integer)', 'EXECUTE')
    and has_function_privilege('service_role', 'public.check_and_increment_rate_limit(text, integer, integer)', 'EXECUTE')
  );
end $$;

select
  extensions.plan (
    (
      select
        count(*)::integer
      from
        tap_results
    )
  );

select
  extensions.ok (pass, name)
from
  tap_results
order by
  name;

select
  *
from
  extensions.finish ();

rollback;
