import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { type ExcusedMemberRecord, fetchMemberExcusedSchedule } from '@/lib/domain/members';

export type { ExcusedMemberRecord };

export function useGetMemberExcusedSchedule(
  year: number,
  monthIndex: number,
  userId?: string,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: ['member-excused-schedule', year, monthIndex, userId ?? 'me'],
    queryFn: () => fetchMemberExcusedSchedule(year, monthIndex, userId),
    placeholderData: keepPreviousData,
    staleTime: 5 * 60 * 1000,
    enabled: options?.enabled ?? true,
  });
}
