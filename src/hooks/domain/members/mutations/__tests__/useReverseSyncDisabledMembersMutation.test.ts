import type { ReactNode } from 'react';
import { createElement } from 'react';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GOOGLE_SHEET_MEMBERS_PREVIEW_QUERY_KEY } from '@/hooks/domain/members/queries/useGoogleSheetMembersPreviewQuery';
import { GOOGLE_SHEET_REVERSE_SYNC_PREVIEW_QUERY_KEY } from '@/hooks/domain/members/queries/useGoogleSheetReverseSyncPreviewQuery';
import { executeReverseSyncDisabledMembers } from '@/lib/domain/members';

import { useReverseSyncDisabledMembersMutation } from '../useReverseSyncDisabledMembersMutation';

vi.mock('@/lib/domain/members', () => ({
  executeReverseSyncDisabledMembers: vi.fn(),
}));

describe('useReverseSyncDisabledMembersMutation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('executes reverse sync and invalidates Google Sheet preview queries', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    const mockResult = {
      success: true,
      dry_run: false as const,
      sheet_title: 'Masterlist',
      rfid_column_letter: 'B',
      updated_count: 2,
      already_marked_count: 0,
      not_found_count: 0,
      total_disabled_members: 2,
      updated_rows: [],
      timestamp: '2026-12-01T08:00:00.000Z',
    };
    vi.mocked(executeReverseSyncDisabledMembers).mockResolvedValue(mockResult);

    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client: queryClient }, children);

    const { result } = renderHook(() => useReverseSyncDisabledMembersMutation(), { wrapper });

    let response: unknown;
    await act(async () => {
      response = await result.current.mutateAsync();
    });

    expect(response).toEqual(mockResult);
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: GOOGLE_SHEET_REVERSE_SYNC_PREVIEW_QUERY_KEY(),
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: GOOGLE_SHEET_MEMBERS_PREVIEW_QUERY_KEY(),
    });
  });
});
