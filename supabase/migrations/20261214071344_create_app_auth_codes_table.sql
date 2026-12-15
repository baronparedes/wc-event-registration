begin;

create table if not exists public.app_auth_codes (
  code_hash text primary key,
  app_slug text not null references public.connected_apps (slug) on delete cascade,
  auth_user_id uuid not null references auth.users (id) on delete cascade,
  redirect_uri text not null,
  expires_at timestamptz not null default (now() + interval '60 seconds'),
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_app_auth_codes_expires_at on public.app_auth_codes (expires_at);

alter table public.app_auth_codes enable row level security;

drop policy if exists "service_role can manage app_auth_codes" on public.app_auth_codes;

create policy "service_role can manage app_auth_codes" on public.app_auth_codes for all to service_role using (true)
with
  check (true);

revoke all on table public.app_auth_codes
from
  public,
  anon;

grant all on public.app_auth_codes to service_role;

commit;
