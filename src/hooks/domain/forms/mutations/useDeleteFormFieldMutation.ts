import { useMutation, useQueryClient } from '@tanstack/react-query';

import { deleteFormField } from '@/lib/domain/forms';

import { formFieldsQueryKey } from '../queries/useFormFieldsQuery';

export function useDeleteFormFieldMutation(formId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (fieldId: string) => {
      await deleteFormField(fieldId);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: formFieldsQueryKey(formId, true) });
      void queryClient.invalidateQueries({ queryKey: formFieldsQueryKey(formId, false) });
    },
  });
}
