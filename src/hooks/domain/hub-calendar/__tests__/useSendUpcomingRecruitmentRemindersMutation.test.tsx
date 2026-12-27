import type { ReactNode } from 'react';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { useSendUpcomingRecruitmentRemindersMutation } from '../useSendUpcomingRecruitmentRemindersMutation';

const { mockSendUpcomingRecruitmentReminders } = vi.hoisted(() => ({
  mockSendUpcomingRecruitmentReminders: vi.fn(),
}));

vi.mock('@/lib/domain/hub-calendar', () => ({
  sendUpcomingRecruitmentReminders: mockSendUpcomingRecruitmentReminders,
}));

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

describe('useSendUpcomingRecruitmentRemindersMutation', () => {
  it('calls sendUpcomingRecruitmentReminders with payload or empty object fallback', async () => {
    mockSendUpcomingRecruitmentReminders.mockResolvedValue({ success: true, skipped: false });

    const { result } = renderHook(() => useSendUpcomingRecruitmentRemindersMutation(), {
      wrapper: createWrapper(),
    });

    await result.current.mutateAsync(undefined);
    expect(mockSendUpcomingRecruitmentReminders).toHaveBeenCalledWith({});

    await result.current.mutateAsync({ sunday_date: '2027-01-03', force: true });
    expect(mockSendUpcomingRecruitmentReminders).toHaveBeenCalledWith({
      sunday_date: '2027-01-03',
      force: true,
    });
  });
});
