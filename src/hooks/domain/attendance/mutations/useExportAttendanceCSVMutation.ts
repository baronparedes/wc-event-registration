import { useMutation } from '@tanstack/react-query';

import { exportAttendanceCsv } from '@/lib/domain/attendance';

/** Triggers a dedicated attendance CSV export for an event. */
export function useExportAttendanceCSVMutation(eventId: string) {
  return useMutation({
    mutationFn: () => exportAttendanceCsv(eventId),
  });
}
