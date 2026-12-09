import { useQuery } from '@tanstack/react-query';

import { QUERY_STALE_TIME_MS } from '@/config/constants';
import { fetchPublicAttendeeCheck } from '@/lib/domain/public-registrations';

const PUBLIC_ATTENDEE_CHECK_QUERY_KEY = (
  email: string | null | undefined,
  eventSlug: string | null | undefined,
) => ['publicAttendeeCheck', email ?? '', eventSlug ?? ''] as const;

/**
 * Check if an email already has a registration for the given event.
 * Used to detect existing registrations before submission.
 */
export function usePublicAttendeeCheckQuery(
  email: string | null | undefined,
  eventSlug: string | null | undefined,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: PUBLIC_ATTENDEE_CHECK_QUERY_KEY(email, eventSlug),
    queryFn: async () => {
      if (!email || !eventSlug) {
        return null;
      }

      return fetchPublicAttendeeCheck(email, eventSlug);
    },
    enabled: Boolean(email && eventSlug) && (options?.enabled ?? true),
    staleTime: QUERY_STALE_TIME_MS.immediate,
  });
}
