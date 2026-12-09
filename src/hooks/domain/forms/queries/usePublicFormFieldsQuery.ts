import { useQuery } from '@tanstack/react-query';

import { QUERY_STALE_TIME_MS } from '@/config/constants';
import { type FormField, fetchPublicFormFields } from '@/lib/domain/forms';

export function publicFormFieldsQueryKey(formId: string, audience?: 'members' | 'public') {
  return ['public-form-fields', formId, audience ?? 'all'] as const;
}

export function usePublicFormFieldsQuery(formId?: string, audience?: 'members' | 'public') {
  return useQuery<FormField[], Error>({
    queryKey: publicFormFieldsQueryKey(formId ?? '', audience),
    enabled: Boolean(formId),
    queryFn: async (): Promise<FormField[]> => {
      if (!formId) return [];
      return fetchPublicFormFields(formId, audience);
    },
    staleTime: QUERY_STALE_TIME_MS.short,
  });
}
