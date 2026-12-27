import { useQuery } from '@tanstack/react-query';

import { QUERY_KEYS } from '@/config/constants';
import { fetchMyRecruitmentAssignmentDetail } from '@/lib/domain/recruitment';

export function useMyRecruitmentAssignmentDetailQuery(
  applicationId: string | undefined,
  enabled = true,
) {
  return useQuery({
    queryKey: QUERY_KEYS.myRecruitmentAssignmentDetail(applicationId),
    queryFn: () => fetchMyRecruitmentAssignmentDetail(applicationId!),
    enabled: Boolean(applicationId) && enabled,
  });
}
