import { useMutation } from '@tanstack/react-query';

import { exportUnregisteredMembersCsv } from '@/lib/domain/attendance';

/** Triggers CSV export for unregistered members in an event. */
export function useExportUnregisteredMembersCSVMutation(eventId: string) {
  return useMutation({
    mutationFn: () => exportUnregisteredMembersCsv(eventId),
  });
}
