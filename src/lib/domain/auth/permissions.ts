import {
  ALL_ADMIN_PERMISSION_KEYS,
  type AdminAuthState,
  type AdminPermissionKey,
  type AdminRole,
} from './types';

export { ALL_ADMIN_PERMISSION_KEYS };
export type { AdminPermissionKey };

export type AdminRoleBadgeVariant = 'default' | 'secondary' | 'accent' | 'outline';

export function isKioskAdminRole(role?: AdminRole | null): boolean {
  return role === 'kiosk';
}

export function isSuperAdminRole(role?: string | null): boolean {
  return role?.trim().toLowerCase() === 'super_admin';
}

export function getAdminRoleBadgeVariant(role?: string | null): AdminRoleBadgeVariant {
  switch (role?.trim().toLowerCase()) {
    case 'super_admin':
      return 'secondary';
    case 'admin':
    case 'imt':
      return 'default';
    case 'slod':
      return 'accent';
    default:
      return 'outline';
  }
}

export type AdminPermissionSubject =
  | AdminAuthState
  | readonly AdminPermissionKey[]
  | ReadonlySet<AdminPermissionKey>
  | null
  | undefined;

function hasSinglePermission(
  subject: AdminPermissionSubject,
  permission: AdminPermissionKey,
): boolean {
  if (!subject) return false;

  if (subject instanceof Set) {
    return subject.has(permission);
  }

  if (Array.isArray(subject)) {
    return subject.includes(permission);
  }

  if (typeof subject === 'object' && 'isAuthenticated' in subject) {
    if (!subject.isAuthenticated || !Array.isArray(subject.permissions)) {
      return false;
    }
    return subject.permissions.includes(permission);
  }

  return false;
}

export function canAdminPerform(
  subject: AdminPermissionSubject,
  permission: AdminPermissionKey | readonly AdminPermissionKey[],
): boolean {
  if (Array.isArray(permission)) {
    return permission.some((perm) => hasSinglePermission(subject, perm));
  }
  return hasSinglePermission(subject, permission as AdminPermissionKey);
}
