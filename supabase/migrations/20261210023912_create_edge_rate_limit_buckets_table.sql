begin;

create table if not exists public.edge_rate_limit_buckets (
  bucket_key text primary key,
  hit_count integer not null default 1,
  window_expires_at timestamptz not null,
  updated_at timestamptz not null default now()
);

create index if not exists idx_edge_rate_limit_buckets_window_expires_at on public.edge_rate_limit_buckets (window_expires_at);

alter table public.edge_rate_limit_buckets enable row level security;

drop policy if exists "allow service_role all" on public.edge_rate_limit_buckets;

create policy "allow service_role all" on public.edge_rate_limit_buckets for all to service_role using (true)
with
  check (true);

revoke all on public.edge_rate_limit_buckets
from
  public,
  anon,
  authenticated;

grant all on public.edge_rate_limit_buckets to service_role;

commit;
