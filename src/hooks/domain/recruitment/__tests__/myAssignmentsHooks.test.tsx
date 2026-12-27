import type { ReactNode } from 'react';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { QUERY_KEYS } from '@/config/constants';
import {
  useAddRecruiterNoteMutation,
  useMyRecruitmentAssignmentDetailQuery,
  useMyRecruitmentAssignmentsQuery,
  useUpdateRecruitmentStageMutation,
} from '@/hooks/domain/recruitment';

const {
  mockFetchMyRecruitmentAssignments,
  mockFetchMyRecruitmentAssignmentDetail,
  mockAddRecruiterNote,
  mockUpdateRecruitmentStage,
} = vi.hoisted(() => ({
  mockFetchMyRecruitmentAssignments: vi.fn(),
  mockFetchMyRecruitmentAssignmentDetail: vi.fn(),
  mockAddRecruiterNote: vi.fn(),
  mockUpdateRecruitmentStage: vi.fn(),
}));

vi.mock('@/lib/domain/recruitment', () => ({
  fetchMyRecruitmentAssignments: () => mockFetchMyRecruitmentAssignments(),
  fetchMyRecruitmentAssignmentDetail: (id: string) => mockFetchMyRecruitmentAssignmentDetail(id),
  addRecruiterNote: (input: unknown) => mockAddRecruiterNote(input),
  updateRecruitmentStage: (input: unknown) => mockUpdateRecruitmentStage(input),
}));

function createWrapper(queryClient: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  };
}

describe('recruitment assignment hooks', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('fetches my recruitment assignments when enabled', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    mockFetchMyRecruitmentAssignments.mockResolvedValueOnce([{ transaction_id: 'tx-1' }]);

    const { result } = renderHook(() => useMyRecruitmentAssignmentsQuery(true), {
      wrapper: createWrapper(queryClient),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual([{ transaction_id: 'tx-1' }]);
  });

  it('fetches my recruitment assignment detail when applicationId is provided', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    mockFetchMyRecruitmentAssignmentDetail.mockResolvedValueOnce({ application: { id: 'app-1' } });

    const { result } = renderHook(() => useMyRecruitmentAssignmentDetailQuery('app-1', true), {
      wrapper: createWrapper(queryClient),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(mockFetchMyRecruitmentAssignmentDetail).toHaveBeenCalledWith('app-1');
  });

  it('adds recruiter note and invalidates admin and assignment queries', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
    mockAddRecruiterNote.mockResolvedValueOnce({ success: true });

    const { result } = renderHook(() => useAddRecruiterNoteMutation(), {
      wrapper: createWrapper(queryClient),
    });

    await act(async () => {
      await result.current.mutateAsync({
        application_id: 'app-1',
        step_number: 2,
        content: 'Great session',
      });
    });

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

  it('updates recruitment stage and invalidates admin and assignment queries', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
    mockUpdateRecruitmentStage.mockResolvedValueOnce({ success: true });

    const { result } = renderHook(() => useUpdateRecruitmentStageMutation(), {
      wrapper: createWrapper(queryClient),
    });

    await act(async () => {
      await result.current.mutateAsync({
        action: 'update_stage',
        application_id: 'app-1',
        step_number: 3,
        status: 'completed',
      });
    });

    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: QUERY_KEYS.adminRecruitmentApplications(),
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: QUERY_KEYS.adminRecruitmentApplication('app-1'),
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: QUERY_KEYS.myRecruitmentAssignments(),
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: QUERY_KEYS.myRecruitmentAssignmentDetail('app-1'),
    });
  });
});
