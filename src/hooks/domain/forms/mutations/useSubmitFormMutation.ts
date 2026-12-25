import { useMutation, useQueryClient } from '@tanstack/react-query';

import { type SubmitFormSubmissionPayload, submitFormSubmission } from '@/lib/domain/forms';

export function useSubmitFormMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: SubmitFormSubmissionPayload) => {
      return submitFormSubmission(payload);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['form-submissions'] });
    },
  });
}
