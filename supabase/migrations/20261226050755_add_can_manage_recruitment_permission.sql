begin;

alter table public.admin_role_permissions
drop constraint if exists admin_role_permissions_permission_check;

alter table public.admin_role_permissions
add constraint admin_role_permissions_permission_check check (
  permission in (
    'canWriteAdminData',
    'canReadAdminData',
    'canReadAdminMemberData',
    'canManageAttendanceSavedViews',
    'canExportAdminReports',
    'canAccessAttendanceCheckIn',
    'canViewMemberHistory',
    'canManageAdminRoles',
    'canReadDashboard',
    'canManageServices',
    'canManageAppAccess',
    'canReviewRecruitment',
    'canManageRecruitment',
    'canDeployRecruitment',
    'canSubmitRecruitmentApplication'
  )
);

insert into
  public.admin_role_permissions (role, permission)
values
  ('super_admin', 'canManageRecruitment'),
  ('admin', 'canManageRecruitment'),
  ('vmt', 'canManageRecruitment')
on conflict (role, permission) do nothing;

create or replace function public.is_recruitment_reviewer () returns boolean language sql security definer stable
set
  search_path = public as $$
  select
    public.has_admin_permission('canReviewRecruitment')
    or public.has_admin_permission('canManageRecruitment');
$$;

revoke
execute on function public.is_recruitment_reviewer ()
from
  public,
  anon;

grant
execute on function public.is_recruitment_reviewer () to authenticated,
service_role;

commit;
