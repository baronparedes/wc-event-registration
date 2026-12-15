begin;

create table if not exists public.connected_app_keys (
  id uuid primary key default gen_random_uuid(),
  app_slug text not null references public.connected_apps (slug) on delete cascade,
  key_hash text not null unique,
  key_prefix text not null,
  label text not null default 'Primary',
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);

create index if not exists idx_connected_app_keys_active_by_app on public.connected_app_keys (app_slug)
where
  revoked_at is null;

create or replace function public.enforce_max_two_active_connected_app_keys () returns trigger language plpgsql
set
  search_path = public as $$
declare
  v_active_count integer;
begin
  if new.revoked_at is not null then
    return new;
  end if;

  select count(*) into v_active_count
  from public.connected_app_keys
  where app_slug = new.app_slug
    and revoked_at is null
    and id <> coalesce(new.id, '00000000-0000-0000-0000-000000000000'::uuid);

  if v_active_count >= 2 then
    raise exception 'A connected app may have at most 2 active API keys. Revoke an existing key before creating a new one.'
      using errcode = '22023';
  end if;

  return new;
end;
$$;

drop trigger if exists tr_connected_app_keys_max_active on public.connected_app_keys;

create trigger tr_connected_app_keys_max_active
before insert or update of revoked_at on public.connected_app_keys for each row
execute function public.enforce_max_two_active_connected_app_keys ();

alter table public.connected_app_keys enable row level security;

drop policy if exists "admins with canManageAppAccess can read connected_app_keys" on public.connected_app_keys;

create policy "admins with canManageAppAccess can read connected_app_keys" on public.connected_app_keys for
select
  to authenticated using (
    public.has_admin_permission ('canManageAppAccess')
  );

drop policy if exists "service_role can manage connected_app_keys" on public.connected_app_keys;

create policy "service_role can manage connected_app_keys" on public.connected_app_keys for all to service_role using (true)
with
  check (true);

revoke all on table public.connected_app_keys
from
  public,
  anon;

grant
select
  on public.connected_app_keys to authenticated;

grant all on public.connected_app_keys to service_role;

commit;
