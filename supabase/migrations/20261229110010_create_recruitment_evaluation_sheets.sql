begin;

create table if not exists public.recruitment_evaluation_sheets (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.recruitment_applications (id) on delete cascade,
  attempt_number integer not null default 1 check (attempt_number >= 1),
  role text not null,
  status text not null default 'draft' check (status in ('draft', 'submitted')),
  evaluator_user_id uuid,
  evaluator_name text not null default '',
  evaluation_date timestamptz,
  metadata_responses jsonb not null default '{}'::jsonb,
  criterion_ratings jsonb not null default '{}'::jsonb,
  total_score numeric(6, 2),
  rated_items_count integer not null default 0 check (rated_items_count >= 0),
  computed_rating numeric(4, 2),
  computed_recommendation text check (
    computed_recommendation is null
    or computed_recommendation in (
      'passed',
      're_evaluate',
      're_train',
      'trial_assignment'
    )
  ),
  recommendation text check (
    recommendation is null
    or recommendation in (
      'passed',
      're_evaluate',
      're_train',
      'trial_assignment'
    )
  ),
  comments text,
  template_snapshot jsonb,
  submitted_at timestamptz,
  submitted_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  constraint recruitment_evaluation_sheets_app_attempt_unique unique (application_id, attempt_number),
  constraint recruitment_evaluation_sheets_metadata_object check (jsonb_typeof(metadata_responses) = 'object'),
  constraint recruitment_evaluation_sheets_ratings_object check (jsonb_typeof(criterion_ratings) = 'object')
);

create index if not exists idx_recruitment_evaluation_sheets_application_id on public.recruitment_evaluation_sheets (application_id, attempt_number desc);

alter table public.recruitment_evaluation_sheets enable row level security;

drop policy if exists "recruitment reviewers can read evaluation sheets" on public.recruitment_evaluation_sheets;

create policy "recruitment reviewers can read evaluation sheets" on public.recruitment_evaluation_sheets for
select
  to authenticated using (public.is_recruitment_reviewer ());

drop policy if exists "service role can manage evaluation sheets" on public.recruitment_evaluation_sheets;

create policy "service role can manage evaluation sheets" on public.recruitment_evaluation_sheets for all to service_role using (true)
with
  check (true);

revoke all on public.recruitment_evaluation_sheets
from
  public,
  anon,
  authenticated;

grant
select
  on public.recruitment_evaluation_sheets to authenticated;

grant all on public.recruitment_evaluation_sheets to service_role;

drop trigger if exists recruitment_evaluation_sheets_set_updated_at on public.recruitment_evaluation_sheets;

create trigger recruitment_evaluation_sheets_set_updated_at
before update on public.recruitment_evaluation_sheets for each row
execute function public.set_updated_at ();

commit;
