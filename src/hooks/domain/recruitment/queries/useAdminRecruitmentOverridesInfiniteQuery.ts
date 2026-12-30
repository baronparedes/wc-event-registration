import { useInfiniteQuery } from '@tanstack/react-query';

import { PAGINATION_DEFAULTS, QUERY_KEYS, QUERY_STALE_TIME_MS } from '@/config/constants';
import {
  type RecruitmentApplicationStatus,
  type RecruitmentOverrideRowItem,
  type RecruitmentOverridesQuickFilter,
  fetchAdminRecruitmentOverridesPage,
} from '@/lib/domain/recruitment';
import { decodeOffsetCursor, getTotalPages } from '@/lib/infrastructure';

type AdminRecruitmentOverridesParams = {
  pageSize?: number;
  searchTerm?: string;
  status?: RecruitmentApplicationStatus;
  currentStep?: number;
  quickFilter?: RecruitmentOverridesQuickFilter;
};

export type AdminRecruitmentOverridesPage = {
  items: RecruitmentOverrideRowItem[];
  nextCursor: string | null;
  hasMore: boolean;
  totalCount: number;
  totalPages: number;
};

export function adminRecruitmentOverridesInfiniteQueryKey(
  pageSize: number,
  searchTerm: string,
  status: RecruitmentApplicationStatus | undefined,
  currentStep: number | undefined,
  quickFilter: RecruitmentOverridesQuickFilter,
) {
  return [
    ...QUERY_KEYS.adminRecruitmentApplications(),
    'overrides',
    pageSize,
    searchTerm,
    status ?? 'all',
    currentStep ?? 'all',
    quickFilter,
  ] as const;
}

export function useAdminRecruitmentOverridesInfiniteQuery(
  params?: AdminRecruitmentOverridesParams,
) {
  const pageSize = params?.pageSize ?? PAGINATION_DEFAULTS.adminRegistrationsPageSize;
  const searchTerm = params?.searchTerm?.trim() ?? '';
  const status = params?.status;
  const currentStep = params?.currentStep;
  const quickFilter = params?.quickFilter ?? 'all';

  return useInfiniteQuery<AdminRecruitmentOverridesPage, Error>({
    queryKey: adminRecruitmentOverridesInfiniteQueryKey(
      pageSize,
      searchTerm,
      status,
      currentStep,
      quickFilter,
    ),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    queryFn: async ({ pageParam }): Promise<AdminRecruitmentOverridesPage> => {
      const offset = decodeOffsetCursor(pageParam as string | null);
      const { rows, count } = await fetchAdminRecruitmentOverridesPage({
        offset,
        pageSize,
        searchTerm,
        status,
        currentStep,
        quickFilter,
      });
      const totalCount = count ?? 0;
      const hasMore = offset + rows.length < totalCount;

      return {
        items: rows,
        hasMore,
        nextCursor: hasMore ? String(offset + pageSize) : null,
        totalCount,
        totalPages: getTotalPages(totalCount, pageSize),
      };
    },
    staleTime: QUERY_STALE_TIME_MS.adminList,
    refetchOnWindowFocus: false,
  });
}
