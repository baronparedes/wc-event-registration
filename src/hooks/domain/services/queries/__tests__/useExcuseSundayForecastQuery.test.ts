import { type ReactNode, createElement } from 'react';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  type ExcuseSundayForecastResponse,
  fetchExcuseSundayForecast,
} from '@/lib/domain/services';

import { useExcuseSundayForecastQuery } from '../useExcuseSundayForecastQuery';

vi.mock('@/lib/domain/services', () => ({
  fetchExcuseSundayForecast: vi.fn(),
}));

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  return function Wrapper({ children }: { children: ReactNode }) {
    return createElement(QueryClientProvider, { client: queryClient }, children);
  };
}

describe('useExcuseSundayForecastQuery', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('fetches forecast when a valid Sunday and memberToken are provided', async () => {
    const mockResponse: ExcuseSundayForecastResponse = {
      success: true,
      memberCommitments: {
        first_sunday: ['9AM'],
        second_sunday: [],
        third_sunday: [],
        fourth_sunday: [],
        fifth_sunday: [],
      },
      hasAnyCommitments: true,
      requestDate: '2026-12-06',
      ordinalLabel: '1st Sunday',
      roleLabel: 'Prayer Coach',
      isRoleFiltered: true,
      slots: [],
    };
    vi.mocked(fetchExcuseSundayForecast).mockResolvedValue(mockResponse);

    const { result } = renderHook(
      () =>
        useExcuseSundayForecastQuery({
          requestDate: '2026-12-06',
          memberToken: 'mlt2.valid.token',
          enabled: true,
        }),
      { wrapper: createWrapper() },
    );

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(fetchExcuseSundayForecast).toHaveBeenCalledWith({
      request_date: '2026-12-06',
      member_token: 'mlt2.valid.token',
    });
    expect(result.current.data).toEqual(mockResponse);
  });

  it('fetches commitments-only payload when requestDate is omitted and user is authenticated', async () => {
    const mockResponse: ExcuseSundayForecastResponse = {
      success: true,
      memberCommitments: {
        first_sunday: ['9AM'],
        second_sunday: [],
        third_sunday: [],
        fourth_sunday: [],
        fifth_sunday: [],
      },
      hasAnyCommitments: true,
    };
    vi.mocked(fetchExcuseSundayForecast).mockResolvedValue(mockResponse);

    const { result } = renderHook(
      () =>
        useExcuseSundayForecastQuery({
          isAuthenticated: true,
          enabled: true,
        }),
      { wrapper: createWrapper() },
    );

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(fetchExcuseSundayForecast).toHaveBeenCalledWith({});
  });

  it('does not fetch for a non-Sunday date or missing auth/token', () => {
    const { result: nonSunday } = renderHook(
      () =>
        useExcuseSundayForecastQuery({
          requestDate: '2026-12-07', // Monday
          memberToken: 'mlt2.valid.token',
          enabled: true,
        }),
      { wrapper: createWrapper() },
    );

    const { result: missingAuth } = renderHook(
      () =>
        useExcuseSundayForecastQuery({
          requestDate: '2026-12-06',
          enabled: true,
        }),
      { wrapper: createWrapper() },
    );

    expect(nonSunday.current.fetchStatus).toBe('idle');
    expect(missingAuth.current.fetchStatus).toBe('idle');
    expect(fetchExcuseSundayForecast).not.toHaveBeenCalled();
  });

  it('refetches with a separate cache entry when memberToken changes', async () => {
    const memberAResponse: ExcuseSundayForecastResponse = {
      success: true,
      memberCommitments: {
        first_sunday: ['9AM'],
        second_sunday: [],
        third_sunday: [],
        fourth_sunday: [],
        fifth_sunday: [],
      },
      hasAnyCommitments: true,
    };
    const memberBResponse: ExcuseSundayForecastResponse = {
      success: true,
      memberCommitments: {
        first_sunday: [],
        second_sunday: ['3PM'],
        third_sunday: [],
        fourth_sunday: [],
        fifth_sunday: [],
      },
      hasAnyCommitments: true,
    };

    vi.mocked(fetchExcuseSundayForecast)
      .mockResolvedValueOnce(memberAResponse)
      .mockResolvedValueOnce(memberBResponse);

    const wrapper = createWrapper();
    const { result, rerender } = renderHook(
      ({ memberToken }: { memberToken: string }) =>
        useExcuseSundayForecastQuery({ memberToken, enabled: true }),
      {
        wrapper,
        initialProps: { memberToken: 'mlt2.memberA.token' },
      },
    );

    await waitFor(() => {
      expect(result.current.data).toEqual(memberAResponse);
    });

    rerender({ memberToken: 'mlt2.memberB.token' });

    await waitFor(() => {
      expect(result.current.data).toEqual(memberBResponse);
    });

    expect(fetchExcuseSundayForecast).toHaveBeenCalledTimes(2);
    expect(fetchExcuseSundayForecast).toHaveBeenNthCalledWith(1, {
      member_token: 'mlt2.memberA.token',
    });
    expect(fetchExcuseSundayForecast).toHaveBeenNthCalledWith(2, {
      member_token: 'mlt2.memberB.token',
    });
  });

  it('refetches with a separate cache entry when signed-in authUserId changes', async () => {
    const userAResponse: ExcuseSundayForecastResponse = {
      success: true,
      memberCommitments: {
        first_sunday: ['9AM'],
        second_sunday: [],
        third_sunday: [],
        fourth_sunday: [],
        fifth_sunday: [],
      },
      hasAnyCommitments: true,
    };
    const userBResponse: ExcuseSundayForecastResponse = {
      success: true,
      memberCommitments: {
        first_sunday: [],
        second_sunday: [],
        third_sunday: ['12NN'],
        fourth_sunday: [],
        fifth_sunday: [],
      },
      hasAnyCommitments: true,
    };

    vi.mocked(fetchExcuseSundayForecast)
      .mockResolvedValueOnce(userAResponse)
      .mockResolvedValueOnce(userBResponse);

    const wrapper = createWrapper();
    const { result, rerender } = renderHook(
      ({ authUserId }: { authUserId: string }) =>
        useExcuseSundayForecastQuery({ isAuthenticated: true, authUserId, enabled: true }),
      {
        wrapper,
        initialProps: { authUserId: 'user-a' },
      },
    );

    await waitFor(() => {
      expect(result.current.data).toEqual(userAResponse);
    });

    rerender({ authUserId: 'user-b' });

    await waitFor(() => {
      expect(result.current.data).toEqual(userBResponse);
    });

    expect(fetchExcuseSundayForecast).toHaveBeenCalledTimes(2);
    expect(fetchExcuseSundayForecast).toHaveBeenCalledWith({});
  });
});
