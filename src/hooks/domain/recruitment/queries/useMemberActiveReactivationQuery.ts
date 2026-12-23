import { useQuery } from '@tanstack/react-query';

import {
  type ActiveMemberReactivationSummary,
  fetchActiveReactivationForMember,
} from '@/lib/domain/recruitment';

export const MEMBER_ACTIVE_REACTIVATION_QUERY_KEY = (userId: string) =>
  ['member-active-reactivation', userId] as const;

export function useMemberActiveReactivationQuery(userId: string | undefined, enabled = true) {
  return useQuery<ActiveMemberReactivationSummary | null>({
    queryKey: MEMBER_ACTIVE_REACTIVATION_QUERY_KEY(userId ?? ''),
    queryFn: () => fetchActiveReactivationForMember(userId ?? ''),
    enabled: Boolean(userId) && enabled,
    staleTime: 30_000,
  });
}
