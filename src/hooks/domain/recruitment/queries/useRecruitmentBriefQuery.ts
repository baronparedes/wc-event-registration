import { useQuery } from '@tanstack/react-query';

import {
  type RecruitmentBrief,
  type RecruitmentBriefMode,
  generateRecruitmentBrief,
} from '@/lib/domain/recruitment/aiBriefApi';

export const RECRUITMENT_BRIEF_QUERY_KEY = (applicationId: string, mode: RecruitmentBriefMode) =>
  ['recruitment', 'ai-brief', applicationId, mode] as const;

export const RECRUITMENT_BRIEF_STALE_TIME = 10 * 60 * 1000; // 10 minutes

export function useRecruitmentBriefQuery(applicationId: string, mode: RecruitmentBriefMode) {
  return useQuery<RecruitmentBrief, Error>({
    queryKey: RECRUITMENT_BRIEF_QUERY_KEY(applicationId, mode),
    queryFn: () => generateRecruitmentBrief({ applicationId, mode }),
    enabled: false,
    staleTime: RECRUITMENT_BRIEF_STALE_TIME,
    retry: false,
  });
}
