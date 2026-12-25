import { useMutation, useQueryClient } from '@tanstack/react-query';

import { connectedAppsKeys } from '@/config/constants';
import {
  type UpsertMemberAppAccessParams,
  upsertMemberAppAccess,
} from '@/lib/domain/connected-apps';

export function useUpsertMemberAppAccessMutation() {
  const queryClient = useQueryClient();

  return useMutation<void, Error, UpsertMemberAppAccessParams>({
    mutationFn: (params) => upsertMemberAppAccess(params),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({
        queryKey: connectedAppsKeys.member(variables.userId),
      });
    },
  });
}
