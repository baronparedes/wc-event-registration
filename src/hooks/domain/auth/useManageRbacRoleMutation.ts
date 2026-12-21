import { useMutation, useQueryClient } from '@tanstack/react-query';

import {
  ADMIN_AUTH_QUERY_KEY,
  type ManageRbacRoleVariables,
  manageRbacRole,
} from '@/lib/domain/auth';

import { ADMIN_ROLES_QUERY_KEY } from './useAdminRolesQuery';
import { RBAC_ROLES_QUERY_KEY } from './useRbacRolesQuery';

export type { ManageRbacRoleVariables };

export function useManageRbacRoleMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (variables: ManageRbacRoleVariables) => manageRbacRole(variables),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: RBAC_ROLES_QUERY_KEY });
      void queryClient.invalidateQueries({ queryKey: ADMIN_ROLES_QUERY_KEY });
      void queryClient.invalidateQueries({ queryKey: ADMIN_AUTH_QUERY_KEY });
    },
  });
}
