import { useQuery } from '@tanstack/react-query';

import { connectedAppsKeys } from '@/config/constants';
import { fetchConnectedApps } from '@/lib/domain/connected-apps';

export function useConnectedAppsQuery(enabled = true) {
  return useQuery({
    queryKey: connectedAppsKeys.list(),
    queryFn: fetchConnectedApps,
    enabled,
  });
}
