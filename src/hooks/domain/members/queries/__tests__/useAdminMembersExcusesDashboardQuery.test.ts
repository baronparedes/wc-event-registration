import { waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderHookWithClient } from '@/__tests__/unit-test-utils';
import { useAdminMembersExcusesDashboardQuery } from '@/hooks/domain/members/queries/useAdminMembersExcusesDashboardQuery';
import * as membersApi from '@/lib/domain/members/api';

vi.mock('@/lib/domain/members/api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/domain/members/api')>(
    '@/lib/domain/members/api',
  );
  return {
    ...actual,
    fetchAdminMemberExcusesKpis: vi.fn(),
  };
});

describe('useAdminMembersExcusesDashboardQuery', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('fetches excuse KPI summary counts from the RPC', async () => {
    vi.mocked(membersApi.fetchAdminMemberExcusesKpis).mockResolvedValue({
      today_date: '2026-12-08',
      next_sunday_date: '2026-12-13',
      returning_soon_end_date: '2026-12-22',
      currently_on_long_leave_count: 2,
      upcoming_sunday_excuses_count: 4,
      pending_long_leaves_count: 1,
      returning_soon_count: 1,
      total_excuses_count: 12,
    });

    const { result } = renderHookWithClient(() => useAdminMembersExcusesDashboardQuery());

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toEqual({
      todayDate: '2026-12-08',
      nextSundayDate: '2026-12-13',
      returningSoonEndDate: '2026-12-22',
      totalExcusesCount: 12,
      kpis: {
        currentlyOnLongLeaveCount: 2,
        upcomingSundayExcusesCount: 4,
        pendingLongLeavesCount: 1,
        returningSoonCount: 1,
      },
    });
  });
});
