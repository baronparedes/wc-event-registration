import { useQuery } from '@tanstack/react-query';

import { QUERY_KEYS } from '@/config/constants';
import { fetchAgentReviewers } from '@/lib/domain/recruitment';

export function useAgentReviewersQuery(enabled = true) {
  return useQuery({
    queryKey: [...QUERY_KEYS.recruitmentAgentQueue(), 'reviewers'] as const,
    queryFn: fetchAgentReviewers,
    enabled,
    staleTime: 60_000,
  });
}
