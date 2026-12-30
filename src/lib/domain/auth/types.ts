import type { Session } from '@supabase/supabase-js';

export const SYSTEM_ADMIN_ROLES = ['super_admin', 'admin', 'slod', 'vmt', 'imt', 'kiosk'] as const;

export type SystemAdminRole = (typeof SYSTEM_ADMIN_ROLES)[number];

export type AdminRole = string;

export type AssignableAdminRole = string;

export const ALL_ADMIN_PERMISSION_KEYS = [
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
  'canOverrideRecruitmentDetails',
  'canDeployRecruitment',
  'canSubmitRecruitmentApplication',
] as const;

export type AdminPermissionKey = (typeof ALL_ADMIN_PERMISSION_KEYS)[number];

export type ProtectedSuperAdminPermissionKey = 'canManageAdminRoles' | 'canViewAuditLogs';

export type AssignableAdminPermissionKey = Exclude<
  AdminPermissionKey,
  ProtectedSuperAdminPermissionKey
>;

export const ASSIGNABLE_ADMIN_PERMISSION_KEYS: readonly AssignableAdminPermissionKey[] =
  ALL_ADMIN_PERMISSION_KEYS.filter(
    (permission): permission is AssignableAdminPermissionKey =>
      permission !== 'canManageAdminRoles' && permission !== 'canViewAuditLogs',
  );

export type RbacRoleItem = {
  key: AdminRole;
  label: string;
  description: string;
  is_system: boolean;
  is_assignable: boolean;
  permissions: AdminPermissionKey[];
  assigned_user_count: number;
  created_at: string;
  updated_at: string;
};

export type AdminAuthContextRow = {
  role: AdminRole;
  permissions: AdminPermissionKey[];
};

export type AdminAuthState = {
  isAuthenticated: boolean;
  session: Session | null;
  adminRole: AdminRole | null;
  permissions?: readonly AdminPermissionKey[];
};

export type AdminRoleAssignment = {
  id: string;
  auth_user_id: string;
  name: string;
  avatar_object_key: string | null;
  has_member_profile: boolean;
  email: string;
  role: AdminRole;
  created_at: string;
};

export type AuthUserItem = {
  id: string;
  name: string;
  full_name?: string;
  last_name?: string | null;
  email: string;
  avatar_object_key: string | null;
  has_member_profile: boolean;
  created_at: string;
  last_sign_in_at: string | null;
};

export type ApproverUserItem = {
  auth_user_id: string;
  email: string;
  name: string;
  role: string;
  avatar_object_key: string | null;
};

export type ApproverCandidateItem = {
  auth_user_id: string | null;
  member_user_id: string | null;
  email: string;
  name: string;
  role: string;
  avatar_object_key: string | null;
  source: 'admin' | 'member';
};
