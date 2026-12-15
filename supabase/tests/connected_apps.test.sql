begin;

create temporary table tap_results (name text not null, pass boolean not null) on
commit
drop;

do $$
declare
  v_slug text := 'tap-test-app-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);
  v_enabled_user uuid;
  v_noflag_user uuid;
  v_expired_user uuid;
  v_inactive_user uuid;
  v_enabled_auth uuid := gen_random_uuid();
  v_noflag_auth uuid := gen_random_uuid();
  v_expired_auth uuid := gen_random_uuid();
  v_inactive_auth uuid := gen_random_uuid();
  v_nomember_auth uuid := gen_random_uuid();
  v_res jsonb;
  v_consumed uuid;
  v_key1_id uuid;
  v_third_key_blocked boolean := false;
  v_swept_first integer;
  v_swept_second integer;
  v_bulk_count integer;
  v_reconcile_matched integer;
  v_reconcile_inactive integer;
  v_reconcile_nomatch integer;
begin
  -- 1. RBAC permission check
  insert into tap_results (name, pass)
  values (
    'canManageAppAccess is granted to super_admin, admin, and vmt only',
    (
      select array_agg(role order by role)
      from public.admin_role_permissions
      where permission = 'canManageAppAccess'
    ) = array['admin', 'super_admin', 'vmt']
  );

  -- 2. Strict no-anon privileges & service_role-only RPC enforcement
  insert into tap_results (name, pass)
  values (
    'anon has no privileges on connected_apps tables or resolve_app_access',
    not has_table_privilege('anon', 'public.connected_apps', 'SELECT')
    and not has_table_privilege('anon', 'public.connected_app_keys', 'SELECT')
    and not has_table_privilege('anon', 'public.app_access_grants', 'SELECT')
    and not has_table_privilege('anon', 'public.app_auth_codes', 'SELECT')
    and not has_function_privilege('anon', 'public.resolve_app_access(uuid, text)', 'EXECUTE')
  );

  insert into tap_results (name, pass)
  values (
    'resolve_app_access is executable only by service_role',
    not has_function_privilege('authenticated', 'public.resolve_app_access(uuid, text)', 'EXECUTE')
    and has_function_privilege('service_role', 'public.resolve_app_access(uuid, text)', 'EXECUTE')
  );

  -- 3. Seed isolated test app + fictional members + auth users
  insert into public.connected_apps (slug, name, redirect_urls, allowed_roles, is_active)
  values (
    v_slug,
    'TAP Test App',
    array['http://localhost:4318/auth/welcome-hub/callback'],
    array['operator'],
    true
  );

  -- 4. Max 2 active keys enforcement + rotation after revoke
  insert into public.connected_app_keys (app_slug, key_hash, key_prefix, label)
  values (v_slug, md5(v_slug || ':k1'), 'wh_app_tap1', 'Key 1')
  returning id into v_key1_id;

  insert into public.connected_app_keys (app_slug, key_hash, key_prefix, label)
  values (v_slug, md5(v_slug || ':k2'), 'wh_app_tap2', 'Key 2');

  begin
    insert into public.connected_app_keys (app_slug, key_hash, key_prefix, label)
    values (v_slug, md5(v_slug || ':k3'), 'wh_app_tap3', 'Key 3');
  exception when sqlstate '22023' then
    v_third_key_blocked := true;
  end;

  insert into tap_results (name, pass)
  values ('Third active API key is rejected with SQLSTATE 22023', v_third_key_blocked);

  update public.connected_app_keys set revoked_at = now() where id = v_key1_id;
  insert into public.connected_app_keys (app_slug, key_hash, key_prefix, label)
  values (v_slug, md5(v_slug || ':k3'), 'wh_app_tap3', 'Key 3 after revoke');

  insert into tap_results (name, pass)
  values (
    'Revoking one key allows creating a replacement active key',
    (select count(*) from public.connected_app_keys where app_slug = v_slug and revoked_at is null) = 2
  );

  -- Create fictional members and auth.users rows
  insert into public.users (member_id, full_name, email, is_active)
  values ('TAP-MEM-1-' || v_slug, 'Tap Enabled', 'tap.enabled.' || v_slug || '@example.test', true)
  returning id into v_enabled_user;

  insert into public.users (member_id, full_name, email, is_active)
  values ('TAP-MEM-2-' || v_slug, 'Tap Noflag', 'tap.noflag.' || v_slug || '@example.test', true)
  returning id into v_noflag_user;

  insert into public.users (member_id, full_name, email, is_active)
  values ('TAP-MEM-3-' || v_slug, 'Tap Expired', 'tap.expired.' || v_slug || '@example.test', true)
  returning id into v_expired_user;

  insert into public.users (member_id, full_name, email, is_active)
  values ('TAP-MEM-4-' || v_slug, 'Tap Inactive', 'tap.inactive.' || v_slug || '@example.test', false)
  returning id into v_inactive_user;

  insert into auth.users (id, email, email_confirmed_at, aud, role)
  values
    (v_enabled_auth, 'tap.enabled.' || v_slug || '@example.test', now(), 'authenticated', 'authenticated'),
    (v_noflag_auth, 'tap.noflag.' || v_slug || '@example.test', now(), 'authenticated', 'authenticated'),
    (v_expired_auth, 'tap.expired.' || v_slug || '@example.test', now(), 'authenticated', 'authenticated'),
    (v_inactive_auth, 'tap.inactive.' || v_slug || '@example.test', now(), 'authenticated', 'authenticated'),
    (v_nomember_auth, 'tap.nomember.' || v_slug || '@example.test', now(), 'authenticated', 'authenticated');

  insert into public.app_access_grants (user_id, app_slug, enabled, roles, expires_at)
  values
    (v_enabled_user, v_slug, true, array['operator'], null),
    (v_expired_user, v_slug, true, array['operator'], now() - interval '1 hour'),
    (v_inactive_user, v_slug, true, array['operator'], null);

  -- 5. link_member_auth_user + resolve_app_access decision matrix
  perform public.link_member_auth_user(v_enabled_auth);

  v_res := public.resolve_app_access(v_enabled_auth, v_slug);
  insert into tap_results (name, pass)
  values (
    'resolve_app_access allows active granted member with cache_ttl_seconds = 300',
    (v_res -> 'access' ->> 'enabled')::boolean is true
    and (v_res ->> 'cache_ttl_seconds')::int = 300
    and v_res ->> 'reason' is null
  );

  v_res := public.resolve_app_access(v_noflag_auth, v_slug);
  insert into tap_results (name, pass)
  values (
    'resolve_app_access denies ungranted member with reason = not_granted',
    (v_res -> 'access' ->> 'enabled')::boolean is false
    and v_res ->> 'reason' = 'not_granted'
    and (v_res ->> 'cache_ttl_seconds')::int = 0
  );

  v_res := public.resolve_app_access(v_expired_auth, v_slug);
  insert into tap_results (name, pass)
  values (
    'resolve_app_access denies expired grant with reason = expired',
    (v_res -> 'access' ->> 'enabled')::boolean is false
    and v_res ->> 'reason' = 'expired'
  );

  v_res := public.resolve_app_access(v_inactive_auth, v_slug);
  insert into tap_results (name, pass)
  values (
    'resolve_app_access denies inactive member with reason = inactive_member',
    (v_res -> 'access' ->> 'enabled')::boolean is false
    and v_res ->> 'reason' = 'inactive_member'
  );

  v_res := public.resolve_app_access(v_nomember_auth, v_slug);
  insert into tap_results (name, pass)
  values (
    'resolve_app_access denies user with no member profile with reason = no_member',
    (v_res -> 'access' ->> 'enabled')::boolean is false
    and v_res ->> 'reason' = 'no_member'
  );

  -- 6. One-time code consumption, redirect_uri mismatch, and replay protection
  insert into public.app_auth_codes (code_hash, app_slug, auth_user_id, redirect_uri)
  values ('tap-hash-' || v_slug, v_slug, v_enabled_auth, 'http://localhost:4318/auth/welcome-hub/callback');

  v_consumed := public.consume_app_auth_code('tap-hash-' || v_slug, v_slug, 'https://evil.example/cb');
  insert into tap_results (name, pass)
  values ('consume_app_auth_code rejects mismatched redirect_uri', v_consumed is null);

  v_consumed := public.consume_app_auth_code('tap-hash-' || v_slug, v_slug, 'http://localhost:4318/auth/welcome-hub/callback');
  insert into tap_results (name, pass)
  values (
    'consume_app_auth_code consumes valid code once and records app_user_links',
    v_consumed = v_enabled_auth
    and exists (
      select 1 from public.app_user_links
      where app_slug = v_slug and auth_user_id = v_enabled_auth
    )
  );

  v_consumed := public.consume_app_auth_code('tap-hash-' || v_slug, v_slug, 'http://localhost:4318/auth/welcome-hub/callback');
  insert into tap_results (name, pass)
  values ('consume_app_auth_code rejects replayed code', v_consumed is null);

  -- 7. Expiry sweeper idempotency
  select public.sweep_expired_app_access_grants() into v_swept_first;
  select public.sweep_expired_app_access_grants() into v_swept_second;
  insert into tap_results (name, pass)
  values (
    'sweep_expired_app_access_grants marks expired grants once and is idempotent',
    v_swept_first >= 1 and v_swept_second = 0
  );

  -- 8. Admin RPCs (reconcile_app_members + bulk_set_app_access) as service_role
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);

  select
    count(*) filter (where status = 'matched'),
    count(*) filter (where status = 'inactive'),
    count(*) filter (where status = 'no_match')
  into v_reconcile_matched, v_reconcile_inactive, v_reconcile_nomatch
  from public.reconcile_app_members(
    v_slug,
    array[
      'tap.enabled.' || v_slug || '@example.test',
      'tap.inactive.' || v_slug || '@example.test',
      'tap.missing.' || v_slug || '@example.test'
    ]
  );

  insert into tap_results (name, pass)
  values (
    'reconcile_app_members classifies matched, inactive, and no_match emails',
    v_reconcile_matched = 1 and v_reconcile_inactive = 1 and v_reconcile_nomatch = 1
  );

  select public.bulk_set_app_access(v_slug, array[v_noflag_user], true, array['operator'], null)
  into v_bulk_count;

  insert into tap_results (name, pass)
  values (
    'bulk_set_app_access enables grant for selected members',
    v_bulk_count = 1
    and exists (
      select 1 from public.app_access_grants
      where user_id = v_noflag_user and app_slug = v_slug and enabled = true
    )
  );

  -- 9. App deactivation revokes access with reason = app_disabled
  update public.connected_apps set is_active = false where slug = v_slug;
  v_res := public.resolve_app_access(v_enabled_auth, v_slug);
  insert into tap_results (name, pass)
  values (
    'resolve_app_access denies access with reason = app_disabled when app is inactive',
    (v_res -> 'access' ->> 'enabled')::boolean is false
    and v_res ->> 'reason' = 'app_disabled'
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
