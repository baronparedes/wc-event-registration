import { type ReactNode, createElement } from 'react';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fetchActiveReactivationForMember } from '@/lib/domain/recruitment';

import { useMemberActiveReactivationQuery } from '../useMemberActiveReactivationQuery';

vi.mock('@/lib/domain/recruitment', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/domain/recruitment')>();
  return {
    ...actual,
    fetchActiveReactivationForMember: vi.fn(),
  };
});

describe('useMemberActiveReactivationQuery', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('fetches active reactivation summary when userId is provided and enabled', async () => {
    vi.mocked(fetchActiveReactivationForMember).mockResolvedValue({
      id: 'app-1',
      application_type: 'reactivation_orientation',
      current_step: 3,
      status: 'active',
      created_at: '2026-12-20T00:00:00Z',
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client: queryClient }, children);

    const { result } = renderHook(() => useMemberActiveReactivationQuery('user-1', true), {
      wrapper,
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(fetchActiveReactivationForMember).toHaveBeenCalledWith('user-1');
    expect(result.current.data?.id).toBe('app-1');
  });

  it('does not fetch when disabled or userId is missing', () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client: queryClient }, children);

    renderHook(() => useMemberActiveReactivationQuery(undefined, true), { wrapper });
    renderHook(() => useMemberActiveReactivationQuery('user-1', false), { wrapper });

    expect(fetchActiveReactivationForMember).not.toHaveBeenCalled();
  });
});
