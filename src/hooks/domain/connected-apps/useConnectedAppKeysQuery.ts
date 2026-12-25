import { useQuery } from '@tanstack/react-query';

import { connectedAppsKeys } from '@/config/constants';
import { fetchConnectedAppKeys } from '@/lib/domain/connected-apps';

export function useConnectedAppKeysQuery(appSlug: string | null) {
  return useQuery({
    queryKey: connectedAppsKeys.keys(appSlug ?? ''),
    queryFn: () => fetchConnectedAppKeys(appSlug ?? ''),
    enabled: Boolean(appSlug),
  });
}
