import { useQuery } from '@tanstack/react-query';

import { connectedAppsKeys } from '@/config/constants';
import { fetchActiveMembersByRoles } from '@/lib/domain/connected-apps';

export function useActiveMembersByRolesQuery(roles: string[], enabled = true) {
  return useQuery({
    queryKey: connectedAppsKeys.membersByRoles(roles),
    queryFn: () => fetchActiveMembersByRoles(roles),
    enabled: enabled && roles.length > 0,
    staleTime: 30_000,
  });
}
