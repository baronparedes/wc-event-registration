import { useQuery } from '@tanstack/react-query';

import { QUERY_STALE_TIME_MS } from '@/config/constants';
import { type AdminForm, fetchPublicForms } from '@/lib/domain/forms';

export const PUBLIC_FORMS_QUERY_KEY = ['public-forms'] as const;

export function usePublicFormsQuery() {
  return useQuery<AdminForm[], Error>({
    queryKey: PUBLIC_FORMS_QUERY_KEY,
    queryFn: () => fetchPublicForms(),
    staleTime: QUERY_STALE_TIME_MS.short,
  });
}
