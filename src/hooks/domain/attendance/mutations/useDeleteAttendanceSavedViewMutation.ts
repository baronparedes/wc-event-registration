import { useMutation, useQueryClient } from '@tanstack/react-query';

import { QUERY_KEYS } from '@/config/constants';
import { deleteAttendanceSavedView } from '@/lib/domain/attendance';

type DeleteSavedViewPayload = {
  id: string;
  eventId?: string; // For invalidation purposes
};

/**
 * Deletes a saved view by ID.
 */
export function useDeleteAttendanceSavedViewMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: DeleteSavedViewPayload): Promise<void> =>
      deleteAttendanceSavedView(payload.id),
    onSuccess: (_result, variables) => {
      if (variables.eventId) {
        queryClient.invalidateQueries({
          queryKey: QUERY_KEYS.adminAttendanceSavedViews(variables.eventId),
        });
        queryClient.invalidateQueries({
          queryKey: QUERY_KEYS.adminAttendanceSavedView(variables.id),
        });
      }
    },
  });
}
