begin;

create table if not exists public.recruitment_agent_runs (
  id uuid primary key default gen_random_uuid(),
  triggered_by uuid references auth.users (id) on delete set null,
  trigger_source text not null check (trigger_source in ('ui_scan', 'chat_tool')),
  scope_filters jsonb not null default '{}'::jsonb,
  status text not null default 'running' check (status in ('running', 'completed', 'failed')),
  executive_summary text,
  applicants_scanned integer not null default 0,
  proposals_created integer not null default 0,
  model_name text,
  error_message text,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists idx_recruitment_agent_runs_created_at on public.recruitment_agent_runs (created_at desc);

alter table public.recruitment_agent_runs enable row level security;

drop policy if exists "allow recruitment reviewers to read recruitment_agent_runs" on public.recruitment_agent_runs;

create policy "allow recruitment reviewers to read recruitment_agent_runs" on public.recruitment_agent_runs for
select
  to authenticated using (public.is_recruitment_reviewer ());

drop policy if exists "allow service_role full access to recruitment_agent_runs" on public.recruitment_agent_runs;

create policy "allow service_role full access to recruitment_agent_runs" on public.recruitment_agent_runs for all to service_role using (true)
with
  check (true);

revoke all on public.recruitment_agent_runs
from
  public,
  anon;

grant
select
  on public.recruitment_agent_runs to authenticated;

grant all on public.recruitment_agent_runs to service_role;

create table if not exists public.recruitment_agent_proposals (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.recruitment_agent_runs (id) on delete cascade,
  application_id uuid references public.recruitment_applications (id) on delete cascade,
  category text not null check (
    category in (
      'scheduling',
      'follow_up',
      'progression',
      'screening'
    )
  ),
  action_type text not null check (
    action_type in (
      'schedule_session',
      'assign_coach',
      'batch_schedule_orientation',
      'send_follow_up_email',
      'resend_endorsement',
      'complete_step',
      'archive_applicant',
      'screening_triage'
    )
  ),
  priority text not null default 'medium' check (priority in ('high', 'medium', 'low')),
  status text not null default 'pending' check (
    status in (
      'pending',
      'executed',
      'failed',
      'dismissed',
      'superseded'
    )
  ),
  title text not null,
  rationale text not null,
  proposed_payload jsonb not null default '{}'::jsonb,
  edited_payload jsonb,
  dedupe_key text not null,
  required_permission text not null default 'canReviewRecruitment' check (
    required_permission in (
      'canReviewRecruitment',
      'canManageRecruitment',
      'canDeployRecruitment'
    )
  ),
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  execution_result jsonb,
  execution_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_recruitment_agent_proposals_status_priority on public.recruitment_agent_proposals (status, priority, created_at desc);

create index if not exists idx_recruitment_agent_proposals_run_id on public.recruitment_agent_proposals (run_id);

create index if not exists idx_recruitment_agent_proposals_application_status on public.recruitment_agent_proposals (application_id, status);

create index if not exists idx_recruitment_agent_proposals_pending_dedupe on public.recruitment_agent_proposals (dedupe_key)
where
  status = 'pending';

alter table public.recruitment_agent_proposals enable row level security;

drop policy if exists "allow recruitment reviewers to read recruitment_agent_proposals" on public.recruitment_agent_proposals;

create policy "allow recruitment reviewers to read recruitment_agent_proposals" on public.recruitment_agent_proposals for
select
  to authenticated using (public.is_recruitment_reviewer ());

drop policy if exists "allow service_role full access to recruitment_agent_proposals" on public.recruitment_agent_proposals;

create policy "allow service_role full access to recruitment_agent_proposals" on public.recruitment_agent_proposals for all to service_role using (true)
with
  check (true);

revoke all on public.recruitment_agent_proposals
from
  public,
  anon;

grant
select
  on public.recruitment_agent_proposals to authenticated;

grant all on public.recruitment_agent_proposals to service_role;

commit;
