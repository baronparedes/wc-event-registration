import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { QUERY_KEYS } from '@/config/constants';
import * as recruitmentDomain from '@/lib/domain/recruitment';

import { useSaveRecruitmentEvaluationMutation } from '../useSaveRecruitmentEvaluationMutation';

describe('useSaveRecruitmentEvaluationMutation', () => {
  it('calls saveRecruitmentEvaluation and invalidates recruitment detail and assignment queries', async () => {
    const queryClient = new QueryClient();
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
    const saveSpy = vi.spyOn(recruitmentDomain, 'saveRecruitmentEvaluation').mockResolvedValue({
      success: true,
      evaluation_sheet: {
        id: 'sheet-1',
        application_id: 'app-1',
        attempt_number: 1,
        role: 'Prayer Coach',
        status: 'submitted',
        evaluator_user_id: 'user-1',
        evaluator_name: 'Coach Maria',
        evaluation_date: '2026-12-29T09:00:00Z',
        metadata_responses: { number_of_visitors: 2 },
        criterion_ratings: { greeting_1: 4 },
        total_score: 4,
        rated_items_count: 1,
        computed_rating: 4,
        computed_recommendation: 'passed',
        recommendation: 'passed',
        comments: 'Excellent',
        submitted_at: '2026-12-29T09:30:00Z',
        submitted_by: 'user-1',
        created_at: '2026-12-29T09:00:00Z',
        updated_at: '2026-12-29T09:30:00Z',
        updated_by: 'user-1',
      },
    });

    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );

    const { result } = renderHook(() => useSaveRecruitmentEvaluationMutation(), { wrapper });

    await result.current.mutateAsync({
      application_id: 'app-1',
      attempt_number: 1,
      role: 'Prayer Coach',
      mode: 'submit',
      evaluator_name: 'Coach Maria',
      evaluation_date: '2026-12-29T09:00:00Z',
      metadata_responses: { number_of_visitors: 2 },
      criterion_ratings: { greeting_1: 4 },
      recommendation: 'passed',
      comments: 'Excellent',
    });

    expect(saveSpy).toHaveBeenCalledTimes(1);
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: QUERY_KEYS.adminRecruitmentApplication('app-1'),
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: QUERY_KEYS.myRecruitmentAssignmentDetail('app-1'),
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: QUERY_KEYS.myRecruitmentAssignments(),
    });
  });
});
