import { useQuery } from '@tanstack/react-query';

import {
  type ScheduledRecruitmentEntry,
  fetchHubCalendarScheduledRecruitments,
} from '@/lib/domain/hub-calendar';

export function useHubCalendarRecruitmentsQuery(
  year: number,
  monthIndex: number,
  options?: { enabled?: boolean },
) {
  const enabled = options?.enabled ?? true;

  return useQuery<ScheduledRecruitmentEntry[]>({
    queryKey: ['hub-calendar', 'scheduled-recruitments', year, monthIndex],
    queryFn: () => fetchHubCalendarScheduledRecruitments(year, monthIndex),
    enabled,
    staleTime: 2 * 60 * 1000,
  });
}
