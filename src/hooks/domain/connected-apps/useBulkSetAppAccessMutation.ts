import { useMutation, useQueryClient } from '@tanstack/react-query';

import { type BulkSetAppAccessParams, bulkSetAppAccess } from '@/lib/domain/connected-apps';

import { connectedAppsKeys } from './queryKeys';

export function useBulkSetAppAccessMutation() {
  const queryClient = useQueryClient();

  return useMutation<number, Error, BulkSetAppAccessParams>({
    mutationFn: (params) => bulkSetAppAccess(params),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: connectedAppsKeys.all });
    },
  });
}
