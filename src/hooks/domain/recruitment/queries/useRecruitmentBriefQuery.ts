import { useCallback, useState } from 'react';

import { useQuery, useQueryClient } from '@tanstack/react-query';

import {
  type RecruitmentBriefMode,
  type RecruitmentBriefResult,
  generateRecruitmentBrief,
} from '@/lib/domain/recruitment/aiBriefApi';

export const RECRUITMENT_BRIEF_QUERY_KEY = (applicationId: string, mode: RecruitmentBriefMode) =>
  ['recruitment', 'ai-brief', applicationId, mode] as const;

export const RECRUITMENT_BRIEF_STALE_TIME = 10 * 60 * 1000; // 10 minutes

export interface UseRecruitmentBriefQueryOptions {
  autoLoad?: boolean;
  readOnly?: boolean;
}

export function useRecruitmentBriefQuery(
  applicationId: string,
  mode: RecruitmentBriefMode,
  options?: UseRecruitmentBriefQueryOptions,
) {
  const queryClient = useQueryClient();
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<Error | null>(null);

  const isReadOnly = Boolean(options?.readOnly);
  const queryKey = isReadOnly
    ? ([...RECRUITMENT_BRIEF_QUERY_KEY(applicationId, mode), 'readonly'] as const)
    : RECRUITMENT_BRIEF_QUERY_KEY(applicationId, mode);

  const query = useQuery<RecruitmentBriefResult, Error>({
    queryKey,
    queryFn: () =>
      generateRecruitmentBrief(
        isReadOnly ? { applicationId, mode, readOnly: true } : { applicationId, mode },
      ),
    enabled: Boolean(applicationId) && Boolean(options?.autoLoad || options?.readOnly),
    staleTime: RECRUITMENT_BRIEF_STALE_TIME,
    retry: false,
  });

  const refreshBrief = useCallback(async () => {
    if (!applicationId) return undefined;
    setIsRefreshing(true);
    setRefreshError(null);
    try {
      const freshResult = await generateRecruitmentBrief({
        applicationId,
        mode,
        forceRefresh: true,
      });
      queryClient.setQueryData(RECRUITMENT_BRIEF_QUERY_KEY(applicationId, mode), freshResult);
      return freshResult;
    } catch (err) {
      const normalizedError =
        err instanceof Error ? err : new Error('Failed to refresh Hub AI recruitment brief');
      setRefreshError(normalizedError);
      return undefined;
    } finally {
      setIsRefreshing(false);
    }
  }, [applicationId, mode, queryClient]);

  return {
    ...query,
    error: refreshError ?? query.error,
    refreshBrief,
    isRefreshing,
  };
}
