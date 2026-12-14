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
    'canManageAppAccess'
  )
);

insert into
  public.admin_role_permissions (role, permission)
values
  ('super_admin', 'canManageAppAccess'),
  ('admin', 'canManageAppAccess'),
  ('vmt', 'canManageAppAccess')
on conflict (role, permission) do nothing;

commit;
