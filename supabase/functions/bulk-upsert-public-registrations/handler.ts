import { RATE_LIMIT_PRESETS } from '@/shared/constants.ts';
import type { Json } from '@/shared/database.types.ts';
import { useEdgeHook } from '@/shared/edge.ts';
import { errorResponse, successResponse } from '@/shared/http.ts';
import { logAdminAction } from '@/shared/security.ts';

import { type EventFieldRow, normalizeAnswer } from './answerNormalizer.ts';
import {
  type BulkRow,
  type RequestPayload,
  findDuplicateEmailIndexes,
  requestSchema,
  toPublicRegistrationRpcRow,
} from './utils.ts';

type PreparedAnswerForRpc = {
  row_index: number;
  eventFieldId: string;
  answerText: string | null;
  answerNumber: number | null;
  answerBoolean: boolean | null;
  answerDate: string | null;
  answerJson: Json;
};

export async function handleBulkUpsertPublicRegistrations(req: Request): Promise<Response> {
  const guard = await useEdgeHook({
    req,
    functionName: 'bulk-upsert-public-registrations',
    method: 'POST',
    requireAdmin: true,
    rateLimit: {
      scope: 'bulk-upsert-public-registrations',
      windowMs: RATE_LIMIT_PRESETS.bulkUpsertRegistrations.windowMs,
      maxHits: RATE_LIMIT_PRESETS.bulkUpsertRegistrations.maxHits,
    },
    schema: requestSchema,
  });

  if (!guard.valid) {
    return guard.response;
  }

  try {
    const { event_id, rows, uploaded_field_keys }: RequestPayload = guard.data;
    const adminClient = guard.client;
    const corsHeaders = guard.corsHeaders;

    const { data: fields, error: fieldsError } = await adminClient
      .from('event_fields')
      .select('id, field_key, label, field_type, is_required, options, validation_rules')
      .eq('event_id', event_id)
      .eq('is_active', true)
      .in('applicability', ['guests', 'both']);

    if (fieldsError) {
      return errorResponse(
        corsHeaders,
        500,
        'Failed to read registration fields',
        fieldsError.message,
      );
    }

    const safeFields = (fields ?? []) as EventFieldRow[];
    const fieldsByKey = new Map(safeFields.map((field) => [field.field_key, field]));

    const requestedFieldKeySet = new Set(
      (uploaded_field_keys ?? []).map((key) => key.trim()).filter((key) => fieldsByKey.has(key)),
    );
    const targetFields = safeFields.filter((field) => requestedFieldKeySet.has(field.field_key));

    const duplicateEmailIndexes = findDuplicateEmailIndexes(rows);

    const errors: string[] = [];
    type ResolvedRow = { rowIndex: number; row: BulkRow };
    const resolvedRows: ResolvedRow[] = [];

    rows.forEach((row, index) => {
      const rowNumber = index + 2;
      if (duplicateEmailIndexes.has(index)) {
        errors.push(`Row ${rowNumber}: email appears multiple times in this CSV batch.`);
        return;
      }

      for (const field of targetFields) {
        const normalized = normalizeAnswer(field, row.answers[field.field_key]);
        if (normalized.error) {
          errors.push(`Row ${rowNumber}: ${normalized.error}`);
        }
      }

      resolvedRows.push({ rowIndex: index, row });
    });

    if (errors.length > 0) {
      return errorResponse(corsHeaders, 400, 'CSV validation failed. Import aborted.', undefined, {
        detail: errors.slice(0, 50).join('; '),
        details: errors.slice(0, 50),
        total_errors: errors.length,
      });
    }

    const preparedAnswers: PreparedAnswerForRpc[] = [];
    resolvedRows.forEach(({ rowIndex, row }) => {
      for (const field of targetFields) {
        const normalized = normalizeAnswer(field, row.answers[field.field_key]);
        if (normalized.hasValue) {
          preparedAnswers.push({
            row_index: rowIndex,
            eventFieldId: field.id,
            answerText: normalized.answerText,
            answerNumber: normalized.answerNumber,
            answerBoolean: normalized.answerBoolean,
            answerDate: normalized.answerDate,
            answerJson: normalized.answerJson,
          });
        }
      }
    });

    const { data: upsertResult, error: upsertError } = await adminClient.rpc(
      'apply_bulk_public_registration_upsert',
      {
        p_event_id: event_id,
        p_rows: resolvedRows.map(({ rowIndex, row }) => ({
          row_index: rowIndex,
          ...toPublicRegistrationRpcRow(row),
        })),
        p_field_ids: targetFields.map((field) => field.id),
        p_answers: preparedAnswers.map((answer) => ({
          row_index: answer.row_index,
          event_field_id: answer.eventFieldId,
          answer_text: answer.answerText,
          answer_number: answer.answerNumber,
          answer_boolean: answer.answerBoolean,
          answer_date: answer.answerDate,
          answer_json: answer.answerJson,
        })),
      },
    );

    if (upsertError) {
      return errorResponse(
        corsHeaders,
        500,
        upsertError.message || 'Failed to apply public registration import',
      );
    }

    const summary = (Array.isArray(upsertResult) ? upsertResult[0] : upsertResult) as
      | { inserted_count?: number; updated_count?: number }
      | undefined;
    const insertedCount = Number(summary?.inserted_count ?? 0);
    const updatedCount = Number(summary?.updated_count ?? 0);

    if (guard.userId) {
      await logAdminAction({
        adminClient,
        adminUserId: guard.userId,
        action: 'bulk_import_registrations',
        resourceType: 'registration',
        resourceId: event_id,
        metadata: {
          event_id,
          imported_count: resolvedRows.length,
          created_count: insertedCount,
          updated_count: updatedCount,
        },
      });
    }

    return successResponse(corsHeaders, {
      imported_count: insertedCount + updatedCount,
      created_count: insertedCount,
      updated_count: updatedCount,
    });
  } catch (error) {
    console.error('[bulk-upsert-public-registrations] unhandled error', error);
    return errorResponse(guard.corsHeaders, 500, 'Unexpected server error');
  }
}
