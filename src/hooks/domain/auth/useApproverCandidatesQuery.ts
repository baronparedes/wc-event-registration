import { useQuery } from '@tanstack/react-query';

import { type ApproverCandidateItem, searchApproverCandidates } from '@/lib/domain/auth';

export const APPROVER_CANDIDATES_QUERY_KEY = ['approver-candidates'] as const;

export function useApproverCandidatesQuery(search = '', enabled = true, limit = 50) {
  return useQuery<ApproverCandidateItem[]>({
    queryKey: [...APPROVER_CANDIDATES_QUERY_KEY, search.trim().toLowerCase(), limit],
    queryFn: () => searchApproverCandidates(search, limit),
    enabled,
    staleTime: 2 * 60 * 1000,
  });
}
