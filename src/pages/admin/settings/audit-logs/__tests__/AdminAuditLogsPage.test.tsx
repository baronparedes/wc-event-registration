import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  useAdminAuditFacetsQuery,
  useAdminAuditLogsInfiniteQuery,
  useExportAuditLogsCsvMutation,
} from '@/hooks/domain/admin-audit';
import { useDebounceSearch, useInfiniteScrollTrigger, useIsMobileViewport } from '@/hooks/utils';
import type { AdminAuditLogItem } from '@/lib/domain/admin-audit';

import { AdminAuditLogsPage } from '../index';

vi.mock('@/components/layout', async () => {
  const actual = await vi.importActual<typeof import('@/components/layout')>('@/components/layout');
  return {
    ...actual,
    AdminBaseNavigation: () => <div data-testid="admin-base-nav" />,
  };
});

vi.mock('@/hooks/domain/admin-audit', () => ({
  useAdminAuditLogsInfiniteQuery: vi.fn(),
  useAdminAuditFacetsQuery: vi.fn(),
  useExportAuditLogsCsvMutation: vi.fn(),
}));

vi.mock('@/hooks/utils', async () => {
  const actual = await vi.importActual<typeof import('@/hooks/utils')>('@/hooks/utils');
  return {
    ...actual,
    useDebounceSearch: vi.fn(),
    useInfiniteScrollTrigger: vi.fn(),
    useIsMobileViewport: vi.fn(),
  };
});

const SAMPLE_LOG: AdminAuditLogItem = {
  id: '11111111-1111-4111-8111-111111111111',
  admin_id: '22222222-2222-4222-8222-222222222222',
  actor_auth_user_id: '33333333-3333-4333-8333-333333333333',
  actor_email: 'superadmin@example.com',
  actor_role: 'super_admin',
  actor_name: 'Test Super Admin',
  actor_avatar_object_key: null,
  action: 'update_event',
  resource_type: 'event',
  resource_id: '44444444-4444-4444-8444-444444444444',
  request_id: 'req-correlation-999',
  source: 'trigger',
  metadata: {
    title: 'Volunteer Orientation',
    row_count: 10,
    is_public: true,
    empty_text: '',
    nested_context: { mode: 'strict' },
    changed_fields: {
      status: { old: null, new: 'published' },
    },
  },
  created_at: '2026-12-27T01:30:00.000Z',
};

const CRON_LOG: AdminAuditLogItem = {
  id: '55555555-5555-4555-8555-555555555555',
  admin_id: null,
  actor_auth_user_id: null,
  actor_email: null,
  actor_role: null,
  actor_name: null,
  actor_avatar_object_key: null,
  action: 'export_excused_members_email',
  resource_type: 'export',
  resource_id: '2026-12-27-long-resource-identifier',
  request_id: null,
  source: 'cron',
  metadata: {},
  created_at: '2026-12-27T00:00:00.000Z',
};

