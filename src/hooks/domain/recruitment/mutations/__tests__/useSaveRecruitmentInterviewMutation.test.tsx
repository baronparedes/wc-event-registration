import type { ReactNode } from 'react';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { QUERY_KEYS } from '@/config/constants';
import {
  type SaveRecruitmentInterviewInput,
  saveRecruitmentInterview,
} from '@/lib/domain/recruitment';

import { useSaveRecruitmentInterviewMutation } from '../useSaveRecruitmentInterviewMutation';

vi.mock('@/lib/domain/recruitment', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/domain/recruitment')>();
  return {
    ...actual,
    saveRecruitmentInterview: vi.fn(),
  };
});

describe('useSaveRecruitmentInterviewMutation', () => {
  it('calls saveRecruitmentInterview and invalidates recruitment and assignment queries', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { mutations: { retry: false } },
    });
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    vi.mocked(saveRecruitmentInterview).mockResolvedValueOnce({
      success: true,
      interview_sheet: {
        id: 'sheet-1',
        application_id: 'app-1',
        attempt_number: 1,
        status: 'draft',
        interviewer_user_id: null,
        interviewer_name: 'Test Coach',
        interview_date: null,
        checklist_responses: {},
        question_responses: {},
        show_role_specific_sections: false,
        recommendation: null,
        overall_remarks: null,
        submitted_at: null,
        submitted_by: null,
        created_at: '2026-12-28T00:00:00Z',
        updated_at: '2026-12-28T00:00:00Z',
        updated_by: null,
      },
    });

    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );

    const { result } = renderHook(() => useSaveRecruitmentInterviewMutation(), { wrapper });

    const payload: SaveRecruitmentInterviewInput = {
      application_id: 'app-1',
      attempt_number: 1,
      mode: 'draft',
      interviewer_name: 'Test Coach',
      interview_date: null,
      checklist_responses: {},
      question_responses: {},
      show_role_specific_sections: false,
      recommendation: null,
      overall_remarks: null,
    };

    await act(async () => {
      await result.current.mutateAsync(payload);
    });

    expect(saveRecruitmentInterview).toHaveBeenCalledWith(payload);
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
