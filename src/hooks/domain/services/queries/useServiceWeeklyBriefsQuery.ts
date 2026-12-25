import { useQuery } from '@tanstack/react-query';

import { type ServiceWeeklyBrief, fetchServiceWeeklyBriefs } from '@/lib/domain/services';

import { SERVICE_WEEKLY_BRIEFS_QUERY_KEY } from './useServiceWeeklyBriefQuery';

export function useServiceWeeklyBriefsQuery(limit = 20) {
  return useQuery({
    queryKey: [...SERVICE_WEEKLY_BRIEFS_QUERY_KEY, 'list', limit],
    queryFn: async (): Promise<ServiceWeeklyBrief[]> => {
      return fetchServiceWeeklyBriefs(limit);
    },
    staleTime: 5 * 60 * 1000,
  });
}
