begin;

insert into
  public.connected_apps (
    slug,
    name,
    description,
    launch_url,
    redirect_urls,
    allowed_roles,
    is_active
  )
values
  (
    'miner-companion',
    'Miner Companion',
    'Volunteer mining companion portal authenticated through Welcome Hub.',
    'https://ccfminercompanion.upskillsolution.app',
    array[
      'https://ccfminercompanion.upskillsolution.app/auth/welcome-hub/callback',
      'http://localhost:4318/auth/welcome-hub/callback'
    ],
    array['miner'],
    true
  )
on conflict (slug) do nothing;

commit;
