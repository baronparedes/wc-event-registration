import { RATE_LIMIT_PRESETS } from '@/shared/constants.ts';
import { useEdgeHook } from '@/shared/edge.ts';
import { errorResponse, successResponse } from '@/shared/http.ts';
import { logAdminAction } from '@/shared/security.ts';

import { type AttendanceFieldRow, validateAndNormalizeAnswer } from './answerNormalizer.ts';
import { type RequestPayload, findUnsupportedAnswerKeys, requestSchema } from './utils.ts';

type RegistrationRefRow = {
  id: string;
};

type PublicRegistrationRefRow = {
  id: string;
};

type PreparedAnswerRow = {
  attendee_kind: 'registered' | 'public';
  registration_id?: string;
  public_registration_id?: string;
  attendance_field_id: string;
  answer_text: string | null;
  answer_number: number | null;
};

const IN_FILTER_CHUNK_SIZE = 200;

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
}

export async function handleBulkUpsertAttendanceAnswers(req: Request): Promise<Response> {
  const guard = await useEdgeHook({
    req,
    functionName: 'bulk-upsert-attendance-answers',
    method: 'POST',
    requireAdmin: true,
    rateLimit: {
      scope: 'bulk-upsert-attendance-answers',
      windowMs: RATE_LIMIT_PRESETS.bulkUpsertAttendanceAnswers.windowMs,
      maxHits: RATE_LIMIT_PRESETS.bulkUpsertAttendanceAnswers.maxHits,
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

    const { data: settingsData, error: settingsError } = await adminClient
      .from('attendance_settings')
      .select('attendance_enabled')
      .eq('event_id', event_id)
      .maybeSingle();

    if (settingsError) {
      return errorResponse(corsHeaders, 500, 'Failed to read attendance settings');
    }

    if (!settingsData?.attendance_enabled) {
      return errorResponse(corsHeaders, 400, 'Attendance tracking is disabled for this event');
    }

    const { data: fields, error: fieldError } = await adminClient
      .from('attendance_fields')
      .select('id, field_key, label, field_type, is_required, options, validation_rules')
      .eq('event_id', event_id)
      .eq('is_active', true)
      .order('display_order', { ascending: true });

    if (fieldError) {
      return errorResponse(corsHeaders, 500, 'Failed to read attendance fields');
    }

    const safeFields = (fields ?? []) as AttendanceFieldRow[];
    if (safeFields.length === 0) {
      return errorResponse(corsHeaders, 400, 'No active attendance fields are configured');
    }

    const fieldsByKey = new Map(safeFields.map((field) => [field.field_key, field]));
    const knownFieldKeys = new Set(fieldsByKey.keys());
    const requestedFieldKeySet = new Set((uploaded_field_keys ?? []).map((key) => key.trim()));

    const registrationIds = [
      ...new Set(
        rows
          .filter((row) => row.attendee_kind === 'registered')
          .map((row) => row.registration_id as string),
      ),
    ];

    const publicRegistrationIds = [
      ...new Set(
        rows
          .filter((row) => row.attendee_kind === 'public')
          .map((row) => row.public_registration_id as string),
      ),
    ];

    const validRegistrations: RegistrationRefRow[] = [];
    for (const chunk of chunkArray(registrationIds, IN_FILTER_CHUNK_SIZE)) {
      const { data, error } = await adminClient
        .from('registrations')
        .select('id')
        .eq('event_id', event_id)
        .in('id', chunk)
        .in('status', ['submitted', 'updated']);

      if (error) {
        return errorResponse(corsHeaders, 500, 'Failed to validate registrations');
      }

      validRegistrations.push(...((data ?? []) as RegistrationRefRow[]));
    }

    const validPublicRegistrations: PublicRegistrationRefRow[] = [];
    for (const chunk of chunkArray(publicRegistrationIds, IN_FILTER_CHUNK_SIZE)) {
      const { data, error } = await adminClient
        .from('public_registrations')
        .select('id')
        .eq('event_id', event_id)
        .in('id', chunk)
        .neq('status', 'cancelled');

      if (error) {
        return errorResponse(corsHeaders, 500, 'Failed to validate public registrations');
      }

      validPublicRegistrations.push(...((data ?? []) as PublicRegistrationRefRow[]));
    }

    const validRegistrationIdSet = new Set(validRegistrations.map((row) => row.id));
    const validPublicRegistrationIdSet = new Set(validPublicRegistrations.map((row) => row.id));

    const errors: string[] = [];
    const preparedAnswerRows: PreparedAnswerRow[] = [];
    const targetedFieldKeySet = new Set<string>();

    rows.forEach((row, rowIndex) => {
      const rowNumber = rowIndex + 1;

      if (row.attendee_kind === 'registered') {
        const registrationId = row.registration_id as string;
        if (!validRegistrationIdSet.has(registrationId)) {
          errors.push(
            `Row ${rowNumber}: registration_id does not belong to this event or is not active.`,
          );
          return;
        }
      }

      if (row.attendee_kind === 'public') {
        const publicRegistrationId = row.public_registration_id as string;
        if (!validPublicRegistrationIdSet.has(publicRegistrationId)) {
          errors.push(
            `Row ${rowNumber}: public_registration_id does not belong to this event or is cancelled.`,
          );
          return;
        }
      }

      const answerKeys = Object.keys(row.answers ?? {});
      const unknownKeys = findUnsupportedAnswerKeys(answerKeys, knownFieldKeys);
      if (unknownKeys.length > 0) {
        errors.push(`Row ${rowNumber}: unsupported field key(s): ${unknownKeys.join(', ')}.`);
        return;
      }

      answerKeys.forEach((key) => {
        if (requestedFieldKeySet.size === 0 || requestedFieldKeySet.has(key)) {
          targetedFieldKeySet.add(key);
        }
      });

      const targetFields =
        requestedFieldKeySet.size === 0
          ? safeFields.filter((field) => targetedFieldKeySet.has(field.field_key))
          : safeFields.filter((field) => requestedFieldKeySet.has(field.field_key));

      for (const field of targetFields) {
        const normalized = validateAndNormalizeAnswer(field, row.answers[field.field_key]);

        if (normalized.error) {
          errors.push(`Row ${rowNumber}: ${normalized.error}`);
          continue;
        }

        if (!normalized.hasValue) {
          continue;
        }

        preparedAnswerRows.push({
          attendee_kind: row.attendee_kind,
          registration_id: row.registration_id,
          public_registration_id: row.public_registration_id,
          attendance_field_id: field.id,
          answer_text: normalized.answer_text,
          answer_number: normalized.answer_number,
        });
      }
    });

    if (errors.length > 0) {
      return errorResponse(corsHeaders, 400, 'CSV validation failed. Import aborted.', undefined, {
        detail: errors.slice(0, 50).join('; '),
        details: errors.slice(0, 50),
        total_errors: errors.length,
      });
    }

    const targetFields =
      requestedFieldKeySet.size === 0
        ? safeFields.filter((field) => targetedFieldKeySet.has(field.field_key))
        : safeFields.filter((field) => requestedFieldKeySet.has(field.field_key));

    if (targetFields.length === 0) {
      return errorResponse(
        corsHeaders,
        400,
        'No attendance field columns were provided. Include at least one attendance field key.',
      );
    }

    const { error: upsertError } = await adminClient.rpc('apply_bulk_attendance_answer_upsert', {
      p_event_id: event_id,
      p_rows: rows.map((row) => ({
        attendee_kind: row.attendee_kind,
        registration_id: row.registration_id ?? null,
        public_registration_id: row.public_registration_id ?? null,
      })),
      p_field_ids: targetFields.map((field) => field.id),
      p_answers: preparedAnswerRows,
    });

    if (upsertError) {
      return errorResponse(
        corsHeaders,
        500,
        upsertError.message || 'Failed to apply attendance answer import',
      );
    }

    await logAdminAction({
      adminClient,
      adminUserId: guard.userId,
      requestId: guard.requestId,
      action: 'bulk_upsert_attendance_answers',
      resourceType: 'attendance',
      resourceId: event_id,
      metadata: {
        event_id,
        imported_count: rows.length,
        answer_count: preparedAnswerRows.length,
        field_count: targetFields.length,
      },
    });

    return successResponse(corsHeaders, {
      imported_count: rows.length,
    });
  } catch (error) {
    console.error('[bulk-upsert-attendance-answers] unhandled error', error);
    return errorResponse(guard.corsHeaders, 500, 'Unexpected server error');
  }
}
