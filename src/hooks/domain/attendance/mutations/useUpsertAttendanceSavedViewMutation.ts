import { useMutation, useQueryClient } from '@tanstack/react-query';

import { QUERY_KEYS } from '@/config/constants';
import { type UpsertSavedViewPayload, upsertAttendanceSavedView } from '@/lib/domain/attendance';
import type { AttendanceSavedView } from '@/lib/domain/attendance-views';

/**
 * Upserts a saved view (creates new with auto-generated name or updates existing).
 */
export function useUpsertAttendanceSavedViewMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: UpsertSavedViewPayload): Promise<AttendanceSavedView> =>
      upsertAttendanceSavedView(payload),
    onSuccess: (result, variables) => {
      queryClient.invalidateQueries({
        queryKey: QUERY_KEYS.adminAttendanceSavedViews(variables.event_id),
      });
      if (result.id) {
        queryClient.invalidateQueries({
          queryKey: QUERY_KEYS.adminAttendanceSavedView(result.id),
        });
      }
    },
  });
}
