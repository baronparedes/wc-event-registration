-- Migration: Add recruitment reactivation columns and default reactivation rules
begin;

alter table public.recruitment_applications
add column if not exists application_type text not null default 'new',
add column if not exists reactivating_user_id uuid references public.users (id) on delete set null;

alter table public.recruitment_applications
drop constraint if exists recruitment_applications_application_type_check;

alter table public.recruitment_applications
add constraint recruitment_applications_application_type_check check (
  application_type in (
    'new',
    'reactivation_orientation',
    'reactivation_full'
  )
);

create index if not exists recruitment_applications_reactivating_user_id_idx on public.recruitment_applications (reactivating_user_id)
where
  reactivating_user_id is not null;

-- Seed default reactivation_rules into app_settings ('recruitment') if not already configured
update public.app_settings
set
  value = jsonb_set(
    value,
    '{reactivation_rules}',
    coalesce(
      value -> 'reactivation_rules',
      jsonb_build_object(
        'orientation_sundays_threshold',
        13,
        'full_recruitment_sundays_threshold',
        26
      )
    ),
    true
  )
where
  key = 'recruitment'
  and jsonb_typeof(value) = 'object';

commit;
