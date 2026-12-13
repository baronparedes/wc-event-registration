import type { ReactNode } from 'react';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import * as hubCalendarApi from '@/lib/domain/hub-calendar';

import { useSendUpcomingSundayForecastMutation } from '../useSendUpcomingSundayForecastMutation';

vi.mock('@/lib/domain/hub-calendar', () => ({
  sendUpcomingSundayForecast: vi.fn(),
}));

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: {
      mutations: { retry: false },
    },
  });

  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  };
}

const mockResponse: hubCalendarApi.SendUpcomingSundayForecastResponse = {
  success: true,
  forecast: {
    sundayDate: '2026-12-20',
    ordinalLabel: '3rd Sunday',
    overallTurnupRate: 85,
    totalScheduled: 20,
    totalExcused: 1,
    totalActivePool: 19,
    totalExpected: 16,
  },
  brief: {
    summary: 'Healthy volunteer coverage.',
    keyHighlights: ['12NN watch for Usher coverage'],
    usedAi: true,
  },
  recipientRoles: ['OIC'],
  broadcastId: 'bcast-1',
  pushDeliveries: 2,
  emailDeliveries: 1,
};

describe('useSendUpcomingSundayForecastMutation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('invokes sendUpcomingSundayForecast with explicit payload and returns response', async () => {
    vi.mocked(hubCalendarApi.sendUpcomingSundayForecast).mockResolvedValueOnce(mockResponse);

    const { result } = renderHook(() => useSendUpcomingSundayForecastMutation(), {
      wrapper: createWrapper(),
    });

    act(() => {
      result.current.mutate({ sunday_date: '2026-12-20', notify: true });
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(hubCalendarApi.sendUpcomingSundayForecast).toHaveBeenCalledWith({
      sunday_date: '2026-12-20',
      notify: true,
    });
    expect(result.current.data).toEqual(mockResponse);
  });

  it('defaults undefined payload to an empty object', async () => {
    vi.mocked(hubCalendarApi.sendUpcomingSundayForecast).mockResolvedValueOnce(mockResponse);

    const { result } = renderHook(() => useSendUpcomingSundayForecastMutation(), {
      wrapper: createWrapper(),
    });

    act(() => {
      result.current.mutate(undefined);
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(hubCalendarApi.sendUpcomingSundayForecast).toHaveBeenCalledWith({});
  });

  it('propagates errors from sendUpcomingSundayForecast', async () => {
    vi.mocked(hubCalendarApi.sendUpcomingSundayForecast).mockRejectedValueOnce(
      new Error('Failed to send upcoming Sunday forecast notification'),
    );

    const { result } = renderHook(() => useSendUpcomingSundayForecastMutation(), {
      wrapper: createWrapper(),
    });

    act(() => {
      result.current.mutate({});
    });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error?.message).toBe(
      'Failed to send upcoming Sunday forecast notification',
    );
  });
});
