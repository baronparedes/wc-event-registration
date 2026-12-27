begin;

insert into
  public.app_settings (key, value, is_public, description)
values
  (
    'upcoming_recruitment_reminders_config',
    jsonb_build_object(
      'enabled',
      true,
      'recipient_roles',
      jsonb_build_array('vmt', 'admin', 'super_admin')
    ),
    false,
    'Automated Friday morning upcoming Sunday recruitment activity reminder settings and digest recipient roles.'
  )
on conflict (key) do nothing;

commit;
