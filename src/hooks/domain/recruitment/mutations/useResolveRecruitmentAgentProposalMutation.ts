import { useMutation, useQueryClient } from '@tanstack/react-query';

import { QUERY_KEYS } from '@/config/constants';
import {
  type ResolveRecruitmentAgentProposalsPayload,
  resolveRecruitmentAgentProposals,
} from '@/lib/domain/recruitment';

export function useResolveRecruitmentAgentProposalMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: ResolveRecruitmentAgentProposalsPayload) =>
      resolveRecruitmentAgentProposals(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['recruitment-agent-queue'] });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminRecruitmentApplications() });
      void queryClient.invalidateQueries({ queryKey: ['admin-recruitment-application'] });
    },
  });
}
