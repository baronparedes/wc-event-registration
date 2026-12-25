import { useMutation } from '@tanstack/react-query';

import { exportRegistrationsCsv } from '@/lib/domain/registrations';

/**
 * Triggers a CSV export for all registrations of an event.
 * Calls the export-registrations-csv Edge Function and returns CSV plus optional filename.
 */
export function useExportRegistrationsCSVMutation(eventId: string) {
  return useMutation({
    mutationFn: () => exportRegistrationsCsv(eventId),
  });
}
