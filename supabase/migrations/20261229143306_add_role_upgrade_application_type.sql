-- Migration: Add role_upgrade application_type and source_member_role snapshot column
begin;

alter table public.recruitment_applications
add column if not exists source_member_role text;

alter table public.recruitment_applications
drop constraint if exists recruitment_applications_application_type_check;

alter table public.recruitment_applications
add constraint recruitment_applications_application_type_check check (
  application_type in (
    'new',
    'reactivation_orientation',
    'reactivation_full',
    'role_upgrade'
  )
);

commit;
