begin;

create table if not exists public.recruitment_ai_briefs (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.recruitment_applications (id) on delete cascade,
  mode text not null check (
    mode in (
      'interview_prep',
      'evaluation_prep',
      'deployment_handoff'
    )
  ),
  brief_data jsonb not null,
  source_hash text not null,
  generated_by uuid references auth.users (id) on delete set null,
  generated_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint recruitment_ai_briefs_application_mode_unique unique (application_id, mode)
);

create index if not exists idx_recruitment_ai_briefs_application_id on public.recruitment_ai_briefs (application_id);

alter table public.recruitment_ai_briefs enable row level security;

drop policy if exists "allow reviewers and assigned coaches to read recruitment_ai_briefs" on public.recruitment_ai_briefs;

create policy "allow reviewers and assigned coaches to read recruitment_ai_briefs" on public.recruitment_ai_briefs for
select
  to authenticated using (
    public.is_recruitment_reviewer ()
    or exists (
      select
        1
      from
        public.recruitment_pipeline_transactions t
      where
        t.application_id = recruitment_ai_briefs.application_id
        and (
          t.assigned_reviewer_id = auth.uid ()
          or exists (
            select
              1
            from
              public.users u
            where
              u.id = t.assigned_reviewer_id
              and (
                u.auth_user_id = auth.uid ()
                or lower(u.email) = lower(auth.jwt () ->> 'email')
              )
          )
        )
    )
  );

drop policy if exists "allow service_role full access to recruitment_ai_briefs" on public.recruitment_ai_briefs;

create policy "allow service_role full access to recruitment_ai_briefs" on public.recruitment_ai_briefs for all to service_role using (true)
with
  check (true);

revoke all on public.recruitment_ai_briefs
from
  public,
  anon;

grant
select
  on public.recruitment_ai_briefs to authenticated;

grant all on public.recruitment_ai_briefs to service_role;

commit;
