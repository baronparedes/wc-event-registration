-- Migration: Add assigned_to_role column to public.approval_requests for role-based approvals
begin;

alter table public.approval_requests
add column if not exists assigned_to_role text;

create index if not exists idx_approval_requests_assigned_to_role on public.approval_requests (assigned_to_role)
where
  assigned_to_role is not null;

commit;
