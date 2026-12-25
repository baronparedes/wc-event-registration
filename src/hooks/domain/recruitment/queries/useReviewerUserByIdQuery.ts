import { useQuery } from '@tanstack/react-query';

import { QUERY_KEYS, QUERY_STALE_TIME_MS } from '@/config/constants';
import { type ReviewerUserItem, fetchReviewerUserById } from '@/lib/domain/recruitment';

export function useReviewerUserByIdQuery(id?: string, enabled = true) {
  return useQuery<ReviewerUserItem | null>({
    queryKey: QUERY_KEYS.reviewerUserById(id),
    queryFn: () => (id ? fetchReviewerUserById(id) : Promise.resolve(null)),
    enabled: enabled && Boolean(id),
    staleTime: QUERY_STALE_TIME_MS.adminList,
  });
}
