import { useMutation, useQueryClient } from '@tanstack/react-query';

import {
  type CancelPublicRegistrationRequest,
  cancelPublicRegistration,
} from '@/lib/domain/public-registrations';

/**
 * Mutation for admins to cancel a public registration by marking its status as 'cancelled'.
 * Invalidates admin public registrations queries on success.
 */
export function useCancelPublicRegistrationMutation(eventId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CancelPublicRegistrationRequest) => cancelPublicRegistration(data),
    onSuccess: () => {
      // Invalidate both event and admin queries for public registrations
      queryClient.invalidateQueries({
        queryKey: ['admin-public-registrations', eventId],
      });
      queryClient.invalidateQueries({
        queryKey: ['publicRegistrationCount', eventId],
      });
      queryClient.invalidateQueries({
        queryKey: ['publicAttendeeCheck'],
      });
      queryClient.invalidateQueries({
        queryKey: ['public-event-by-slug'],
      });
      queryClient.invalidateQueries({
        queryKey: ['event-slot-availability', eventId],
      });
    },
  });
}
