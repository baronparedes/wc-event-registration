import { useQuery } from '@tanstack/react-query';

import { connectedAppsKeys } from '@/config/constants';
import { searchActiveMembersForAppAccess } from '@/lib/domain/connected-apps';

export function useAppAccessMemberSearchQuery(searchTerm: string, enabled = true) {
  const normalized = searchTerm.trim();

  return useQuery({
    queryKey: connectedAppsKeys.memberSearch(normalized),
    queryFn: () => searchActiveMembersForAppAccess(normalized),
    enabled,
    staleTime: 30_000,
  });
}
