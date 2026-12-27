import {
  type EdgeFunctionTextResponse,
  createEdgeFunctionTextCaller,
  supabase,
} from '@/lib/infrastructure';

import type {
  AdminAuditLogFacets,
  AdminAuditLogItem,
  AdminAuditLogsCursor,
  AdminAuditLogsFilters,
  AdminAuditLogsPageResult,
  AuditLogSource,
} from './types';

export interface ListAdminAuditLogsParams {
  cursor?: AdminAuditLogsCursor | null;
  limit?: number;
  filters?: AdminAuditLogsFilters;
}

export async function listAdminAuditLogs({
  cursor = null,
  limit = 50,
  filters = {},
}: ListAdminAuditLogsParams = {}): Promise<AdminAuditLogsPageResult> {
  const { data, error } = await supabase.rpc('list_admin_audit_logs', {
    p_cursor_created_at: cursor?.createdAt ?? null,
    p_cursor_id: cursor?.id ?? null,
    p_limit: limit,
    p_action: filters.action || null,
    p_resource_type: filters.resourceType || null,
    p_resource_id: filters.resourceId || null,
    p_actor_email: filters.actorEmail || null,
    p_source: filters.source || null,
    p_request_id: filters.requestId || null,
    p_date_from: filters.dateFrom || null,
    p_date_to: filters.dateTo || null,
    p_search: filters.search || null,
  });

  if (error) {
    throw new Error(error.message || 'Failed to load audit logs.');
  }

  const rows = (Array.isArray(data) ? data : []) as Array<{
    id: string;
    admin_id: string | null;
    actor_auth_user_id: string | null;
    actor_email: string | null;
    actor_role: string | null;
    actor_name: string | null;
    actor_avatar_object_key: string | null;
    action: string;
    resource_type: string;
    resource_id: string | null;
    request_id: string | null;
    source: string;
    metadata: Record<string, unknown> | null;
    created_at: string;
  }>;

  const items: AdminAuditLogItem[] = rows.map((row) => ({
    id: row.id,
    admin_id: row.admin_id,
    actor_auth_user_id: row.actor_auth_user_id,
    actor_email: row.actor_email,
    actor_role: row.actor_role,
    actor_name: row.actor_name,
    actor_avatar_object_key: row.actor_avatar_object_key,
    action: row.action,
    resource_type: row.resource_type,
    resource_id: row.resource_id,
    request_id: row.request_id,
    source: (['trigger', 'edge_function', 'cron', 'system'].includes(row.source)
      ? row.source
      : 'trigger') as AuditLogSource,
    metadata:
      row.metadata && typeof row.metadata === 'object' && !Array.isArray(row.metadata)
        ? row.metadata
        : {},
    created_at: row.created_at,
  }));

  const lastItem = items.length === limit ? items[items.length - 1] : undefined;
  const nextCursor: AdminAuditLogsCursor | null = lastItem
    ? { createdAt: lastItem.created_at, id: lastItem.id }
    : null;

  return {
    items,
    nextCursor,
  };
}

export async function getAdminAuditLogFacets(): Promise<AdminAuditLogFacets> {
  const { data, error } = await supabase.rpc('get_admin_audit_log_facets');

  if (error) {
    throw new Error(error.message || 'Failed to load audit log filters.');
  }

  const parsed = (data ?? {}) as Partial<AdminAuditLogFacets>;
  return {
    actions: Array.isArray(parsed.actions) ? parsed.actions : [],
    resource_types: Array.isArray(parsed.resource_types) ? parsed.resource_types : [],
    actors: Array.isArray(parsed.actors) ? parsed.actors : [],
  };
}

interface ExportAuditLogsCsvPayload {
  search?: string;
  action?: string;
  resource_type?: string;
  resource_id?: string;
  actor_email?: string;
  source?: AuditLogSource;
  request_id?: string;
  date_from?: string;
  date_to?: string;
}

export async function exportAuditLogsCsv(
  filters: AdminAuditLogsFilters = {},
): Promise<EdgeFunctionTextResponse> {
  const caller = createEdgeFunctionTextCaller<ExportAuditLogsCsvPayload>('export-audit-logs-csv');

  const payload: ExportAuditLogsCsvPayload = {};
  if (filters.search?.trim()) payload.search = filters.search.trim();
  if (filters.action?.trim()) payload.action = filters.action.trim();
  if (filters.resourceType?.trim()) payload.resource_type = filters.resourceType.trim();
  if (filters.resourceId?.trim()) payload.resource_id = filters.resourceId.trim();
  if (filters.actorEmail?.trim()) payload.actor_email = filters.actorEmail.trim();
  if (filters.source) payload.source = filters.source;
  if (filters.requestId?.trim()) payload.request_id = filters.requestId.trim();
  if (filters.dateFrom) payload.date_from = filters.dateFrom;
  if (filters.dateTo) payload.date_to = filters.dateTo;

  return caller(payload);
}
