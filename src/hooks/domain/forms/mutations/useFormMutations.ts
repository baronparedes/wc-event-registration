import { useMutation, useQueryClient } from '@tanstack/react-query';

import {
  createForm,
  createFormField,
  deleteFormField,
  reorderFormFields,
  submitFormSubmission,
  updateForm,
  updateFormField,
} from '@/lib/domain/forms';
import type {
  AdminFormInput,
  FormFieldInput,
  SubmitFormSubmissionPayload,
} from '@/lib/domain/forms';
import { localDateTimeToUTC8ISO } from '@/lib/infrastructure';

import { adminFormQueryKey } from '../queries/useAdminFormQuery';
import { ADMIN_FORMS_QUERY_KEY } from '../queries/useAdminFormsQuery';
import { formFieldsQueryKey } from '../queries/useFormFieldsQuery';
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
      } else {
        return createForm(normalizedData);
      }
    },
    onSuccess: (form) => {
      queryClient.invalidateQueries({ queryKey: ADMIN_FORMS_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: PUBLIC_FORMS_QUERY_KEY });
      // Invalidate public form-by-slug queries so submission pages see updated metadata & window
      queryClient.invalidateQueries({ queryKey: ['form-by-slug'] });
      if (form?.id) {
        queryClient.invalidateQueries({ queryKey: adminFormQueryKey(form.id) });
      }
    },
  });
}

export function useSaveFormFieldMutation(formId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, data }: { id?: string; data: FormFieldInput }) => {
      if (id) {
        return updateFormField(id, data);
      } else {
        return createFormField(formId, data);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: formFieldsQueryKey(formId, true) });
      queryClient.invalidateQueries({ queryKey: formFieldsQueryKey(formId, false) });
    },
  });
}

export function useDeleteFormFieldMutation(formId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (fieldId: string) => {
      await deleteFormField(fieldId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: formFieldsQueryKey(formId, true) });
      queryClient.invalidateQueries({ queryKey: formFieldsQueryKey(formId, false) });
    },
  });
}

export function useReorderFormFieldsMutation(formId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (orderedIds: string[]) => {
      // Update display_order for each field based on its new position in a single RPC call
      await reorderFormFields(formId, orderedIds);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: formFieldsQueryKey(formId, true) });
      queryClient.invalidateQueries({ queryKey: formFieldsQueryKey(formId, false) });
    },
  });
}

export function useSubmitFormMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: SubmitFormSubmissionPayload) => {
      return submitFormSubmission(payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['form-submissions'] });
    },
  });
}
