import { useMutation, useQueryClient } from '@tanstack/react-query';

import {
  type RunRecruitmentAgentScanPayload,
  runRecruitmentAgentScan,
} from '@/lib/domain/recruitment';

export function useRunRecruitmentAgentMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: RunRecruitmentAgentScanPayload = {}) => runRecruitmentAgentScan(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['recruitment-agent-queue'] });
    },
  });
}
