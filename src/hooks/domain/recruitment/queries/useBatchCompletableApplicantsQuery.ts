import { useQuery } from '@tanstack/react-query';

import { QUERY_KEYS } from '@/config/constants';
import {
  type BatchCompletableStepNumber,
  fetchBatchCompletableApplicants,
} from '@/lib/domain/recruitment';

export function useBatchCompletableApplicantsQuery(
  stepNumber: BatchCompletableStepNumber,
  enabled = true,
) {
  return useQuery({
    queryKey: QUERY_KEYS.adminRecruitmentBatchCompletableApplicants(stepNumber),
    queryFn: () => fetchBatchCompletableApplicants(stepNumber),
    enabled,
    staleTime: 1000 * 30,
  });
}
