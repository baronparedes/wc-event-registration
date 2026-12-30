import { useMutation, useQueryClient } from '@tanstack/react-query';

import { QUERY_KEYS } from '@/config/constants';
import {
  type OverrideRecruitmentDetailsInput,
  overrideRecruitmentDetails,
} from '@/lib/domain/recruitment';

export function useOverrideRecruitmentDetailsMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: OverrideRecruitmentDetailsInput) => overrideRecruitmentDetails(input),
    onSuccess: async (_result, variables) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminRecruitmentApplications() }),
        queryClient.invalidateQueries({
          queryKey: QUERY_KEYS.adminRecruitmentApplication(variables.application_id),
        }),
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.myRecruitmentApplication() }),
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.myRecruitmentAssignments() }),
        queryClient.invalidateQueries({
          queryKey: QUERY_KEYS.myRecruitmentAssignmentDetail(variables.application_id),
        }),
        queryClient.invalidateQueries({ queryKey: ['hub-calendar', 'scheduled-recruitments'] }),
      ]);
    },
  });
}
