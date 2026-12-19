import { useQuery } from '@tanstack/react-query';

import { fetchActiveMemberRoleCounts } from '@/lib/domain/connected-apps';

import { connectedAppsKeys } from './queryKeys';

export function useActiveMemberRoleCountsQuery(enabled = true) {
  return useQuery({
    queryKey: connectedAppsKeys.roleCounts(),
    queryFn: fetchActiveMemberRoleCounts,
    enabled,
    staleTime: 60_000,
  });
}
