import { useQuery } from '@tanstack/react-query';

import { QUERY_KEYS } from '@/config/constants';
import { fetchMyRecruitmentAssignments } from '@/lib/domain/recruitment';

export function useMyRecruitmentAssignmentsQuery(enabled = true) {
  return useQuery({
    queryKey: QUERY_KEYS.myRecruitmentAssignments(),
    queryFn: fetchMyRecruitmentAssignments,
    enabled,
  });
}
