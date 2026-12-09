import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import { QUERY_KEYS } from '@/config/constants';
import {
  type SubmitRegistrationError,
  type SubmitRegistrationRequest,
  type SubmitRegistrationResult,
  type SubmitRegistrationSuccess,
  submitRegistration,
} from '@/lib/domain/registrations';
import { logger } from '@/lib/infrastructure';

export type {
  SubmitRegistrationError,
  SubmitRegistrationRequest,
  SubmitRegistrationResult,
  SubmitRegistrationSuccess,
};

/**
 * Hook for submitting registration through submit-registration-v2 Edge Function.
 * Handles duplicate policy enforcement, idempotency, and persistence.
 *
 * @returns React Query mutation for submitting registration
 */
export function useSubmitRegistrationMutation(eventId?: string) {
  const queryClient = useQueryClient();

  return useMutation<SubmitRegistrationResult, Error, SubmitRegistrationRequest>({
    mutationFn: async (data) => {
      logger.debug('Submitting registration via Edge Function:', data);
      return submitRegistration(data);
    },
    onSuccess: (result, variables) => {
      if (!result.success) {
        return;
      }

      queryClient.invalidateQueries({
        queryKey: QUERY_KEYS.publicEventBySlug(variables.event_slug),
      });

      if (eventId) {
        queryClient.invalidateQueries({
          queryKey: QUERY_KEYS.eventSlotAvailability(eventId),
        });
      }
    },
    onError: (error) => {
      logger.error('Registration mutation error:', error);
      toast.error('Failed to submit registration. Please try again.');
    },
  });
}
