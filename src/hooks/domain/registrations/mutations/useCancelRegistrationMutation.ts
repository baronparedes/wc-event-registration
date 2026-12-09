import { useMutation, useQueryClient } from '@tanstack/react-query';

import { type CancelRegistrationRequest, cancelRegistration } from '@/lib/domain/registrations';

import { ADMIN_REGISTRATIONS_QUERY_KEY } from '../queries/useAdminRegistrationsQuery';

/**
 * Cancels a registration by marking its status as 'cancelled'.
 * Invalidates the registrations list query on success.
 */
export function useCancelRegistrationMutation(eventId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CancelRegistrationRequest) => cancelRegistration(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ADMIN_REGISTRATIONS_QUERY_KEY(eventId) });
    },
  });
}
