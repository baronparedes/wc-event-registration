import { useMutation } from '@tanstack/react-query';

import {
  type GenerateRecruitmentDraftPayload,
  type GenerateRecruitmentDraftResponse,
  generateRecruitmentDraft,
} from '@/lib/domain/recruitment/aiDraftApi';

export function useGenerateRecruitmentDraftMutation() {
  return useMutation<GenerateRecruitmentDraftResponse, Error, GenerateRecruitmentDraftPayload>({
    mutationFn: (payload) => generateRecruitmentDraft(payload),
  });
}
