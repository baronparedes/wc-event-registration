import { useMutation, useQueryClient } from '@tanstack/react-query';

import { connectedAppsKeys } from '@/config/constants';
import { type BulkSetAppAccessParams, bulkSetAppAccess } from '@/lib/domain/connected-apps';

export function useBulkSetAppAccessMutation() {
  const queryClient = useQueryClient();

  return useMutation<number, Error, BulkSetAppAccessParams>({
    mutationFn: (params) => bulkSetAppAccess(params),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: connectedAppsKeys.all });
    },
  });
}
