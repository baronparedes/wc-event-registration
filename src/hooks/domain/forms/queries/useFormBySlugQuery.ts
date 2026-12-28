import { useQuery } from '@tanstack/react-query';

import { QUERY_STALE_TIME_MS } from '@/config/constants';
import { type PublicFormLookupResult, fetchPublicFormBySlug } from '@/lib/domain/forms';

export function formBySlugQueryKey(slug: string, authScope?: string | null) {
  return authScope
    ? (['form-by-slug', slug, authScope] as const)
    : (['form-by-slug', slug] as const);
}

export function useFormBySlugQuery(slug?: string, authScope?: string | null) {
  return useQuery<PublicFormLookupResult, Error>({
    queryKey: formBySlugQueryKey(slug ?? '', authScope),
    enabled: Boolean(slug),
    queryFn: async (): Promise<PublicFormLookupResult> => {
      if (!slug) {
        return { form: null, authRequired: false };
      }
      return fetchPublicFormBySlug(slug);
    },
    staleTime: QUERY_STALE_TIME_MS.short,
  });
}
