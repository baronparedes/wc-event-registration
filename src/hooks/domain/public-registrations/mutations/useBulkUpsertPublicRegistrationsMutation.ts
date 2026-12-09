import { useMutation, useQueryClient } from '@tanstack/react-query';

import {
  type BulkUpsertPublicRegistrationsRequest,
  type BulkUpsertPublicRegistrationsResponse,
  bulkUpsertPublicRegistrations,
} from '@/lib/domain/public-registrations';

import { ADMIN_PUBLIC_REGISTRATIONS_QUERY_KEY } from '../queries/useAdminPublicRegistrationsQuery';

/** Bulk-upserts public registrations (create or update) using server-side validation. */
export function useBulkUpsertPublicRegistrationsMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (
      input: BulkUpsertPublicRegistrationsRequest,
    ): Promise<BulkUpsertPublicRegistrationsResponse> => bulkUpsertPublicRegistrations(input),
    onSuccess: (_result, variables) => {
      queryClient.invalidateQueries({
        queryKey: ADMIN_PUBLIC_REGISTRATIONS_QUERY_KEY(variables.event_id),
      });
      queryClient.invalidateQueries({
        queryKey: ['publicRegistrationCount', variables.event_id],
      });
    },
  });
}
