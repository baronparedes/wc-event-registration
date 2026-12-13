begin;

insert into
  public.app_settings (key, value, is_public, description)
values
  (
    'upcoming_sunday_forecast_config',
    '{"recipient_roles": ["OIC"]}'::jsonb,
    false,
    'Target roles that receive automated Friday morning upcoming Sunday schedule and forecast notifications and emails.'
  )
on conflict (key) do nothing;

commit;
