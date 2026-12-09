import { useMutation, useQueryClient } from '@tanstack/react-query';

import {
  type BulkUpsertRegistrationsRequest,
  type BulkUpsertRegistrationsResponse,
  bulkUpsertRegistrations,
} from '@/lib/domain/registrations';

import { ADMIN_REGISTRATIONS_QUERY_KEY } from '../queries/useAdminRegistrationsQuery';

/** Bulk-upserts registrations (create or update) for multiple members using server-side validation. */
export function useBulkUpsertRegistrationsMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: BulkUpsertRegistrationsRequest): Promise<BulkUpsertRegistrationsResponse> =>
      bulkUpsertRegistrations(input),
    onSuccess: (_result, variables) => {
      queryClient.invalidateQueries({
        queryKey: ADMIN_REGISTRATIONS_QUERY_KEY(variables.event_id),
      });
    },
  });
}
