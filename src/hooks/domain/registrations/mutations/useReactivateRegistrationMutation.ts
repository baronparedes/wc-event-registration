import { useMutation, useQueryClient } from '@tanstack/react-query';

import {
  type ReactivateRegistrationRequest,
  reactivateRegistration,
} from '@/lib/domain/registrations';

import { ADMIN_REGISTRATIONS_QUERY_KEY } from '../queries/useAdminRegistrationsQuery';

/**
 * Reactivates a registration by restoring its status from 'cancelled' to 'submitted'.
 * Invalidates the registrations list query on success.
 */
export function useReactivateRegistrationMutation(eventId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: ReactivateRegistrationRequest) => reactivateRegistration(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ADMIN_REGISTRATIONS_QUERY_KEY(eventId) });
    },
  });
}
