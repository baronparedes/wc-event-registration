/* c8 ignore start */
import { useQuery } from '@tanstack/react-query';

import { QUERY_KEYS } from '@/config/constants';
import { type AttendeeSearchResult, searchAttendees } from '@/lib/domain/attendance';

/** Searches registered and public attendees by member ID, name fragment, or email token. */
export function useSearchAttendeesQuery(eventId: string | undefined, searchToken: string) {
  const normalizedSearchToken = searchToken.trim();

  return useQuery({
    queryKey: QUERY_KEYS.adminAttendanceSearchByTerm(eventId, normalizedSearchToken),
    queryFn: async (): Promise<AttendeeSearchResult[]> => {
      if (!eventId || normalizedSearchToken.length === 0) {
        return [];
      }

      return searchAttendees({
        event_id: eventId,
        search_token: normalizedSearchToken,
      });
    },
    enabled: Boolean(eventId) && normalizedSearchToken.length > 0,
  });
}
/* c8 ignore stop */
