import { useMutation, useQueryClient } from '@tanstack/react-query';

import { QUERY_KEYS } from '@/config/constants';
import {
  type SubmitPublicRegistrationRequest,
  submitPublicRegistration,
} from '@/lib/domain/public-registrations';

/**
 * Submit a public registration with attendee info and field responses.
 * Handles both new registrations and updates based on duplicate policy.
 */
export function useSubmitPublicRegistrationMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: SubmitPublicRegistrationRequest) => submitPublicRegistration(data),
    onSuccess: (_data, variables) => {
      // Invalidate check query for this email/event to reflect new registration
      queryClient.invalidateQueries({
        queryKey: ['publicAttendeeCheck', variables.attendee.email, variables.event_slug],
      });

      // Refresh event availability header data (includes registered count)
      queryClient.invalidateQueries({
        queryKey: QUERY_KEYS.publicEventBySlug(variables.event_slug),
      });
    },
  });
}
