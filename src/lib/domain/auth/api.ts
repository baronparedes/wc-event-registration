import { createEdgeFunctionCaller, supabase } from '@/lib/infrastructure';

import type {
  AdminAuthContextRow,
  AdminRoleAssignment,
  ApproverCandidateItem,
  ApproverUserItem,
  AssignableAdminPermissionKey,
  AssignableAdminRole,
  AuthUserItem,
  RbacRoleItem,
} from './types';

export type ManageAdminRoleVariables =
  | { action: 'assign'; auth_user_id: string; role: AssignableAdminRole }
  | { action: 'update'; admin_id: string; role: AssignableAdminRole }
  | { action: 'revoke'; admin_id: string };

export type ManageAdminRoleResponse = { success: true };

export type ManageRbacRoleVariables =
  | {
      action: 'create';
      key: string;
      label: string;
      description?: string;
      permissions: AssignableAdminPermissionKey[];
    }
  | {
      action: 'update';
      key: string;
      label: string;
      description?: string;
      permissions: AssignableAdminPermissionKey[];
    }
  | {
      action: 'delete';
      key: string;
    };

export type ManageRbacRoleResponse = {
  success: true;
  data?: Partial<RbacRoleItem>;
};

export async function manageAdminRole(
  variables: ManageAdminRoleVariables,
): Promise<ManageAdminRoleResponse> {
  const caller = createEdgeFunctionCaller<ManageAdminRoleVariables, ManageAdminRoleResponse>(
    'manage-admin-role',
  );
  return caller(variables);
}

export async function manageRbacRole(
  variables: ManageRbacRoleVariables,
): Promise<ManageRbacRoleResponse> {
  const caller = createEdgeFunctionCaller<ManageRbacRoleVariables, ManageRbacRoleResponse>(
    'manage-rbac-role',
  );
  return caller(variables);
}

export async function fetchRbacRoles(): Promise<RbacRoleItem[]> {
  const { data, error } = await supabase.rpc('list_rbac_roles');
  if (error) {
    throw error;
  }
  return ((data as RbacRoleItem[] | null) ?? []).map((row) => ({
    ...row,
    permissions: Array.isArray(row.permissions) ? row.permissions : [],
    assigned_user_count: Number(row.assigned_user_count ?? 0),
  }));
}

export async function fetchMyAdminAuthContext(): Promise<AdminAuthContextRow | null> {
  const { data, error } = await supabase.rpc('get_my_admin_auth_context');
  if (error) {
    throw error;
  }

  if (!data) {
    return null;
  }

  const row = Array.isArray(data)
    ? (data[0] as AdminAuthContextRow | undefined)
    : (data as AdminAuthContextRow);

  if (!row || !row.role) {
    return null;
  }

  return {
    role: row.role,
    permissions: Array.isArray(row.permissions) ? row.permissions : [],
  };
}

export async function fetchAuthUsers(
  search: string,
  verifiedOnly = false,
): Promise<AuthUserItem[]> {
  const parameters = { p_search: search || null };
  const result = verifiedOnly
    ? await supabase.rpc('list_verified_auth_users', parameters)
    : await supabase.rpc('list_auth_users', parameters);
  const { data, error } = result;
  if (error) {
    throw error;
  }
  return (data as AuthUserItem[]) ?? [];
}

export async function fetchAdminRoles(): Promise<AdminRoleAssignment[]> {
  const { data, error } = await supabase.rpc('get_admin_roles');
  if (error) {
    throw error;
  }
  return (data as AdminRoleAssignment[]) ?? [];
}

export async function fetchApproverUsers(): Promise<ApproverUserItem[]> {
  const { data, error } = await supabase.rpc('list_approver_users');
  if (error) {
    throw error;
  }
  return (data as ApproverUserItem[]) ?? [];
}

export async function searchApproverCandidates(
  search = '',
  limit = 50,
): Promise<ApproverCandidateItem[]> {
  const { data, error } = await supabase.rpc('search_approver_candidates', {
    p_search: search.trim() || null,
    p_limit: limit,
  });
  if (error) {
    throw error;
  }
  return (data as ApproverCandidateItem[]) ?? [];
}
