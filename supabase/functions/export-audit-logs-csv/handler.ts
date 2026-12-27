import { RATE_LIMIT_PRESETS } from '@/shared/constants.ts';
import {
  buildUtcTimestampForFilename,
  escapeCsvField,
  formatTimestampInTimeZone,
} from '@/shared/csv.ts';
import { useEdgeHook } from '@/shared/edge.ts';
import { errorResponse } from '@/shared/http.ts';
import { logAdminAction } from '@/shared/security.ts';
import { z } from '@/shared/validation.ts';

const PH_TIME_ZONE = 'Asia/Manila';
const PAGE_SIZE = 500;
const MAX_EXPORT_ROWS = 5000;

export const exportAuditLogsRequestSchema = z.object({
  search: z.string().trim().max(200).optional(),
  action: z.string().trim().max(120).optional(),
  resource_type: z.string().trim().max(120).optional(),
  resource_id: z.string().trim().max(200).optional(),
  actor_email: z.string().trim().max(255).optional(),
  source: z.enum(['trigger', 'edge_function', 'cron', 'system']).optional(),
  request_id: z.string().trim().max(120).optional(),
  date_from: z.string().datetime({ offset: true }).optional(),
  date_to: z.string().datetime({ offset: true }).optional(),
});

export type ExportAuditLogsRequest = z.infer<typeof exportAuditLogsRequestSchema>;

type AuditLogRpcRow = {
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
  metadata: unknown;
  created_at: string;
};

function serializeMetadata(metadata: unknown): string {
  if (metadata === null || metadata === undefined) return '{}';
  if (typeof metadata === 'string') return metadata;
  try {
    return JSON.stringify(metadata);
  } catch {
    return '{}';
  }
}

export async function handleExportAuditLogsCsv(req: Request): Promise<Response> {
  const guard = await useEdgeHook({
    req,
    functionName: 'export-audit-logs-csv',
    method: 'POST',
    requireAdmin: true,
    requiredPermission: 'canViewAuditLogs',
    rateLimit: {
      scope: 'export-audit-logs-csv',
      windowMs: RATE_LIMIT_PRESETS.attendanceCsvExport.windowMs,
      maxHits: RATE_LIMIT_PRESETS.attendanceCsvExport.maxHits,
    },
    schema: exportAuditLogsRequestSchema,
  });

  const corsHeaders = guard.corsHeaders;

  if (!guard.valid) {
    return guard.response;
  }

  try {
    const filters: ExportAuditLogsRequest = guard.data;
    const adminClient = guard.client;

    const collectedRows: AuditLogRpcRow[] = [];
    let cursorCreatedAt: string | null = null;
    let cursorId: string | null = null;

    while (collectedRows.length < MAX_EXPORT_ROWS) {
      const remaining = MAX_EXPORT_ROWS - collectedRows.length;
      const batchLimit = Math.min(PAGE_SIZE, remaining);

      const { data, error } = await adminClient.rpc('list_admin_audit_logs', {
        p_cursor_created_at: cursorCreatedAt,
        p_cursor_id: cursorId,
        p_limit: batchLimit,
        p_action: filters.action ?? null,
        p_resource_type: filters.resource_type ?? null,
        p_resource_id: filters.resource_id ?? null,
        p_actor_email: filters.actor_email ?? null,
        p_source: filters.source ?? null,
        p_request_id: filters.request_id ?? null,
        p_date_from: filters.date_from ?? null,
        p_date_to: filters.date_to ?? null,
        p_search: filters.search ?? null,
      });

      if (error) {
        console.error('[export-audit-logs-csv] RPC error', error);
        return errorResponse(corsHeaders, 500, 'Failed to export audit logs');
      }

      const batch = (Array.isArray(data) ? data : []) as AuditLogRpcRow[];
      if (batch.length === 0) {
        break;
      }

      collectedRows.push(...batch);
      if (batch.length < batchLimit) {
        break;
      }

      const lastRow = batch[batch.length - 1];
      cursorCreatedAt = lastRow.created_at;
      cursorId = lastRow.id;
    }

    const header = [
      'Timestamp (PHT)',
      'Log ID',
      'Actor Email',
      'Actor Name',
      'Actor Role',
      'Action',
      'Resource Type',
      'Resource ID',
      'Source',
      'Request ID',
      'Metadata JSON',
    ];

    const csvRows = collectedRows.map((row) => [
      formatTimestampInTimeZone(row.created_at, PH_TIME_ZONE, 'PHT'),
      row.id,
      row.actor_email ?? '',
      row.actor_name ?? '',
      row.actor_role ?? '',
      row.action,
      row.resource_type,
      row.resource_id ?? '',
      row.source,
      row.request_id ?? '',
      serializeMetadata(row.metadata),
    ]);

    const csvContent = [header, ...csvRows]
      .map((row) => row.map((cell) => escapeCsvField(cell)).join(','))
      .join('\n');

    const timestamp = buildUtcTimestampForFilename(new Date());
    const filename = `audit-logs-${timestamp}.csv`;

    await logAdminAction({
      adminClient,
      adminUserId: guard.userId,
      requestId: guard.requestId,
      action: 'export_audit_logs_csv',
      resourceType: 'audit_logs',
      metadata: {
        row_count: collectedRows.length,
        format: 'csv',
        filename,
        filters: {
          search: filters.search ?? null,
          action: filters.action ?? null,
          resource_type: filters.resource_type ?? null,
          resource_id: filters.resource_id ?? null,
          actor_email: filters.actor_email ?? null,
          source: filters.source ?? null,
          request_id: filters.request_id ?? null,
          date_from: filters.date_from ?? null,
          date_to: filters.date_to ?? null,
        },
      },
    });

    return new Response(csvContent, {
      status: 200,
      headers: {
        ...corsHeaders,
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    });
  } catch (err) {
    console.error('[export-audit-logs-csv] unexpected error', err);
    return errorResponse(corsHeaders, 500, 'Internal server error');
  }
}
