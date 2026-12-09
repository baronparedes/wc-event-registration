import { useMutation, useQueryClient } from '@tanstack/react-query';

import {
  type ReactivatePublicRegistrationRequest,
  reactivatePublicRegistration,
} from '@/lib/domain/public-registrations';

/**
 * Mutation to reactivate a cancelled public registration by marking its status as 'submitted'.
 * Invalidates admin public registrations queries on success.
 */
export function useReactivatePublicRegistrationMutation(eventId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: ReactivatePublicRegistrationRequest) => reactivatePublicRegistration(data),
    onSuccess: () => {
      // Invalidate both event and admin queries for public registrations
      queryClient.invalidateQueries({
        queryKey: ['admin-public-registrations', eventId],
      });
      queryClient.invalidateQueries({
        queryKey: ['publicRegistrationCount', eventId],
      });
    },
  });
}
