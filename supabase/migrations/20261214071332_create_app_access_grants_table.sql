begin;

create table if not exists public.app_access_grants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  app_slug text not null references public.connected_apps (slug) on delete cascade,
  enabled boolean not null default false,
  roles text[] not null default '{}'::text[],
  expires_at timestamptz,
  expiry_notified_at timestamptz,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint app_access_grants_user_app_unique unique (user_id, app_slug)
);

create index if not exists idx_app_access_grants_app_enabled on public.app_access_grants (app_slug, enabled);

create index if not exists idx_app_access_grants_pending_expiry on public.app_access_grants (expires_at)
where
  enabled = true
  and expires_at is not null
  and expiry_notified_at is null;

drop trigger if exists app_access_grants_set_updated_at on public.app_access_grants;

create trigger app_access_grants_set_updated_at
before update on public.app_access_grants for each row
execute function public.set_updated_at ();

create or replace function public.reset_app_access_grant_expiry_notified () returns trigger language plpgsql
set
  search_path = public as $$
begin
  if new.enabled = true
     and (new.expires_at is null or new.expires_at > now())
     and (old.expires_at is distinct from new.expires_at or old.enabled is distinct from new.enabled) then
    new.expiry_notified_at := null;
  end if;
  return new;
end;
$$;

drop trigger if exists tr_app_access_grants_reset_expiry_notified on public.app_access_grants;

create trigger tr_app_access_grants_reset_expiry_notified
before update on public.app_access_grants for each row
execute function public.reset_app_access_grant_expiry_notified ();

alter table public.app_access_grants enable row level security;

drop policy if exists "admins with canManageAppAccess can manage app_access_grants" on public.app_access_grants;

create policy "admins with canManageAppAccess can manage app_access_grants" on public.app_access_grants for all to authenticated using (
  public.has_admin_permission ('canManageAppAccess')
)
with
  check (
    public.has_admin_permission ('canManageAppAccess')
  );

drop policy if exists "members can read own app_access_grants" on public.app_access_grants;

create policy "members can read own app_access_grants" on public.app_access_grants for
select
  to authenticated using (
    exists (
      select
        1
      from
        public.users u
      where
        u.id = app_access_grants.user_id
        and (
          u.auth_user_id = auth.uid ()
          or (
            u.auth_user_id is null
            and lower(u.email) = lower(auth.jwt () ->> 'email')
          )
        )
    )
  );

drop policy if exists "service_role can manage app_access_grants" on public.app_access_grants;

create policy "service_role can manage app_access_grants" on public.app_access_grants for all to service_role using (true)
with
  check (true);

grant
select
,
  insert,
update,
delete on public.app_access_grants to authenticated;

revoke all on table public.app_access_grants
from
  public,
  anon;

grant all on public.app_access_grants to service_role;

commit;
