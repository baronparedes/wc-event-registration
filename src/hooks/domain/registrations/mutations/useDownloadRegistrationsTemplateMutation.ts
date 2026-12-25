import { useMutation } from '@tanstack/react-query';

import { downloadRegistrationsTemplateCsv } from '@/lib/domain/registrations';

/** Downloads the registrations CSV template with all members and existing registration answers. */
export function useDownloadRegistrationsTemplateMutation(eventId: string) {
  return useMutation({
    mutationFn: () => downloadRegistrationsTemplateCsv(eventId),
  });
}
