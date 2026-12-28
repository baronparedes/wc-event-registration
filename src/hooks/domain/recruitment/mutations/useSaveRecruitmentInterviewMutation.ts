import { useMutation, useQueryClient } from '@tanstack/react-query';

import { QUERY_KEYS } from '@/config/constants';
import {
  type SaveRecruitmentInterviewInput,
  saveRecruitmentInterview,
} from '@/lib/domain/recruitment';

export function useSaveRecruitmentInterviewMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: SaveRecruitmentInterviewInput) => saveRecruitmentInterview(input),
    onSuccess: async (_result, variables) => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: QUERY_KEYS.adminRecruitmentApplication(variables.application_id),
        }),
        queryClient.invalidateQueries({
          queryKey: QUERY_KEYS.myRecruitmentAssignmentDetail(variables.application_id),
        }),
        queryClient.invalidateQueries({
          queryKey: QUERY_KEYS.myRecruitmentAssignments(),
        }),
      ]);
    },
  });
}
