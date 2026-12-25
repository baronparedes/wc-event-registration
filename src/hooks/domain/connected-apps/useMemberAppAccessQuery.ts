import { useQuery } from '@tanstack/react-query';

import { connectedAppsKeys } from '@/config/constants';
import { fetchMemberAppAccess } from '@/lib/domain/connected-apps';

export function useMemberAppAccessQuery(userId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: connectedAppsKeys.member(userId ?? ''),
    queryFn: () => fetchMemberAppAccess(userId ?? ''),
    enabled: Boolean(userId) && enabled,
  });
}
