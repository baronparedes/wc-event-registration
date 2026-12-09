import { useMutation, useQueryClient } from '@tanstack/react-query';

import { type ManageAdminRoleVariables, manageAdminRole } from '@/lib/domain/auth';

import { ADMIN_ROLES_QUERY_KEY } from './useAdminRolesQuery';

export type { ManageAdminRoleVariables };

export function useManageAdminRoleMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (variables: ManageAdminRoleVariables) => manageAdminRole(variables),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ADMIN_ROLES_QUERY_KEY });
    },
  });
}
