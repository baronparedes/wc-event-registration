import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { type ExcusedMemberRecord, fetchExcusedMembers } from '@/lib/domain/members';

export type { ExcusedMemberRecord };

export function useGetExcusedMembers(
  year: number,
  monthIndex: number,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: ['admin-hub-calendar-excused', year, monthIndex],
    queryFn: () => fetchExcusedMembers(year, monthIndex),
    placeholderData: keepPreviousData,
    staleTime: 5 * 60 * 1000,
    enabled: options?.enabled ?? true,
  });
}
