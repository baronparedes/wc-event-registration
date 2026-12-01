import type { ReactNode } from 'react';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fetchBroadcastDashboardStats } from '@/lib/domain/notifications';

import { useBroadcastDashboardStatsQuery } from '../useBroadcastDashboardStatsQuery';

vi.mock('@/lib/domain/notifications', async () => {
  const actual = await vi.importActual<typeof import('@/lib/domain/notifications')>(
    '@/lib/domain/notifications',
  );
  return {
    ...actual,
    fetchBroadcastDashboardStats: vi.fn(),
  };
});

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  };
}

describe('useBroadcastDashboardStatsQuery', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns broadcast dashboard stats from the domain API', async () => {
    const stats = {
      total_users: 10,
      subscribed_users: 3,
      campaigns: [],
    };
    vi.mocked(fetchBroadcastDashboardStats).mockResolvedValueOnce(stats);

    const { result } = renderHook(() => useBroadcastDashboardStatsQuery(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toEqual(stats);
    expect(fetchBroadcastDashboardStats).toHaveBeenCalledTimes(1);
  });

  it('exposes API errors through the query result', async () => {
    const rpcError = new Error('Dashboard stats unavailable');
    vi.mocked(fetchBroadcastDashboardStats).mockRejectedValueOnce(rpcError);

    const { result } = renderHook(() => useBroadcastDashboardStatsQuery(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isError).toBe(true));

    expect(result.current.error).toBe(rpcError);
  });
});