describe('AdminAuditLogsPage', () => {
  let queryClient: QueryClient;
  const mutateAsyncMock = vi.fn();
  const clearSearchMock = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });

    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: vi.fn().mockResolvedValue(undefined),
      },
      configurable: true,
    });
    URL.createObjectURL = vi.fn(() => 'blob:mock-csv');
    URL.revokeObjectURL = vi.fn();

    vi.mocked(useIsMobileViewport).mockReturnValue(false);
    vi.mocked(useDebounceSearch).mockReturnValue({
      searchTerm: '',
      setSearchTerm: vi.fn(),
      normalizedSearchTerm: '',
      clearSearch: clearSearchMock,
    } as never);
    vi.mocked(useInfiniteScrollTrigger).mockReturnValue({
      sentinelRef: { current: null },
    });
    vi.mocked(useAdminAuditFacetsQuery).mockReturnValue({
      data: {
        actions: ['update_event'],
        resource_types: ['event'],
        actors: [
          {
            email: 'superadmin@example.com',
            name: 'Test Super Admin',
            role: 'super_admin',
            avatar_object_key: null,
          },
          {
            email: 'ops@example.com',
            name: null,
            role: 'admin',
            avatar_object_key: null,
          },
        ],
      },
      isLoading: false,
    } as never);
    vi.mocked(useAdminAuditLogsInfiniteQuery).mockReturnValue({
      data: {
        pages: [{ items: [SAMPLE_LOG, CRON_LOG], nextCursor: null }],
        pageParams: [null],
      },
      isLoading: false,
      isError: false,
      error: null,
      hasNextPage: false,
      isFetchingNextPage: false,
      fetchNextPage: vi.fn(),
    } as never);
    vi.mocked(useExportAuditLogsCsvMutation).mockReturnValue({
      mutateAsync: mutateAsyncMock,
      isPending: false,
    } as never);
  });

  const renderPage = () =>
    render(
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <AdminAuditLogsPage />
        </BrowserRouter>
      </QueryClientProvider>,
    );

  it('renders desktop table, inspects structured diffs & raw JSON, copies values, and filters by request_id', async () => {
    renderPage();

    expect(screen.getByRole('heading', { level: 1, name: 'Audit Logs' })).toBeInTheDocument();
    expect(screen.getByText('Test Super Admin')).toBeInTheDocument();
    expect(screen.getByText('Automated Cron')).toBeInTheDocument();

    const inspectButtons = screen.getAllByRole('button', { name: /inspect/i });
    fireEvent.click(inspectButtons[0]);

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('req-correlation-999')).toBeInTheDocument();
    expect(screen.getByText('published')).toBeInTheDocument();

    // Copy request ID
    fireEvent.click(screen.getByRole('button', { name: /copy id/i }));
    await waitFor(() =>
      expect(navigator.clipboard.writeText).toHaveBeenCalledWith('req-correlation-999'),
    );

    // Switch to Raw JSON tab and copy JSON
    fireEvent.click(screen.getByRole('tab', { name: /raw metadata json/i }));
    fireEvent.click(screen.getByRole('button', { name: /copy json/i }));
    await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalledTimes(2));

    // Filter by request ID and then clear correlation filter
    fireEvent.click(screen.getByRole('button', { name: /filter by request id/i }));
    expect(screen.getByText('Correlated Request ID:')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /clear correlation filter/i }));
    expect(screen.queryByText('Correlated Request ID:')).not.toBeInTheDocument();

    // Inspect empty-metadata cron log and close
    fireEvent.click(screen.getAllByRole('button', { name: /inspect/i })[1]);
    expect(
      screen.getByText('No additional field changes or metadata recorded for this entry.'),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^close$/i }));
  });

  it('exports filtered CSV and handles timeframe preset & reset filters', async () => {
    mutateAsyncMock.mockResolvedValueOnce({
      text: 'Timestamp (PHT),Log ID\n2026-12-27,1',
      filename: 'audit-logs-20261227.csv',
    });

    renderPage();

    // Change timeframe preset to trigger active filter state and reset
    fireEvent.click(screen.getByRole('button', { name: 'Last 24h' }));
    expect(screen.getByRole('button', { name: /reset/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /reset/i }));
    expect(clearSearchMock).toHaveBeenCalled();

    // Export CSV success
    fireEvent.click(screen.getByRole('button', { name: /export filtered csv/i }));
    await waitFor(() => expect(mutateAsyncMock).toHaveBeenCalledTimes(1));
    expect(URL.createObjectURL).toHaveBeenCalled();

    // Export CSV error path
    mutateAsyncMock.mockRejectedValueOnce(new Error('Export rate limited'));
    fireEvent.click(screen.getByRole('button', { name: /export filtered csv/i }));
    await waitFor(() => expect(mutateAsyncMock).toHaveBeenCalledTimes(2));
  });

  it('renders mobile cards, empty state, and error banner cleanly', () => {
    vi.mocked(useIsMobileViewport).mockReturnValue(true);
    const { unmount } = renderPage();

    expect(screen.getByText('Test Super Admin')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /inspect details/i })).toHaveLength(2);
    unmount();

    // Empty state
    vi.mocked(useAdminAuditLogsInfiniteQuery).mockReturnValue({
      data: { pages: [{ items: [], nextCursor: null }], pageParams: [null] },
      isLoading: false,
      isError: false,
      error: null,
      hasNextPage: false,
      isFetchingNextPage: false,
      fetchNextPage: vi.fn(),
    } as never);
    const emptyRender = renderPage();
    expect(screen.getByText('No audit logs recorded yet')).toBeInTheDocument();
    emptyRender.unmount();

    // Error state
    vi.mocked(useAdminAuditLogsInfiniteQuery).mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      error: new Error('RPC connection failed'),
      hasNextPage: false,
      isFetchingNextPage: false,
      fetchNextPage: vi.fn(),
    } as never);
    renderPage();
    expect(screen.getByText('Unable to load audit logs')).toBeInTheDocument();
    expect(screen.getByText('RPC connection failed')).toBeInTheDocument();
  });

  it('supports dropdown filter selection, load-more pagination, and clipboard failure fallback', async () => {
    const fetchNextPageSpy = vi.fn();
    vi.mocked(useAdminAuditLogsInfiniteQuery).mockReturnValue({
      data: {
        pages: [
          {
            items: [SAMPLE_LOG],
            nextCursor: { createdAt: SAMPLE_LOG.created_at, id: SAMPLE_LOG.id },
          },
        ],
        pageParams: [null],
      },
      isLoading: false,
      isError: false,
      error: null,
      hasNextPage: true,
      isFetchingNextPage: false,
      fetchNextPage: fetchNextPageSpy,
    } as never);

    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: vi.fn().mockRejectedValue(new Error('Clipboard denied')),
      },
      configurable: true,
    });

    renderPage();

    // Select Source dropdown option
    fireEvent.click(screen.getByRole('button', { name: 'Source' }));
    fireEvent.click(screen.getByRole('option', { name: 'Edge Function' }));

    // Trigger Load More button in footer
    fireEvent.click(screen.getByRole('button', { name: /load more/i }));
    expect(fetchNextPageSpy).toHaveBeenCalledTimes(1);

    // Open inspect dialog and test clipboard failure path
    fireEvent.click(screen.getByRole('button', { name: /inspect/i }));
    fireEvent.click(screen.getByRole('button', { name: /copy id/i }));
    await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalledTimes(1));
  });
});
