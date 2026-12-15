begin;

create table if not exists public.app_user_links (
  app_slug text not null references public.connected_apps (slug) on delete cascade,
  auth_user_id uuid not null references auth.users (id) on delete cascade,
  first_linked_at timestamptz not null default now(),
  last_exchanged_at timestamptz not null default now(),
  primary key (app_slug, auth_user_id)
);

create index if not exists idx_app_user_links_auth_user_id on public.app_user_links (auth_user_id);

alter table public.app_user_links enable row level security;

drop policy if exists "members can read own app_user_links" on public.app_user_links;

create policy "members can read own app_user_links" on public.app_user_links for
select
  to authenticated using (auth_user_id = auth.uid ());

drop policy if exists "admins with canManageAppAccess can read app_user_links" on public.app_user_links;

create policy "admins with canManageAppAccess can read app_user_links" on public.app_user_links for
select
  to authenticated using (
    public.has_admin_permission ('canManageAppAccess')
  );

drop policy if exists "service_role can manage app_user_links" on public.app_user_links;

create policy "service_role can manage app_user_links" on public.app_user_links for all to service_role using (true)
with
  check (true);

revoke all on table public.app_user_links
from
  public,
  anon;

grant
select
  on public.app_user_links to authenticated;

grant all on public.app_user_links to service_role;

commit;
