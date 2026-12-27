begin;

create temporary table tap_results (name text not null, pass boolean not null) on
commit
drop;

do $$
declare
  v_suffix text := substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);
  v_super_auth uuid := gen_random_uuid();
  v_admin_auth uuid := gen_random_uuid();
  v_super_admin_id uuid;
  v_admin_id uuid;
  v_app_slug text := 'tap-audit-app-' || v_suffix;
  v_key_id uuid;
  v_event_id uuid;
  v_audit_row record;
  v_count_before integer;
  v_count_after integer;
  v_admin_rpc_denied boolean := false;
  v_admin_facets_denied boolean := false;
  v_super_rpc_count integer;
  v_facets jsonb;
  v_immutable_blocked boolean := false;
begin
  -- 1. RBAC grant verification: canViewAuditLogs is strictly super_admin only
  insert into tap_results (name, pass)
  values (
    'canViewAuditLogs is granted strictly to super_admin only',
    (
      select array_agg(role order by role)
      from public.admin_role_permissions
      where permission = 'canViewAuditLogs'
    ) = array['super_admin']
  );

  -- 2. Table privilege verification: no direct client INSERT/UPDATE/DELETE
  insert into tap_results (name, pass)
  values (
    'anon has zero privileges and authenticated has no write privileges on admin_audit_logs',
    not has_table_privilege('anon', 'public.admin_audit_logs', 'SELECT')
    and not has_table_privilege('anon', 'public.admin_audit_logs', 'INSERT')
    and has_table_privilege('authenticated', 'public.admin_audit_logs', 'SELECT')
    and not has_table_privilege('authenticated', 'public.admin_audit_logs', 'INSERT')
    and not has_table_privilege('authenticated', 'public.admin_audit_logs', 'UPDATE')
    and not has_table_privilege('authenticated', 'public.admin_audit_logs', 'DELETE')
  );

  -- 3. Seed isolated super_admin and admin actors
  insert into auth.users (id, email, email_confirmed_at, aud, role)
  values
    (v_super_auth, 'tap.super.' || v_suffix || '@example.test', now(), 'authenticated', 'authenticated'),
    (v_admin_auth, 'tap.admin.' || v_suffix || '@example.test', now(), 'authenticated', 'authenticated');

  insert into public.admins (auth_user_id, role)
  values (v_super_auth, 'super_admin')
  returning id into v_super_admin_id;

  insert into public.admins (auth_user_id, role)
  values (v_admin_auth, 'admin')
  returning id into v_admin_id;

  -- 4. Correlation headers + actor_role snapshot on BEFORE INSERT trigger
  perform set_config(
    'request.headers',
    jsonb_build_object(
      'x-admin-id', v_super_auth::text,
      'x-request-id', 'req-tap-' || v_suffix,
      'x-caller-type', 'cron'
    )::text,
    true
  );

  insert into public.app_settings (key, value, description, is_public)
  values ('tap_setting_' || v_suffix, '"v1"'::jsonb, 'TAP test setting', false);

  select *
  into v_audit_row
  from public.admin_audit_logs
  where resource_type = 'app_settings'
    and resource_id = 'tap_setting_' || v_suffix
  order by created_at desc
  limit 1;

  insert into tap_results (name, pass)
  values (
    'populate_admin_audit_log_actor snapshots actor_email, actor_role, request_id, and cron source',
    v_audit_row.actor_auth_user_id = v_super_auth
    and v_audit_row.actor_email = 'tap.super.' || v_suffix || '@example.test'
    and v_audit_row.actor_role = 'super_admin'
    and v_audit_row.request_id = 'req-tap-' || v_suffix
    and v_audit_row.source = 'cron'
  );

  -- 5. No-op UPDATE suppression on events
  insert into public.events (slug, title, status)
  values ('tap-evt-' || v_suffix, 'TAP Event', 'draft')
  returning id into v_event_id;

  select count(*) into v_count_before
  from public.admin_audit_logs
  where resource_type = 'event' and resource_id = v_event_id::text;

  update public.events
  set updated_at = now() + interval '1 minute'
  where id = v_event_id;

  select count(*) into v_count_after
  from public.admin_audit_logs
  where resource_type = 'event' and resource_id = v_event_id::text;

  insert into tap_results (name, pass)
  values (
    'No-op UPDATE touching only updated_at does not insert duplicate audit log rows',
    v_count_before = 1 and v_count_after = 1
  );

  -- 6. Connected app keys audit trigger excludes key_hash and ignores last_used_at
  insert into public.connected_apps (slug, name, redirect_urls, allowed_roles, is_active)
  values (v_app_slug, 'TAP Audit App', array['https://app.example.com/cb'], array['Usher'], true);

  insert into public.connected_app_keys (app_slug, key_hash, key_prefix, label)
  values (v_app_slug, 'super-secret-sha256-hash-' || v_suffix, 'wh_tap_', 'Primary Key')
  returning id into v_key_id;

  select count(*) into v_count_before
  from public.admin_audit_logs
  where resource_type = 'connected_app_key' and resource_id = v_key_id::text;

  update public.connected_app_keys
  set last_used_at = now()
  where id = v_key_id;

  select count(*) into v_count_after
  from public.admin_audit_logs
  where resource_type = 'connected_app_key' and resource_id = v_key_id::text;

  update public.connected_app_keys
  set revoked_at = now()
  where id = v_key_id;

  insert into tap_results (name, pass)
  values (
    'connected_app_keys trigger ignores last_used_at telemetry and never leaks key_hash',
    v_count_before = 1
    and v_count_after = 1
    and not exists (
      select 1
      from public.admin_audit_logs
      where resource_type = 'connected_app_key'
        and resource_id = v_key_id::text
        and metadata::text ilike '%super-secret-sha256-hash%'
    )
    and exists (
      select 1
      from public.admin_audit_logs
      where resource_type = 'connected_app_key'
        and resource_id = v_key_id::text
        and action = 'revoke_connected_app_key'
    )
  );

  -- 7. Immutability trigger blocks UPDATE/DELETE
  begin
    delete from public.admin_audit_logs where id = v_audit_row.id;
  exception when sqlstate '20000' then
    v_immutable_blocked := true;
  end;

  insert into tap_results (name, pass)
  values ('Immutability trigger blocks DELETE on admin_audit_logs', v_immutable_blocked);

  -- 8. Read RPCs enforce canViewAuditLogs (reject standard admin, allow super_admin)
  execute 'set local role authenticated';
  perform set_config(
    'request.jwt.claims',
    jsonb_build_object('sub', v_admin_auth::text, 'role', 'authenticated', 'email', 'tap.admin.' || v_suffix || '@example.test')::text,
    true
  );

  begin
    perform * from public.list_admin_audit_logs(p_limit => 5);
  exception when sqlstate '42501' then
    v_admin_rpc_denied := true;
  end;

  begin
    v_facets := public.get_admin_audit_log_facets();
  exception when sqlstate '42501' then
    v_admin_facets_denied := true;
  end;

  perform set_config(
    'request.jwt.claims',
    jsonb_build_object('sub', v_super_auth::text, 'role', 'authenticated', 'email', 'tap.super.' || v_suffix || '@example.test')::text,
    true
  );

  select count(*) into v_super_rpc_count
  from public.list_admin_audit_logs(p_request_id => 'req-tap-' || v_suffix);

  v_facets := public.get_admin_audit_log_facets();

  execute 'reset role';

  insert into tap_results (name, pass)
  values (
    'list_admin_audit_logs and get_admin_audit_log_facets deny standard admin and allow super_admin',
    v_admin_rpc_denied
    and v_admin_facets_denied
    and v_super_rpc_count >= 1
    and jsonb_typeof(v_facets -> 'actions') = 'array'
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
