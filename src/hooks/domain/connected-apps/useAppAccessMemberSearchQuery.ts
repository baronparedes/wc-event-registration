import { useQuery } from '@tanstack/react-query';

import { searchActiveMembersForAppAccess } from '@/lib/domain/connected-apps';

import { connectedAppsKeys } from './queryKeys';

export function useAppAccessMemberSearchQuery(searchTerm: string, enabled = true) {
  const normalized = searchTerm.trim();

  return useQuery({
    queryKey: connectedAppsKeys.memberSearch(normalized),
    queryFn: () => searchActiveMembersForAppAccess(normalized),
    enabled,
    staleTime: 30_000,
  });
}
