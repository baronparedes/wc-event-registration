import { HTTP_STATUS, RATE_LIMIT_PRESETS } from '@/shared/constants.ts';
import { useEdgeHook } from '@/shared/edge.ts';
import {
  GOOGLE_SHEETS_READONLY_SCOPE,
  GOOGLE_SHEETS_WRITE_SCOPE,
  batchUpdateSheetCells,
  fetchSheetValuesWithMetadata,
  readGoogleSheetsConfig,
} from '@/shared/googleSheets.ts';
import { errorResponse, successResponse } from '@/shared/http.ts';
import { logAdminAction } from '@/shared/security.ts';

import { type DisabledHubMember, buildReverseSyncPlan } from './logic.ts';

async function parseDryRunOption(req: Request): Promise<boolean> {
  const contentType = req.headers.get('content-type')?.toLowerCase() ?? '';
  if (!contentType.includes('application/json')) {
    return false;
  }

  try {
    const rawBody = await req.clone().text();
    if (!rawBody.trim()) {
      return false;
    }
    const parsed = JSON.parse(rawBody) as { dry_run?: unknown };
    return parsed?.dry_run === true;
  } catch {
    return false;
  }
}

export async function handleSyncDisabledMembersToSheet(req: Request): Promise<Response> {
  const guard = await useEdgeHook({
    req,
    functionName: 'sync-disabled-members-to-sheet',
    allowMissingOrigin: true,
    method: 'POST',
    requireAdmin: true,
    allowCronRole: true,
    allowServiceRole: true,
    requiredPermission: 'canWriteAdminData',
    rateLimit: {
      scope: 'sync-disabled-members-to-sheet',
      windowMs: RATE_LIMIT_PRESETS.syncDisabledMembersToSheet.windowMs,
      maxHits: RATE_LIMIT_PRESETS.syncDisabledMembersToSheet.maxHits,
    },
  });

  if (!guard.valid) {
    return guard.response;
  }

  const configResult = readGoogleSheetsConfig();
  if (!configResult.ok) {
    console.error('[sync-disabled-members-to-sheet] Invalid or missing Google Sheets config', {
      requestId: guard.requestId,
      missing: configResult.missing,
      message: configResult.message,
    });
    return errorResponse(guard.corsHeaders, HTTP_STATUS.internalServerError, configResult.message);
  }

  const dryRun = await parseDryRunOption(req);

  try {
    const { data: disabledMembers, error: membersError } = await guard.client
      .from('users')
      .select('id, member_id, first_name, last_name, nickname, email')
      .eq('is_active', false);

    if (membersError) {
      console.error('[sync-disabled-members-to-sheet] Failed to load disabled members', {
        requestId: guard.requestId,
        error: membersError.message,
      });
      return errorResponse(
        guard.corsHeaders,
        HTTP_STATUS.internalServerError,
        'Failed to load disabled members',
      );
    }

    const scope = dryRun ? GOOGLE_SHEETS_READONLY_SCOPE : GOOGLE_SHEETS_WRITE_SCOPE;
    const { values, sheetTitle, accessToken } = await fetchSheetValuesWithMetadata(
      configResult.config,
      scope,
    );

    const plan = buildReverseSyncPlan({
      sheetTitle,
      sheetValues: values,
      disabledMembers: (disabledMembers ?? []) as DisabledHubMember[],
    });

    if (dryRun) {
      console.log('[sync-disabled-members-to-sheet] Reverse sync preview completed', {
        requestId: guard.requestId,
        summary: plan.summary,
      });

      return successResponse(
        guard.corsHeaders,
        {
          dry_run: true,
          sheet_title: plan.sheet_title,
          rfid_column_letter: plan.rfid_column_letter,
          summary: plan.summary,
          rows: plan.rows,
          timestamp: new Date().toISOString(),
        },
        HTTP_STATUS.ok,
      );
    }

    const updatedCount = await batchUpdateSheetCells({
      spreadsheetId: configResult.config.spreadsheetId,
      accessToken,
      updates: plan.updates,
    });

    const updatedRows = plan.rows.filter((row) => row.status === 'will_update');

    console.log('[sync-disabled-members-to-sheet] Reverse sync completed', {
      requestId: guard.requestId,
      updatedCount,
      summary: plan.summary,
    });

    await logAdminAction({
      adminClient: guard.client,
      adminUserId: guard.userId,
      requestId: guard.requestId,
      source: guard.callerType === 'admin' ? 'edge_function' : 'cron',
      action: 'sync_disabled_members_to_sheet',
      resourceType: 'member',
      metadata: {
        sheet_title: plan.sheet_title,
        updated_count: updatedCount,
        already_marked_count: plan.summary.already_marked_count,
        not_found_count: plan.summary.not_found_count,
        total_disabled_members: plan.summary.total_disabled_members,
      },
    });

    return successResponse(
      guard.corsHeaders,
      {
        dry_run: false,
        sheet_title: plan.sheet_title,
        rfid_column_letter: plan.rfid_column_letter,
        updated_count: updatedCount,
        already_marked_count: plan.summary.already_marked_count,
        not_found_count: plan.summary.not_found_count,
        total_disabled_members: plan.summary.total_disabled_members,
        updated_rows: updatedRows,
        timestamp: new Date().toISOString(),
      },
      HTTP_STATUS.ok,
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Failed to reverse sync disabled members';
    console.error('[sync-disabled-members-to-sheet] Error during reverse sync', {
      requestId: guard.requestId,
      dryRun,
      error: message,
    });
    return errorResponse(guard.corsHeaders, HTTP_STATUS.internalServerError, message);
  }
}
