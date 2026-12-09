import { useQuery } from '@tanstack/react-query';

import { QUERY_STALE_TIME_MS } from '@/config/constants';
import { type AdminForm, fetchPublicFormBySlug } from '@/lib/domain/forms';

export function formBySlugQueryKey(slug: string) {
  return ['form-by-slug', slug] as const;
}

export function useFormBySlugQuery(slug?: string) {
  return useQuery<AdminForm | null, Error>({
    queryKey: formBySlugQueryKey(slug ?? ''),
    enabled: Boolean(slug),
    queryFn: async (): Promise<AdminForm | null> => {
      if (!slug) return null;
      return fetchPublicFormBySlug(slug);
    },
    staleTime: QUERY_STALE_TIME_MS.short,
  });
}
