import type { ReactNode } from 'react';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  exportAuditLogsCsv,
  getAdminAuditLogFacets,
  listAdminAuditLogs,
} from '@/lib/domain/admin-audit';

import {
  ADMIN_AUDIT_LOGS_QUERY_KEY,
  useAdminAuditFacetsQuery,
  useAdminAuditLogsInfiniteQuery,
  useExportAuditLogsCsvMutation,
} from '../index';

vi.mock('@/lib/domain/admin-audit', () => ({
  listAdminAuditLogs: vi.fn(),
  getAdminAuditLogFacets: vi.fn(),
  exportAuditLogsCsv: vi.fn(),
}));

describe('admin-audit domain hooks', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    vi.clearAllMocks();
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });
  });

  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );

  it('fetches paginated audit logs via useAdminAuditLogsInfiniteQuery', async () => {
    vi.mocked(listAdminAuditLogs).mockResolvedValueOnce({
      items: [],
      nextCursor: { createdAt: '2026-12-27T01:00:00.000Z', id: 'log-1' },
    });

    const { result } = renderHook(
      () => useAdminAuditLogsInfiniteQuery({ action: 'create_event' }, 25),
      { wrapper },
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(listAdminAuditLogs).toHaveBeenCalledWith({
      cursor: null,
      limit: 25,
      filters: { action: 'create_event' },
    });
    expect(result.current.hasNextPage).toBe(true);
  });

  it('fetches audit facets via useAdminAuditFacetsQuery', async () => {
    vi.mocked(getAdminAuditLogFacets).mockResolvedValueOnce({
      actions: ['create_event'],
      resource_types: ['event'],
      actors: [],
    });

    const { result } = renderHook(() => useAdminAuditFacetsQuery(), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.actions).toEqual(['create_event']);
  });

  it('exports CSV and invalidates audit log queries via useExportAuditLogsCsvMutation', async () => {
    vi.mocked(exportAuditLogsCsv).mockResolvedValueOnce({
      text: 'header\nrow',
      filename: 'audit-logs-20261227.csv',
    });
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    const { result } = renderHook(() => useExportAuditLogsCsvMutation(), { wrapper });

    const response = await result.current.mutateAsync({ source: 'trigger' });
    expect(response.filename).toBe('audit-logs-20261227.csv');
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: [ADMIN_AUDIT_LOGS_QUERY_KEY] });
  });
});
