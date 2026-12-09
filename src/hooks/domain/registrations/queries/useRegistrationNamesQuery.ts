import { useQuery } from '@tanstack/react-query';

import { fetchRegistrationNames } from '@/lib/domain/registrations';

interface UseRegistrationNamesQueryOptions {
  enabled?: boolean;
}

export const REGISTRATION_NAMES_QUERY_KEY = (eventId: string) =>
  ['registration-names', eventId] as const;

/**
 * Loads event-wide registration names/answers for sharing and caches results to avoid repeated
 * calls to the rate-limited export Edge Function.
 */
export function useRegistrationNamesQuery(
  eventId: string,
  options: UseRegistrationNamesQueryOptions = {},
) {
  return useQuery({
    queryKey: REGISTRATION_NAMES_QUERY_KEY(eventId),
    enabled: options.enabled ?? true,
    staleTime: 2 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
    queryFn: () => fetchRegistrationNames(eventId),
  });
}
