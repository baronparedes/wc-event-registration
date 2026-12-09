import { useMutation, useQueryClient } from '@tanstack/react-query';

import { QUERY_KEYS } from '@/config/constants';
import {
  type CheckInAttendeeInput,
  type CheckInResult,
  checkInAttendee,
} from '@/lib/domain/attendance';

/** Checks in a registered attendee while preserving first-check-in timestamp invariance. */
export function useCheckInAttendeeMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CheckInAttendeeInput): Promise<CheckInResult> => checkInAttendee(payload),
    onSuccess: (_result, variables) => {
      queryClient.invalidateQueries({
        queryKey: ['admin-attendance-search', variables.event_id],
      });
      queryClient.invalidateQueries({
        queryKey: QUERY_KEYS.adminAttendanceAnswers(variables.event_id),
      });
      queryClient.invalidateQueries({
        queryKey: QUERY_KEYS.adminAttendanceSlotSummaries(variables.event_id),
      });
    },
  });
}
