import type { ReactNode } from 'react';
import { createElement } from 'react';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { previewReverseSyncDisabledMembers } from '@/lib/domain/members';

import { useGoogleSheetReverseSyncPreviewQuery } from '../useGoogleSheetReverseSyncPreviewQuery';

vi.mock('@/lib/domain/members', () => ({
  previewReverseSyncDisabledMembers: vi.fn(),
}));

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client: queryClient }, children);
}

describe('useGoogleSheetReverseSyncPreviewQuery', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('fetches reverse sync preview when enabled', async () => {
    const mockPreview = {
      success: true,
      dry_run: true as const,
      sheet_title: 'Masterlist',
      rfid_column_letter: 'B',
      summary: {
        total_disabled_members: 1,
        total_sheet_rows: 10,
        to_update_count: 1,
        already_marked_count: 0,
        not_found_count: 0,
      },
      rows: [],
      timestamp: '2026-12-01T08:00:00.000Z',
    };
    vi.mocked(previewReverseSyncDisabledMembers).mockResolvedValue(mockPreview);

    const { result } = renderHook(() => useGoogleSheetReverseSyncPreviewQuery({ enabled: true }), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(mockPreview);
  });

  it('does not fetch when disabled', () => {
    renderHook(() => useGoogleSheetReverseSyncPreviewQuery({ enabled: false }), {
      wrapper: createWrapper(),
    });

    expect(previewReverseSyncDisabledMembers).not.toHaveBeenCalled();
  });
});
