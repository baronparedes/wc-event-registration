import { useMutation, useQueryClient } from '@tanstack/react-query';

import { reorderFormFields } from '@/lib/domain/forms';

import { formFieldsQueryKey } from '../queries/useFormFieldsQuery';

export function useReorderFormFieldsMutation(formId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (orderedIds: string[]) => {
      await reorderFormFields(formId, orderedIds);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: formFieldsQueryKey(formId, true) });
      void queryClient.invalidateQueries({ queryKey: formFieldsQueryKey(formId, false) });
    },
  });
}
