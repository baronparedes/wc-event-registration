import { useQuery } from '@tanstack/react-query';

import { fetchAppAccessEvents } from '@/lib/domain/connected-apps';

import { connectedAppsKeys } from './queryKeys';

export function useAppAccessEventsQuery(appSlug?: string, enabled = true) {
  return useQuery({
    queryKey: connectedAppsKeys.events(appSlug),
    queryFn: () => fetchAppAccessEvents(appSlug),
    enabled,
  });
}
