import { useQuery } from '@tanstack/react-query';

import { fetchMemberAppAccess } from '@/lib/domain/connected-apps';

import { connectedAppsKeys } from './queryKeys';

export function useMemberAppAccessQuery(userId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: connectedAppsKeys.member(userId ?? ''),
    queryFn: () => fetchMemberAppAccess(userId ?? ''),
    enabled: Boolean(userId) && enabled,
  });
}
