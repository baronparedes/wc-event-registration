begin;

-- 1. Resolve per-app webhook HMAC signing secret from Vault (service_role only)
create or replace function public.get_connected_app_webhook_secret (p_app_slug text) returns text language plpgsql security definer
set
  search_path = public as $$
declare
  v_vault_name text;
  v_secret text;
begin
  select ca.webhook_secret_vault_name into v_vault_name
  from public.connected_apps ca
  where ca.slug = p_app_slug;

  if v_vault_name is not null and trim(v_vault_name) <> '' then
    begin
      select decrypted_secret into v_secret
      from vault.decrypted_secrets
      where name = v_vault_name
      limit 1;
    exception when others then
      v_secret := null;
    end;
  end if;

  if v_secret is null or trim(v_secret) = '' then
    v_secret := current_setting(
      'app.settings.connected_app_webhook_secret_' || replace(p_app_slug, '-', '_'),
      true
    );
  end if;

  return nullif(trim(coalesce(v_secret, '')), '');
end;
$$;

revoke
execute on function public.get_connected_app_webhook_secret (text)
from
  public,
  anon,
  authenticated;

grant
execute on function public.get_connected_app_webhook_secret (text) to service_role;

-- 2. Sweeper for newly expired grants -> enqueues access.revoked webhook once per expiration
create or replace function public.sweep_expired_app_access_grants () returns integer language plpgsql security definer
set
  search_path = public as $$
declare
  v_row record;
  v_auth_user_id uuid;
  v_count integer := 0;
begin
  for v_row in
    select g.id, g.app_slug, g.user_id, u.auth_user_id, u.email
    from public.app_access_grants g
    join public.users u on u.id = g.user_id
    where g.enabled = true
      and g.expires_at is not null
      and g.expires_at <= now()
      and g.expiry_notified_at is null
    for update of g skip locked
  loop
    update public.app_access_grants
    set expiry_notified_at = now()
    where id = v_row.id;

    v_auth_user_id := public.resolve_member_auth_user_id_for_webhook(v_row.auth_user_id, v_row.email);
    perform public.enqueue_app_access_webhook(v_row.app_slug, v_auth_user_id, v_row.user_id, 'expired');
    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

revoke
execute on function public.sweep_expired_app_access_grants ()
from
  public,
  anon,
  authenticated;

grant
execute on function public.sweep_expired_app_access_grants () to service_role;

-- 3. Housekeeping: purge old one-time codes (> 1 hour) and prune access events (> 90 days)
create or replace function public.cleanup_app_access_housekeeping () returns void language plpgsql security definer
set
  search_path = public as $$
begin
  delete from public.app_auth_codes
  where expires_at < now() - interval '1 hour'
     or (consumed_at is not null and consumed_at < now() - interval '1 hour');

  delete from public.app_access_events
  where created_at < now() - interval '90 days';
end;
$$;

revoke
execute on function public.cleanup_app_access_housekeeping ()
from
  public,
  anon,
  authenticated;

grant
execute on function public.cleanup_app_access_housekeeping () to service_role;

-- 4. Cron schedules (idempotent unschedule + schedule)
do $$
begin
  perform cron.unschedule('sweep_expired_app_access_grants_5m');
exception when others then
  null;
end $$;

select
  cron.schedule (
    'sweep_expired_app_access_grants_5m',
    '*/5 * * * *',
    $$select public.sweep_expired_app_access_grants();$$
  );

do $$
begin
  perform cron.unschedule('dispatch_app_access_webhooks_15m');
exception when others then
  null;
end $$;

select
  cron.schedule (
    'dispatch_app_access_webhooks_15m',
    '*/15 * * * *',
    $$
    select net.http_post(
      url := coalesce(
        (select decrypted_secret from vault.decrypted_secrets where name = 'project_url' limit 1),
        current_setting('app.settings.project_url', true)
      ) || '/functions/v1/dispatch-app-access-webhooks',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'X-Cron-Key', coalesce(
          (select decrypted_secret from vault.decrypted_secrets where name = 'cron_role_key' limit 1),
          current_setting('app.settings.cron_role_key', true)
        )
      ),
      body := '{}'::jsonb
    );
    $$
  );

do $$
begin
  perform cron.unschedule('cleanup_app_access_housekeeping_daily');
exception when others then
  null;
end $$;

-- 18:00 UTC = 02:00 AM Asia/Manila (PHT, UTC+8)
select
  cron.schedule (
    'cleanup_app_access_housekeeping_daily',
    '0 18 * * *',
    $$select public.cleanup_app_access_housekeeping();$$
  );

commit;
