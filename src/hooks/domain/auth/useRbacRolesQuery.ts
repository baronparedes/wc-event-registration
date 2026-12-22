import { useQuery } from '@tanstack/react-query';

import { type RbacRoleItem, fetchRbacRoles } from '@/lib/domain/auth';

export const RBAC_ROLES_QUERY_KEY = ['rbac-roles'] as const;

export function useRbacRolesQuery(enabled = true) {
  return useQuery<RbacRoleItem[]>({
    queryKey: RBAC_ROLES_QUERY_KEY,
    queryFn: fetchRbacRoles,
    enabled,
  });
}
