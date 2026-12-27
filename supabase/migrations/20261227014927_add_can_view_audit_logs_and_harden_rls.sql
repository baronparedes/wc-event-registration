begin;

-- 1. Add super_admin-exclusive canViewAuditLogs permission to RBAC constraint and seed for super_admin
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
    'canDeployRecruitment',
    'canSubmitRecruitmentApplication'
  )
);

insert into
  public.admin_role_permissions (role, permission)
values
  ('super_admin', 'canViewAuditLogs')
on conflict (role, permission) do nothing;

-- 2. Harden RLS on public.admin_audit_logs:
--    - Restrict SELECT strictly to roles granted canViewAuditLogs
--    - Drop direct authenticated INSERT policy to prevent client-side audit log spoofing
alter table public.admin_audit_logs enable row level security;

drop policy if exists "admins can read audit logs" on public.admin_audit_logs;

create policy "admins can read audit logs" on public.admin_audit_logs for
select
  to authenticated using (public.has_admin_permission ('canViewAuditLogs'));

drop policy if exists "admins can insert audit logs" on public.admin_audit_logs;

revoke insert,
update,
delete on table public.admin_audit_logs
from
  public,
  anon,
  authenticated;

grant
select
  on table public.admin_audit_logs to authenticated;

grant all on table public.admin_audit_logs to service_role;

commit;
