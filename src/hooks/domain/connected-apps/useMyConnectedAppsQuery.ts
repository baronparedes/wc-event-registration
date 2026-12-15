import { useQuery } from '@tanstack/react-query';

import { fetchMyConnectedApps } from '@/lib/domain/connected-apps';

import { connectedAppsKeys } from './queryKeys';

export function useMyConnectedAppsQuery(enabled = true) {
  return useQuery({
    queryKey: connectedAppsKeys.mine(),
    queryFn: fetchMyConnectedApps,
    enabled,
  });
}
