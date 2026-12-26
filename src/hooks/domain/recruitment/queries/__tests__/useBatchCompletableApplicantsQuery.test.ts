import { type ReactNode, createElement } from 'react';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fetchBatchCompletableApplicants } from '@/lib/domain/recruitment';

import { useBatchCompletableApplicantsQuery } from '../useBatchCompletableApplicantsQuery';

vi.mock('@/lib/domain/recruitment', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/domain/recruitment')>();
  return {
    ...actual,
    fetchBatchCompletableApplicants: vi.fn(),
  };
});

describe('useBatchCompletableApplicantsQuery', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('fetches completable applicants for the given step when enabled', async () => {
    vi.mocked(fetchBatchCompletableApplicants).mockResolvedValue([
      {
        id: 'app-1',
        full_name: 'Test Applicant',
        nickname: 'Test Nick',
        email: 'applicant@example.com',
        phone: '09171234567',
        avatar_object_key: null,
        current_step: 3,
        desired_role: 'Usher',
        confirmed_role: 'Usher',
        dgroup_approval_status: 'approved',
        scheduledSession: {
          transactionId: 'tx-1',
          attemptNumber: 1,
          scheduledAt: '2026-12-27T11:00:00+08:00',
          assignedReviewerId: 'rev-1',
          assignedReviewerName: 'Test Coach',
        },
      },
    ]);

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client: queryClient }, children);

    const { result } = renderHook(() => useBatchCompletableApplicantsQuery(3, true), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(fetchBatchCompletableApplicants).toHaveBeenCalledWith(3);
    expect(result.current.data).toHaveLength(1);
  });

  it('does not fetch when disabled', () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client: queryClient }, children);

    renderHook(() => useBatchCompletableApplicantsQuery(4, false), { wrapper });
    expect(fetchBatchCompletableApplicants).not.toHaveBeenCalled();
  });
});
