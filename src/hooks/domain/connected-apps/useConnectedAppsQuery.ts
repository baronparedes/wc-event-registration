import { useQuery } from '@tanstack/react-query';

import { fetchConnectedApps } from '@/lib/domain/connected-apps';

import { connectedAppsKeys } from './queryKeys';

export function useConnectedAppsQuery(enabled = true) {
  return useQuery({
    queryKey: connectedAppsKeys.list(),
    queryFn: fetchConnectedApps,
    enabled,
  });
}
