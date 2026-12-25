import { useQuery } from '@tanstack/react-query';

import { QUERY_KEYS, QUERY_STALE_TIME_MS } from '@/config/constants';
import { type ReviewerUserItem, fetchReviewerUsers } from '@/lib/domain/recruitment';

export function useReviewerUsersQuery(searchTerm = '', enabled = true) {
  const trimmed = searchTerm.trim();

  return useQuery<ReviewerUserItem[]>({
    queryKey: QUERY_KEYS.reviewerUsers(trimmed),
    queryFn: () => fetchReviewerUsers(trimmed),
    enabled,
    staleTime: QUERY_STALE_TIME_MS.adminList,
  });
}
