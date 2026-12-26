import type { ReactNode } from 'react';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import * as hubCalendarApi from '@/lib/domain/hub-calendar/api';
import type { ScheduledRecruitmentEntry } from '@/lib/domain/hub-calendar/types';

import { useHubCalendarRecruitmentsQuery } from '../useHubCalendarRecruitmentsQuery';

vi.mock('@/lib/domain/hub-calendar/api', () => ({
  fetchHubCalendarScheduledRecruitments: vi.fn(),
}));

const sampleEntry: ScheduledRecruitmentEntry = {
  transactionId: 'tx-1',
  applicationId: 'app-1',
  stepNumber: 3,
  stepKey: 'orientation',
  attemptNumber: 1,
  status: 'scheduled',
  scheduledAt: '2026-12-27T10:00:00+08:00',
  isoDate: '2026-12-27',
  assignedReviewerName: 'Test Coach',
  fullName: 'Test Applicant',
  nickname: 'Test Nick',
  avatarObjectKey: null,
  desiredRole: 'Usher',
  confirmedRole: null,
  applicationStatus: 'active',
  createdAt: '2026-12-20T08:00:00+08:00',
};

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  };
}

describe('useHubCalendarRecruitmentsQuery', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('fetches scheduled recruitments for the given year and month when enabled', async () => {
    vi.mocked(hubCalendarApi.fetchHubCalendarScheduledRecruitments).mockResolvedValueOnce([
      sampleEntry,
    ]);

    const { result } = renderHook(() => useHubCalendarRecruitmentsQuery(2026, 11), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(hubCalendarApi.fetchHubCalendarScheduledRecruitments).toHaveBeenCalledWith(2026, 11);
    expect(result.current.data).toEqual([sampleEntry]);
  });

  it('does not fetch when enabled is false', () => {
    const { result } = renderHook(
      () => useHubCalendarRecruitmentsQuery(2026, 11, { enabled: false }),
      {
        wrapper: createWrapper(),
      },
    );

    expect(result.current.fetchStatus).toBe('idle');
    expect(hubCalendarApi.fetchHubCalendarScheduledRecruitments).not.toHaveBeenCalled();
  });
});
