begin;

create table if not exists public.recruitment_interview_sheets (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.recruitment_applications (id) on delete cascade,
  attempt_number integer not null default 1 check (attempt_number >= 1),
  status text not null default 'draft' check (status in ('draft', 'submitted')),
  interviewer_user_id uuid,
  interviewer_name text not null default '',
  interview_date timestamptz,
  checklist_responses jsonb not null default '{}'::jsonb,
  question_responses jsonb not null default '{}'::jsonb,
  show_role_specific_sections boolean not null default false,
  recommendation text check (
    recommendation is null
    or recommendation in (
      'recommended',
      'needs_follow_up',
      'not_recommended'
    )
  ),
  overall_remarks text,
  template_snapshot jsonb,
  submitted_at timestamptz,
  submitted_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  constraint recruitment_interview_sheets_app_attempt_unique unique (application_id, attempt_number),
  constraint recruitment_interview_sheets_checklist_object check (jsonb_typeof(checklist_responses) = 'object'),
  constraint recruitment_interview_sheets_questions_object check (jsonb_typeof(question_responses) = 'object')
);

create index if not exists idx_recruitment_interview_sheets_application_id on public.recruitment_interview_sheets (application_id, attempt_number desc);

alter table public.recruitment_interview_sheets enable row level security;

drop policy if exists "recruitment reviewers can read interview sheets" on public.recruitment_interview_sheets;

create policy "recruitment reviewers can read interview sheets" on public.recruitment_interview_sheets for
select
  to authenticated using (public.is_recruitment_reviewer ());

drop policy if exists "service role can manage interview sheets" on public.recruitment_interview_sheets;

create policy "service role can manage interview sheets" on public.recruitment_interview_sheets for all to service_role using (true)
with
  check (true);

revoke all on public.recruitment_interview_sheets
from
  public,
  anon,
  authenticated;

grant
select
  on public.recruitment_interview_sheets to authenticated;

grant all on public.recruitment_interview_sheets to service_role;

drop trigger if exists recruitment_interview_sheets_set_updated_at on public.recruitment_interview_sheets;

create trigger recruitment_interview_sheets_set_updated_at
before update on public.recruitment_interview_sheets for each row
execute function public.set_updated_at ();

commit;
