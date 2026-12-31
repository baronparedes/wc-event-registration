import { useQuery } from '@tanstack/react-query';

import { QUERY_KEYS } from '@/config/constants';
import {
  type RecruitmentAgentCategory,
  fetchRecruitmentAgentQueue,
} from '@/lib/domain/recruitment';

export interface UseRecruitmentAgentQueueParams {
  status?: 'pending' | 'executed' | 'dismissed' | 'failed';
  category?: RecruitmentAgentCategory;
  enabled?: boolean;
}

export function useRecruitmentAgentQueueQuery(params: UseRecruitmentAgentQueueParams = {}) {
  const { status = 'pending', category, enabled = true } = params;

  return useQuery({
    queryKey: QUERY_KEYS.recruitmentAgentQueue(status, category),
    queryFn: () => fetchRecruitmentAgentQueue({ status, category }),
    enabled,
    staleTime: 30_000,
  });
}
