import { useMutation, useQueryClient } from '@tanstack/react-query';

import { QUERY_KEYS } from '@/config/constants';
import { submitRecruitmentApplication } from '@/lib/domain/recruitment';
import type { RecruitmentStep1Input } from '@/lib/domain/recruitment';

import { MEMBER_ACTIVE_REACTIVATION_QUERY_KEY } from '../queries/useMemberActiveReactivationQuery';

export function useSubmitRecruitmentApplicationMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: RecruitmentStep1Input) => submitRecruitmentApplication(input),
    onSuccess: async (_data, variables) => {
      const targetUserId = variables.upgrading_user_id ?? variables.reactivating_user_id;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminRecruitmentApplications() }),
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.myRecruitmentApplication() }),
        ...(targetUserId
          ? [
              queryClient.invalidateQueries({
                queryKey: MEMBER_ACTIVE_REACTIVATION_QUERY_KEY(targetUserId),
              }),
            ]
          : []),
      ]);
    },
  });
}
