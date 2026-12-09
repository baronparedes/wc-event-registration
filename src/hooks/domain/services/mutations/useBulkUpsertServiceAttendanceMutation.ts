import { useMutation, useQueryClient } from '@tanstack/react-query';

import {
  type BulkServiceAttendanceCsvRowInput,
  type BulkUpsertServiceAttendanceRequest,
  type BulkUpsertServiceAttendanceResponse,
  bulkUpsertServiceAttendance,
} from '@/lib/domain/services';

import { SERVICE_LAYOUTS_QUERY_KEY } from '../queries/useServiceLayoutsQuery';

export type {
  BulkServiceAttendanceCsvRowInput,
  BulkUpsertServiceAttendanceRequest,
  BulkUpsertServiceAttendanceResponse,
};

export function useBulkUpsertServiceAttendanceMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: BulkUpsertServiceAttendanceRequest) =>
      bulkUpsertServiceAttendance(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['service-attendance'] });
      // Invalidate layouts and seats just in case
      void queryClient.invalidateQueries({ queryKey: SERVICE_LAYOUTS_QUERY_KEY });
      void queryClient.invalidateQueries({ queryKey: ['service-seats'] });
    },
  });
}
