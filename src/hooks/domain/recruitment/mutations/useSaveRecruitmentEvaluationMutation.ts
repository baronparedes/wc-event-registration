import { useMutation, useQueryClient } from '@tanstack/react-query';

import { QUERY_KEYS } from '@/config/constants';
import {
  type SaveRecruitmentEvaluationInput,
  saveRecruitmentEvaluation,
} from '@/lib/domain/recruitment';

export function useSaveRecruitmentEvaluationMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: SaveRecruitmentEvaluationInput) => saveRecruitmentEvaluation(input),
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
