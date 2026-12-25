import { useMutation, useQueryClient } from '@tanstack/react-query';

import { type FormFieldInput, createFormField, updateFormField } from '@/lib/domain/forms';

import { formFieldsQueryKey } from '../queries/useFormFieldsQuery';

export function useSaveFormFieldMutation(formId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, data }: { id?: string; data: FormFieldInput }) => {
      if (id) {
        return updateFormField(id, data);
      }
      return createFormField(formId, data);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: formFieldsQueryKey(formId, true) });
      void queryClient.invalidateQueries({ queryKey: formFieldsQueryKey(formId, false) });
    },
  });
}
