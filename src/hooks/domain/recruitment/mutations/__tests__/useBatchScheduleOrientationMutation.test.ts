import { type ReactNode, createElement } from 'react';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { batchScheduleOrientation } from '@/lib/domain/recruitment';

import { useBatchScheduleOrientationMutation } from '../useBatchScheduleOrientationMutation';

vi.mock('@/lib/domain/recruitment', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/domain/recruitment')>();
  return {
    ...actual,
    batchScheduleOrientation: vi.fn(),
  };
});

describe('useBatchScheduleOrientationMutation', () => {
  it('calls batchScheduleOrientation and invalidates recruitment queries', async () => {
    vi.mocked(batchScheduleOrientation).mockResolvedValue({
      success: true,
      scheduled_count: 2,
      rescheduled_count: 0,
      scheduled_application_ids: ['app-1', 'app-2'],
      failed: [],
    });

    const queryClient = new QueryClient({
      defaultOptions: { mutations: { retry: false } },
    });
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client: queryClient }, children);

    const { result } = renderHook(() => useBatchScheduleOrientationMutation(), { wrapper });

    await result.current.mutateAsync({
      application_ids: ['app-1', 'app-2'],
      scheduled_at: '2026-12-27T11:00:00+08:00',
    });

    expect(batchScheduleOrientation).toHaveBeenCalledWith({
      application_ids: ['app-1', 'app-2'],
      scheduled_at: '2026-12-27T11:00:00+08:00',
    });
    await waitFor(() => expect(invalidateSpy).toHaveBeenCalledTimes(5));
  });
});
