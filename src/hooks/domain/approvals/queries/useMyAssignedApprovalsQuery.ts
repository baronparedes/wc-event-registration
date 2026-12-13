import { useQuery } from '@tanstack/react-query';

import { type ApprovalRequest, fetchMyAssignedApprovals } from '@/lib/domain/approvals';

export const MY_ASSIGNED_APPROVALS_QUERY_KEY = ['my-assigned-approvals'] as const;

export function useMyAssignedApprovalsQuery(enabled = true) {
  return useQuery<ApprovalRequest[], Error>({
    queryKey: MY_ASSIGNED_APPROVALS_QUERY_KEY,
    queryFn: fetchMyAssignedApprovals,
    enabled,
    staleTime: 30 * 1000,
  });
}
