import type { ReactNode } from 'react';
import { createElement } from 'react';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type ApproverCandidateItem, searchApproverCandidates } from '@/lib/domain/auth';

import { useApproverCandidatesQuery } from '../useApproverCandidatesQuery';

vi.mock('@/lib/domain/auth', () => ({
  searchApproverCandidates: vi.fn(),
}));

const mockCandidates: ApproverCandidateItem[] = [
  {
    auth_user_id: null,
    member_user_id: 'mem-1',
    email: 'coach@example.com',
    name: 'Coach Sam',
    role: 'Prayer Coach',
    avatar_object_key: null,
    source: 'member',
  },
];

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return function Wrapper({ children }: { children: ReactNode }) {
    return createElement(QueryClientProvider, { client: queryClient }, children);
  };
}

describe('useApproverCandidatesQuery', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('searches approver candidates with search term and limit', async () => {
    vi.mocked(searchApproverCandidates).mockResolvedValue(mockCandidates);

    const { result } = renderHook(() => useApproverCandidatesQuery('coach', true, 25), {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(result.current.data).toEqual(mockCandidates);
    expect(searchApproverCandidates).toHaveBeenCalledWith('coach', 25);
  });

  it('does not fetch when disabled', () => {
    const { result } = renderHook(() => useApproverCandidatesQuery('', false, 50), {
      wrapper: createWrapper(),
    });

    expect(result.current.fetchStatus).toBe('idle');
    expect(searchApproverCandidates).not.toHaveBeenCalled();
  });
});
