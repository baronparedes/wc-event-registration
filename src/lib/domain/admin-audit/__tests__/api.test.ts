import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createEdgeFunctionTextCaller, supabase } from '@/lib/infrastructure';

import { exportAuditLogsCsv, getAdminAuditLogFacets, listAdminAuditLogs } from '../index';

vi.mock('@/lib/infrastructure', () => ({
  supabase: {
    rpc: vi.fn(),
  },
  createEdgeFunctionTextCaller: vi.fn(),
}));

describe('admin-audit domain API', () => {
  const rpcMock = vi.mocked(supabase.rpc);
  const textCallerFactoryMock = vi.mocked(createEdgeFunctionTextCaller);

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('lists audit logs with keyset cursor, normalized source/metadata, and nextCursor when full page', async () => {
    rpcMock.mockResolvedValueOnce({
      data: [
        {
          id: 'log-1',
          admin_id: 'adm-1',
          actor_auth_user_id: 'auth-1',
          actor_email: 'super@example.com',
          actor_role: 'super_admin',
          actor_name: 'Test Super',
          actor_avatar_object_key: 'avatars/1.jpg',
          action: 'publish_event',
          resource_type: 'event',
          resource_id: 'evt-1',
          request_id: 'req-1',
          source: 'edge_function',
          metadata: { title: 'Sunday Event' },
          created_at: '2026-12-27T02:00:00.000Z',
        },
        {
          id: 'log-2',
          admin_id: null,
          actor_auth_user_id: null,
          actor_email: null,
          actor_role: null,
          actor_name: null,
          actor_avatar_object_key: null,
          action: 'sync_members_sheet',
          resource_type: 'member',
          resource_id: null,
          request_id: null,
          source: 'unknown_source',
          metadata: null,
          created_at: '2026-12-27T01:00:00.000Z',
        },
      ],
      error: null,
    } as never);

    const result = await listAdminAuditLogs({
      cursor: { createdAt: '2026-12-27T03:00:00.000Z', id: 'log-0' },
      limit: 2,
      filters: {
        search: 'Sunday',
        action: 'publish_event',
        resourceType: 'event',
        resourceId: 'evt-1',
        actorEmail: 'super@example.com',
        source: 'edge_function',
        requestId: 'req-1',
        dateFrom: '2026-12-01T00:00:00.000Z',
        dateTo: '2026-12-28T00:00:00.000Z',
      },
    });

    expect(rpcMock).toHaveBeenCalledWith('list_admin_audit_logs', {
      p_cursor_created_at: '2026-12-27T03:00:00.000Z',
      p_cursor_id: 'log-0',
      p_limit: 2,
      p_action: 'publish_event',
      p_resource_type: 'event',
      p_resource_id: 'evt-1',
      p_actor_email: 'super@example.com',
      p_source: 'edge_function',
      p_request_id: 'req-1',
      p_date_from: '2026-12-01T00:00:00.000Z',
      p_date_to: '2026-12-28T00:00:00.000Z',
      p_search: 'Sunday',
    });

    expect(result.items).toHaveLength(2);
    expect(result.items[0].source).toBe('edge_function');
    expect(result.items[1].source).toBe('trigger');
    expect(result.items[1].metadata).toEqual({});
    expect(result.nextCursor).toEqual({
      createdAt: '2026-12-27T01:00:00.000Z',
      id: 'log-2',
    });
  });

  it('returns null nextCursor on partial page and throws on RPC error', async () => {
    rpcMock.mockResolvedValueOnce({
      data: null,
      error: null,
    } as never);

    const emptyPage = await listAdminAuditLogs();
    expect(emptyPage).toEqual({ items: [], nextCursor: null });

    rpcMock.mockResolvedValueOnce({
      data: null,
      error: { message: 'Permission denied' },
    } as never);

    await expect(listAdminAuditLogs()).rejects.toThrow('Permission denied');

    rpcMock.mockResolvedValueOnce({
      data: null,
      error: { message: '' },
    } as never);

    await expect(listAdminAuditLogs()).rejects.toThrow('Failed to load audit logs.');
  });

  it('fetches facets and falls back to empty arrays when fields are missing', async () => {
    rpcMock.mockResolvedValueOnce({
      data: {
        actions: ['create_event'],
        resource_types: ['event'],
        actors: [
          {
            email: 'super@example.com',
            name: 'Test Super',
            role: 'super_admin',
            avatar_object_key: null,
          },
        ],
      },
      error: null,
    } as never);

    const facets = await getAdminAuditLogFacets();
    expect(facets.actions).toEqual(['create_event']);
    expect(facets.resource_types).toEqual(['event']);
    expect(facets.actors).toHaveLength(1);

    rpcMock.mockResolvedValueOnce({
      data: null,
      error: null,
    } as never);

    const emptyFacets = await getAdminAuditLogFacets();
    expect(emptyFacets).toEqual({ actions: [], resource_types: [], actors: [] });

    rpcMock.mockResolvedValueOnce({
      data: null,
      error: { message: '' },
    } as never);

    await expect(getAdminAuditLogFacets()).rejects.toThrow('Failed to load audit log filters.');
  });

  it('invokes export-audit-logs-csv with trimmed filter payload', async () => {
    const callerSpy = vi.fn().mockResolvedValue({
      text: 'col1,col2\na,b',
      filename: 'audit-logs-20261227.csv',
    });
    textCallerFactoryMock.mockReturnValue(callerSpy);

    const res = await exportAuditLogsCsv({
      search: '  event  ',
      action: ' publish_event ',
      resourceType: ' event ',
      resourceId: ' evt-1 ',
      actorEmail: 'super@example.com',
      source: 'trigger',
      requestId: ' req-1 ',
      dateFrom: '2026-12-01T00:00:00.000Z',
      dateTo: '2026-12-27T00:00:00.000Z',
    });

    expect(textCallerFactoryMock).toHaveBeenCalledWith('export-audit-logs-csv');
    expect(callerSpy).toHaveBeenCalledWith({
      search: 'event',
      action: 'publish_event',
      resource_type: 'event',
      resource_id: 'evt-1',
      actor_email: 'super@example.com',
      source: 'trigger',
      request_id: 'req-1',
      date_from: '2026-12-01T00:00:00.000Z',
      date_to: '2026-12-27T00:00:00.000Z',
    });
    expect(res.filename).toBe('audit-logs-20261227.csv');

    await exportAuditLogsCsv();
    expect(callerSpy).toHaveBeenLastCalledWith({});
  });
});
