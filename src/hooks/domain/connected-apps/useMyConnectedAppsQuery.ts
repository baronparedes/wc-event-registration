import { useQuery } from '@tanstack/react-query';

import { connectedAppsKeys } from '@/config/constants';
import { fetchMyConnectedApps } from '@/lib/domain/connected-apps';

export function useMyConnectedAppsQuery(enabled = true) {
  return useQuery({
    queryKey: connectedAppsKeys.mine(),
    queryFn: fetchMyConnectedApps,
    enabled,
  });
}
