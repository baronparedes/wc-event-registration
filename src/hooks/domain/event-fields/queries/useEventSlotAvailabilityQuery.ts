import { useQuery } from '@tanstack/react-query';

import { QUERY_KEYS, QUERY_STALE_TIME_MS } from '@/config/constants';
import { fetchEventSlotAvailability } from '@/lib/domain/event-fields';

/**
 * Fetches per-option slot usage for an event so the registration UI can show remaining capacity.
 */
export function useEventSlotAvailabilityQuery(eventId: string | undefined) {
  return useQuery({
    queryKey: QUERY_KEYS.eventSlotAvailability(eventId),
    enabled: Boolean(eventId),
    queryFn: async () => {
      if (!eventId) {
        return null;
      }

      return fetchEventSlotAvailability(eventId);
    },
    staleTime: QUERY_STALE_TIME_MS.long,
  });
}
