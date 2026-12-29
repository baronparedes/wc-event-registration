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
    'canViewAuditLogs',
    'canReadDashboard',
    'canManageServices',
    'canManageAppAccess',
    'canReviewRecruitment',
    'canManageRecruitment',
    'canOverrideRecruitmentEndorsement',
    'canDeployRecruitment',
    'canSubmitRecruitmentApplication'
  )
);

insert into
  public.admin_role_permissions (role, permission)
values
  (
    'super_admin',
    'canOverrideRecruitmentEndorsement'
  ),
  ('admin', 'canOverrideRecruitmentEndorsement')
on conflict (role, permission) do nothing;

commit;
