import { useQuery } from '@tanstack/react-query';

import { QUERY_STALE_TIME_MS } from '@/config/constants';
import {
  type MemberExcusesDashboardSummary,
  fetchAdminMemberExcusesKpis,
} from '@/lib/domain/members';

export const ADMIN_MEMBERS_EXCUSES_DASHBOARD_QUERY_KEY = [
  'admin-members-excuses-dashboard',
] as const;

export function useAdminMembersExcusesDashboardQuery() {
  return useQuery<MemberExcusesDashboardSummary, Error>({
    queryKey: ADMIN_MEMBERS_EXCUSES_DASHBOARD_QUERY_KEY,
    queryFn: async (): Promise<MemberExcusesDashboardSummary> => {
      const row = await fetchAdminMemberExcusesKpis();
      return {
        todayDate: row.today_date,
        nextSundayDate: row.next_sunday_date,
        returningSoonEndDate: row.returning_soon_end_date,
        totalExcusesCount: row.total_excuses_count,
        kpis: {
          currentlyOnLongLeaveCount: row.currently_on_long_leave_count,
          upcomingSundayExcusesCount: row.upcoming_sunday_excuses_count,
          pendingLongLeavesCount: row.pending_long_leaves_count,
          returningSoonCount: row.returning_soon_count,
        },
      };
    },
    staleTime: QUERY_STALE_TIME_MS.adminList,
  });
}
