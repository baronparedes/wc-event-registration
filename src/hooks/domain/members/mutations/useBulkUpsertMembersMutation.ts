import { useMutation, useQueryClient } from '@tanstack/react-query';

import {
  type BulkUpsertMembersInput,
  type BulkUpsertMembersResponse,
  bulkUpsertMembers,
} from '@/lib/domain/members';

import { ADMIN_MEMBERS_IMPORT_SNAPSHOT_QUERY_KEY } from '../queries/useAdminMembersImportSnapshotQuery';
import { ADMIN_MEMBERS_QUERY_KEY } from '../queries/useAdminMembersQuery';

export type { BulkUpsertMembersInput, BulkUpsertMembersResponse };

/** Executes atomic member CSV upsert through admin Edge Function. */
export function useBulkUpsertMembersMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: BulkUpsertMembersInput): Promise<BulkUpsertMembersResponse> =>
      bulkUpsertMembers(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ADMIN_MEMBERS_QUERY_KEY() });
      queryClient.invalidateQueries({ queryKey: ADMIN_MEMBERS_IMPORT_SNAPSHOT_QUERY_KEY() });
    },
  });
}
