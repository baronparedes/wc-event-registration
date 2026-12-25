import { useMutation, useQueryClient } from '@tanstack/react-query';

import { type AdminFormInput, createForm, updateForm } from '@/lib/domain/forms';
import { localDateTimeToUTC8ISO } from '@/lib/infrastructure';

import { adminFormQueryKey } from '../queries/useAdminFormQuery';
import { ADMIN_FORMS_QUERY_KEY } from '../queries/useAdminFormsQuery';
import { PUBLIC_FORMS_QUERY_KEY } from '../queries/usePublicFormsQuery';

function normalizeFormWindowTimestamp(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/([+-]\d{2}:?\d{2}|Z)$/i.test(trimmed)) {
    return trimmed;
  }
  return localDateTimeToUTC8ISO(trimmed);
}

export function useSaveFormMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, data }: { id?: string; data: AdminFormInput }) => {
      const normalizedData: AdminFormInput = {
        ...data,
        ...(data.submission_opens_at !== undefined
          ? { submission_opens_at: normalizeFormWindowTimestamp(data.submission_opens_at) }
          : {}),
        ...(data.submission_closes_at !== undefined
          ? { submission_closes_at: normalizeFormWindowTimestamp(data.submission_closes_at) }
          : {}),
      };

      if (id) {
        return updateForm(id, normalizedData);
      }
      return createForm(normalizedData);
    },
    onSuccess: (form) => {
      void queryClient.invalidateQueries({ queryKey: ADMIN_FORMS_QUERY_KEY });
      void queryClient.invalidateQueries({ queryKey: PUBLIC_FORMS_QUERY_KEY });
      // Invalidate public form-by-slug queries so submission pages see updated metadata & window
      void queryClient.invalidateQueries({ queryKey: ['form-by-slug'] });
      if (form?.id) {
        void queryClient.invalidateQueries({ queryKey: adminFormQueryKey(form.id) });
      }
    },
  });
}
