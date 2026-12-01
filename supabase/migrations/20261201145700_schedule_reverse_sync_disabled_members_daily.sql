-- Schedule daily Google Sheet reverse sync for disabled members at 01:55 AM Asia/Manila (17:55 UTC),
-- 5 minutes before the 02:00 AM Asia/Manila forward sync (sync_members_google_sheet_daily).
begin;

do $$
begin
  perform cron.unschedule('reverse_sync_disabled_members_google_sheet_daily');
exception when others then
  null;
end $$;

select
  cron.schedule (
    'reverse_sync_disabled_members_google_sheet_daily',
    '55 17 * * *',
    $$
    select net.http_post(
      url := coalesce(
        (select decrypted_secret from vault.decrypted_secrets where name = 'project_url' limit 1),
        current_setting('app.settings.project_url', true)
      ) || '/functions/v1/sync-disabled-members-to-sheet',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'X-Cron-Key', coalesce(
          (select decrypted_secret from vault.decrypted_secrets where name = 'cron_role_key' limit 1),
          current_setting('app.settings.cron_role_key', true)
        )
      ),
      body := '{"dry_run": false}'::jsonb
    );
    $$
  );

commit;
