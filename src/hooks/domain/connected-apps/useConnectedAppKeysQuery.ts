import { useQuery } from '@tanstack/react-query';

import { fetchConnectedAppKeys } from '@/lib/domain/connected-apps';

import { connectedAppsKeys } from './queryKeys';

export function useConnectedAppKeysQuery(appSlug: string | null) {
  return useQuery({
    queryKey: connectedAppsKeys.keys(appSlug ?? ''),
    queryFn: () => fetchConnectedAppKeys(appSlug ?? ''),
    enabled: Boolean(appSlug),
  });
}
