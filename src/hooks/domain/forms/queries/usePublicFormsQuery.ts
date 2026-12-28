import { useQuery } from '@tanstack/react-query';

import { QUERY_STALE_TIME_MS } from '@/config/constants';
import { type AdminForm, fetchPublicForms } from '@/lib/domain/forms';

export const PUBLIC_FORMS_QUERY_KEY = ['public-forms'] as const;

export function usePublicFormsQuery(authScope?: string | null) {
  return useQuery<AdminForm[], Error>({
    queryKey: authScope ? [...PUBLIC_FORMS_QUERY_KEY, authScope] : PUBLIC_FORMS_QUERY_KEY,
    queryFn: () => fetchPublicForms(),
    staleTime: QUERY_STALE_TIME_MS.short,
  });
}
