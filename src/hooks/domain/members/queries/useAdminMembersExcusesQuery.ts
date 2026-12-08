import { useInfiniteQuery } from '@tanstack/react-query';

import { PAGINATION_DEFAULTS, QUERY_STALE_TIME_MS } from '@/config/constants';
import {
  type MemberExcuseKpiFilter,
  type MemberExcuseRecord,
  type MemberExcuseStatusFilter,
  type MemberExcuseTypeFilter,
  RETURNING_SOON_WINDOW_DAYS,
  addDaysToIsoDate,
  enrichMemberExcuseRecord,
  fetchAdminMemberExcusesPage,
  getManilaTodayIso,
  getNextUpcomingSundayIso,
} from '@/lib/domain/members';
import { decodeOffsetCursor, getTotalPages } from '@/lib/infrastructure';

export const ADMIN_MEMBERS_EXCUSES_QUERY_KEY = () => ['admin-members-excuses'] as const;

export interface AdminMembersExcusesPageParams {
  pageSize?: number;
  kpiFilter?: MemberExcuseKpiFilter;
  typeFilter?: MemberExcuseTypeFilter;
  statusFilter?: MemberExcuseStatusFilter;
  searchTerm?: string;
}

export interface AdminMembersExcusesPage {
  items: MemberExcuseRecord[];
  nextCursor: string | null;
  hasMore: boolean;
  totalCount: number;
  totalPages: number;
}

export function useAdminMembersExcusesQuery(params?: AdminMembersExcusesPageParams) {
  const pageSize = params?.pageSize ?? PAGINATION_DEFAULTS.adminMemberExcusesPageSize;
  const kpiFilter = params?.kpiFilter ?? 'all';
  const typeFilter = params?.typeFilter ?? 'all';
  const statusFilter = params?.statusFilter ?? 'all';
  const searchTerm = params?.searchTerm?.trim() ?? '';

  return useInfiniteQuery<AdminMembersExcusesPage, Error>({
    queryKey: [
      ...ADMIN_MEMBERS_EXCUSES_QUERY_KEY(),
      pageSize,
      kpiFilter,
      typeFilter,
      statusFilter,
      searchTerm,
    ],
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage: AdminMembersExcusesPage) => lastPage.nextCursor,
    queryFn: async ({ pageParam }): Promise<AdminMembersExcusesPage> => {
      const offset = decodeOffsetCursor(pageParam as string | null);
      const { rows, count } = await fetchAdminMemberExcusesPage({
        offset,
        pageSize,
        kpiFilter,
        typeFilter,
        statusFilter,
        searchTerm,
      });

      const totalCount = count ?? 0;
      if (!rows.length) {
        return {
          items: [],
          nextCursor: null,
          hasMore: false,
          totalCount,
          totalPages: getTotalPages(totalCount, pageSize),
        };
      }

      const todayDate = getManilaTodayIso();
      const nextSundayDate = getNextUpcomingSundayIso(todayDate);
      const returningSoonEndDate = addDaysToIsoDate(todayDate, RETURNING_SOON_WINDOW_DAYS);

      const items = rows.map((row) =>
        enrichMemberExcuseRecord(row, { todayDate, nextSundayDate, returningSoonEndDate }),
      );

      const hasMore = offset + items.length < totalCount;
      const nextCursor = hasMore ? String(offset + pageSize) : null;

      return {
        items,
        nextCursor,
        hasMore,
        totalCount,
        totalPages: getTotalPages(totalCount, pageSize),
      };
    },
    staleTime: QUERY_STALE_TIME_MS.adminList,
  });
}
