import { useQuery } from '@tanstack/react-query';

import { connectedAppsKeys } from '@/config/constants';
import { fetchActiveMemberRoleCounts } from '@/lib/domain/connected-apps';

export function useActiveMemberRoleCountsQuery(enabled = true) {
  return useQuery({
    queryKey: connectedAppsKeys.roleCounts(),
    queryFn: fetchActiveMemberRoleCounts,
    enabled,
    staleTime: 60_000,
  });
}
