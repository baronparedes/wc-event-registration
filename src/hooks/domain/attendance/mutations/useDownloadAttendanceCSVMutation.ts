import { useMutation } from '@tanstack/react-query';

import { downloadAttendanceCsv } from '@/lib/domain/attendance';

/** Downloads the attendance CSV template with existing attendee answers. */
export function useDownloadAttendanceCSVMutation(eventId: string) {
  return useMutation({
    mutationFn: () => downloadAttendanceCsv(eventId),
  });
}
