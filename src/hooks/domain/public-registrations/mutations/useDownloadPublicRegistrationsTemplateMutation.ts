import { useMutation } from '@tanstack/react-query';

import { downloadPublicRegistrationsTemplateCsv } from '@/lib/domain/public-registrations';

/** Downloads the public registrations CSV template with existing public registration answers. */
export function useDownloadPublicRegistrationsTemplateMutation(eventId: string) {
  return useMutation({
    mutationFn: () => downloadPublicRegistrationsTemplateCsv(eventId),
  });
}
