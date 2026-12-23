import { useMutation, useQueryClient } from '@tanstack/react-query';

import { ADMIN_MEMBERS_QUERY_KEY } from '@/hooks/domain/members';
import { ADMIN_MEMBER_QUERY_KEY } from '@/hooks/domain/members/queries/useAdminMemberQuery';
import {
  type StartMemberReactivationPayload,
  type StartMemberReactivationResponse,
  startMemberReactivation,
} from '@/lib/domain/recruitment';

import { MEMBER_ACTIVE_REACTIVATION_QUERY_KEY } from '../queries/useMemberActiveReactivationQuery';

export function useStartMemberReactivationMutation() {
  const queryClient = useQueryClient();

  return useMutation<StartMemberReactivationResponse, Error, StartMemberReactivationPayload>({
    mutationFn: (payload) => startMemberReactivation(payload),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ADMIN_MEMBERS_QUERY_KEY() });
      queryClient.invalidateQueries({ queryKey: ADMIN_MEMBER_QUERY_KEY(variables.user_id) });
      queryClient.invalidateQueries({ queryKey: ['admin-member', variables.user_id, true] });
      queryClient.invalidateQueries({
        queryKey: MEMBER_ACTIVE_REACTIVATION_QUERY_KEY(variables.user_id),
      });
      queryClient.invalidateQueries({ queryKey: ['admin-recruitment-applications'] });
    },
  });
}
