import { useQuery } from '@tanstack/react-query';

import { fetchActiveMembersByRoles } from '@/lib/domain/connected-apps';

import { connectedAppsKeys } from './queryKeys';

export function useActiveMembersByRolesQuery(roles: string[], enabled = true) {
  return useQuery({
    queryKey: connectedAppsKeys.membersByRoles(roles),
    queryFn: () => fetchActiveMembersByRoles(roles),
    enabled: enabled && roles.length > 0,
    staleTime: 30_000,
  });
}
