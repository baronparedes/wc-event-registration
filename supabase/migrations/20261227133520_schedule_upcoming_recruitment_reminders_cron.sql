begin;

-- Friday 09:00 Asia/Manila (UTC+8) == Friday 01:00 UTC
do $$
begin
  perform cron.unschedule('upcoming_recruitment_reminders_friday_morning');
exception when others then
  null;
end $$;

select
  cron.schedule (
    'upcoming_recruitment_reminders_friday_morning',
    '0 1 * * 5',
    $$
    select net.http_post(
      url := coalesce(
        (select decrypted_secret from vault.decrypted_secrets where name = 'project_url' limit 1),
        current_setting('app.settings.project_url', true)
      ) || '/functions/v1/cron-upcoming-recruitment-reminders',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'X-Cron-Key', coalesce(
          (select decrypted_secret from vault.decrypted_secrets where name = 'cron_role_key' limit 1),
          current_setting('app.settings.cron_role_key', true)
        )
      )
    );
    $$
  );

commit;
