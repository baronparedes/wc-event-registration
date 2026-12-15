begin;

create table if not exists public.app_access_events (
  id uuid primary key default gen_random_uuid(),
  app_slug text not null references public.connected_apps (slug) on delete cascade,
  auth_user_id uuid,
  user_id uuid references public.users (id) on delete set null,
  event text not null check (
    event in (
      'code_issued',
      'exchange',
      'check',
      'webhook_sent',
      'webhook_failed'
    )
  ),
  result text not null,
  reason text,
  request_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_app_access_events_app_created on public.app_access_events (app_slug, created_at desc);

create index if not exists idx_app_access_events_created_at on public.app_access_events (created_at);

alter table public.app_access_events enable row level security;

drop policy if exists "admins with canManageAppAccess can read app_access_events" on public.app_access_events;

create policy "admins with canManageAppAccess can read app_access_events" on public.app_access_events for
select
  to authenticated using (
    public.has_admin_permission ('canManageAppAccess')
  );

drop policy if exists "service_role can manage app_access_events" on public.app_access_events;

create policy "service_role can manage app_access_events" on public.app_access_events for all to service_role using (true)
with
  check (true);

revoke all on table public.app_access_events
from
  public,
  anon;

grant
select
  on public.app_access_events to authenticated;

grant all on public.app_access_events to service_role;

commit;
