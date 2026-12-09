import { useMutation, useQueryClient } from '@tanstack/react-query';

import { QUERY_KEYS } from '@/config/constants';
import {
  type BulkUpsertAttendanceAnswersInput,
  type BulkUpsertAttendanceAnswersResponse,
  bulkUpsertAttendanceAnswers,
} from '@/lib/domain/attendance';

/** Bulk-upserts attendance answers for multiple attendees using server-side validation. */
export function useBulkUpsertAttendanceAnswersMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (
      input: BulkUpsertAttendanceAnswersInput,
    ): Promise<BulkUpsertAttendanceAnswersResponse> => bulkUpsertAttendanceAnswers(input),
    onSuccess: (_result, variables) => {
      queryClient.invalidateQueries({
        queryKey: QUERY_KEYS.adminAttendanceAnswers(variables.event_id),
      });
    },
  });
}
