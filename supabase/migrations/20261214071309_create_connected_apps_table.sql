begin;

create table if not exists public.connected_apps (
  slug text primary key,
  name text not null,
  description text not null default '',
  icon_url text,
  launch_url text,
  redirect_urls text[] not null default '{}'::text[],
  allowed_roles text[] not null default '{}'::text[],
  webhook_url text,
  webhook_secret_vault_name text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint connected_apps_slug_format check (slug ~ '^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$')
);

drop trigger if exists connected_apps_set_updated_at on public.connected_apps;

create trigger connected_apps_set_updated_at
before update on public.connected_apps for each row
execute function public.set_updated_at ();

alter table public.connected_apps enable row level security;

drop policy if exists "admins with canManageAppAccess can read connected_apps" on public.connected_apps;

create policy "admins with canManageAppAccess can read connected_apps" on public.connected_apps for
select
  to authenticated using (
    public.has_admin_permission ('canManageAppAccess')
  );

drop policy if exists "admins with canManageAppAccess can write connected_apps" on public.connected_apps;

create policy "admins with canManageAppAccess can write connected_apps" on public.connected_apps for all to authenticated using (
  public.has_admin_permission ('canManageAppAccess')
)
with
  check (
    public.has_admin_permission ('canManageAppAccess')
  );

drop policy if exists "service_role can manage connected_apps" on public.connected_apps;

create policy "service_role can manage connected_apps" on public.connected_apps for all to service_role using (true)
with
  check (true);

grant
select
,
  insert,
update,
delete on public.connected_apps to authenticated;

revoke all on table public.connected_apps
from
  public,
  anon;

grant all on public.connected_apps to service_role;

create or replace view public.connected_apps_public_view
with
  (security_invoker = true) as
select
  slug,
  name,
  description,
  icon_url,
  launch_url,
  is_active
from
  public.connected_apps;

revoke all on table public.connected_apps_public_view
from
  public,
  anon;

grant
select
  on public.connected_apps_public_view to authenticated;

grant all on public.connected_apps_public_view to service_role;

commit;
