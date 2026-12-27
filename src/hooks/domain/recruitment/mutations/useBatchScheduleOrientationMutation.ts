import { useMutation, useQueryClient } from '@tanstack/react-query';

import { QUERY_KEYS } from '@/config/constants';
import {
  type BatchScheduleOrientationInput,
  batchScheduleOrientation,
} from '@/lib/domain/recruitment';

export function useBatchScheduleOrientationMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: BatchScheduleOrientationInput) => batchScheduleOrientation(input),
    onSuccess: async (result) => {
      const detailInvalidations = result.scheduled_application_ids.flatMap((applicationId) => [
        queryClient.invalidateQueries({
          queryKey: QUERY_KEYS.adminRecruitmentApplication(applicationId),
        }),
        queryClient.invalidateQueries({
          queryKey: QUERY_KEYS.myRecruitmentAssignmentDetail(applicationId),
        }),
      ]);

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminRecruitmentApplications() }),
        queryClient.invalidateQueries({
          queryKey: QUERY_KEYS.adminRecruitmentEligibleOrientationApplicants(),
        }),
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.myRecruitmentApplication() }),
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.myRecruitmentAssignments() }),
        queryClient.invalidateQueries({ queryKey: ['hub-calendar', 'scheduled-recruitments'] }),
        ...detailInvalidations,
      ]);
    },
  });
}
