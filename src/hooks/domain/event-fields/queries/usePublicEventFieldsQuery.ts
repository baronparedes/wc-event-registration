import { useQuery } from '@tanstack/react-query';

import { QUERY_KEYS, QUERY_STALE_TIME_MS } from '@/config/constants';
import { fetchPublicEventFields, validatePublicEventFieldConfig } from '@/lib/domain/event-fields';
import type {
  EventFieldApplicability,
  EventFieldConfigValidationResult,
} from '@/lib/domain/event-fields';

export function usePublicEventFieldsQuery(
  eventId: string | undefined,
  audience: Exclude<EventFieldApplicability, 'both'> | undefined,
) {
  return useQuery({
    queryKey: QUERY_KEYS.publicEventFields(eventId, audience),
    queryFn: async () => {
      if (!eventId) {
        return { validFields: [], issues: [] } as EventFieldConfigValidationResult;
      }

      const fields = await fetchPublicEventFields(eventId, audience);
      return validatePublicEventFieldConfig(fields);
    },
    enabled: Boolean(eventId),
    staleTime: QUERY_STALE_TIME_MS.long,
  });
}
