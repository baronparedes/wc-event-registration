import { useQuery } from '@tanstack/react-query';

import { QUERY_KEYS } from '@/config/constants';
import { fetchEligibleOrientationApplicants } from '@/lib/domain/recruitment';

export function useEligibleOrientationApplicantsQuery(enabled = true) {
  return useQuery({
    queryKey: QUERY_KEYS.adminRecruitmentEligibleOrientationApplicants(),
    queryFn: fetchEligibleOrientationApplicants,
    enabled,
    staleTime: 1000 * 30,
  });
}
