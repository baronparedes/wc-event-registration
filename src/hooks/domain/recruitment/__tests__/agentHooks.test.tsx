import type { ReactNode } from 'react';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useResolveRecruitmentAgentProposalMutation } from '../mutations/useResolveRecruitmentAgentProposalMutation';
import { useRunRecruitmentAgentMutation } from '../mutations/useRunRecruitmentAgentMutation';
import { useAgentReviewersQuery } from '../queries/useAgentReviewersQuery';
import { useRecruitmentAgentQueueQuery } from '../queries/useRecruitmentAgentQueueQuery';

const mockFetchQueue = vi.fn();
const mockFetchReviewers = vi.fn();
const mockRunScan = vi.fn();
const mockResolve = vi.fn();

vi.mock('@/lib/domain/recruitment', () => ({
  fetchRecruitmentAgentQueue: (...args: unknown[]) => mockFetchQueue(...args),
  fetchAgentReviewers: (...args: unknown[]) => mockFetchReviewers(...args),
  runRecruitmentAgentScan: (...args: unknown[]) => mockRunScan(...args),
  resolveRecruitmentAgentProposals: (...args: unknown[]) => mockResolve(...args),
}));

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return { wrapper, invalidateSpy };
}

describe('recruitment agent domain hooks', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('useRecruitmentAgentQueueQuery fetches queue with status and category', async () => {
    mockFetchQueue.mockResolvedValue({ latestRun: null, proposals: [], pendingCount: 0 });
    const { wrapper } = createWrapper();

    const { result } = renderHook(
      () => useRecruitmentAgentQueueQuery({ status: 'executed', category: 'scheduling' }),
      { wrapper },
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(mockFetchQueue).toHaveBeenCalledWith({ status: 'executed', category: 'scheduling' });
  });

  it('useRunRecruitmentAgentMutation runs scan and invalidates queue queries', async () => {
    mockRunScan.mockResolvedValue({ success: true, proposals: [] });
    const { wrapper, invalidateSpy } = createWrapper();

    const { result } = renderHook(() => useRunRecruitmentAgentMutation(), { wrapper });
    await result.current.mutateAsync({ category: 'screening' });

    expect(mockRunScan).toHaveBeenCalledWith({ category: 'screening' });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['recruitment-agent-queue'] });
  });

  it('useResolveRecruitmentAgentProposalMutation resolves proposals and invalidates recruitment queries', async () => {
    mockResolve.mockResolvedValue({
      success: true,
      succeededCount: 1,
      failedCount: 0,
      outcomes: [],
    });
    const { wrapper, invalidateSpy } = createWrapper();

    const { result } = renderHook(() => useResolveRecruitmentAgentProposalMutation(), { wrapper });
    await result.current.mutateAsync({ decision: 'approve', proposalIds: ['p-1'] });

    expect(mockResolve).toHaveBeenCalledWith({ decision: 'approve', proposalIds: ['p-1'] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['recruitment-agent-queue'] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['admin-recruitment-applications'] });
  });

  it('useAgentReviewersQuery fetches reviewers with gender metadata', async () => {
    mockFetchReviewers.mockResolvedValue([{ id: 'oic-1', role: 'OIC', gender: 'Male' }]);
    const { wrapper } = createWrapper();

    const { result } = renderHook(() => useAgentReviewersQuery(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(mockFetchReviewers).toHaveBeenCalled();
  });
});
