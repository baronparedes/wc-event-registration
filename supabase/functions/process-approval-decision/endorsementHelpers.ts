import type { Json } from '../_shared/database.types.ts';
import type { SupabaseClient } from '../_shared/handler.ts';
import {
  type EventFieldWithValidation,
  isFieldVisible,
  validateFieldValue,
  z,
} from '../_shared/validation.ts';
import {
  type ApprovalRequestRow,
  type EndorsementQuestion,
  asRecord,
  endorsementQuestionSchema,
  jsonResponse,
} from './types.ts';

export async function loadActiveEndorsementQuestions(
  supabase: SupabaseClient,
  corsHeaders: Record<string, string>,
): Promise<{ ok: true; questions: EndorsementQuestion[] } | { ok: false; response: Response }> {
  const { data: settingsRow, error: settingsError } = await supabase
    .from('app_settings')
    .select('value')
    .eq('key', 'recruitment')
    .maybeSingle();

  const settings = asRecord(settingsRow?.value);

  if (settingsError || !settings) {
    return {
      ok: false,
      response: jsonResponse(corsHeaders, 503, {
        success: false,
        error: 'Recruitment endorsement questions are unavailable',
        error_code: 'SETTINGS_UNAVAILABLE',
      }),
    };
  }

  const questionsResult = z
    .array(endorsementQuestionSchema)
    .safeParse(settings.endorsement_questions);
  if (!questionsResult.success) {
    return {
      ok: false,
      response: jsonResponse(corsHeaders, 500, {
        success: false,
        error: 'Recruitment endorsement questions are invalid',
        error_code: 'INVALID_SETTINGS',
      }),
    };
  }

  return {
    ok: true,
    questions: questionsResult.data.filter((question) => question.is_active),
  };
}

export function validateEndorsementAnswers(
  attestationAnswers: Record<string, unknown>,
  activeQuestions: EndorsementQuestion[],
  corsHeaders: Record<string, string>,
): { ok: true; visibleAnswers: Record<string, unknown> } | { ok: false; response: Response } {
  const questionKeys = new Set(activeQuestions.map((question) => question.field_key));
  if (Object.keys(attestationAnswers).some((key) => !questionKeys.has(key))) {
    return {
      ok: false,
      response: jsonResponse(corsHeaders, 400, {
        success: false,
        error: 'Endorsement answers contain unknown fields',
        error_code: 'INVALID_ATTESTATION',
      }),
    };
  }

  const fields: EventFieldWithValidation[] = activeQuestions.map((question) => ({
    id: question.id ?? question.field_key,
    field_key: question.field_key,
    label: question.label,
    field_type: question.field_type,
    is_required: question.is_required,
    options: question.options,
    validation_rules: question.validation_rules ?? {},
  }));

  const visibleAnswers: Record<string, unknown> = {};
  for (const field of fields) {
    if (!isFieldVisible(field, fields, attestationAnswers)) continue;
    const validationError = validateFieldValue(
      field.field_key,
      attestationAnswers[field.field_key],
      field,
      fields,
      attestationAnswers,
    );
    if (validationError) {
      return {
        ok: false,
        response: jsonResponse(corsHeaders, 400, {
          success: false,
          error: 'Endorsement answers are invalid',
          error_code: 'INVALID_ATTESTATION',
          field_error: validationError,
        }),
      };
    }
    if (field.field_key in attestationAnswers) {
      visibleAnswers[field.field_key] = attestationAnswers[field.field_key];
    }
  }

  return { ok: true, visibleAnswers };
}

export interface EndorsementOverrideMetadata {
  overridden_by_admin: true;
  overridden_by_email: string | null;
  overridden_at: string;
  override_reason: string;
}

export async function persistEndorsementAnswers(
  supabase: SupabaseClient,
  approval: ApprovalRequestRow,
  validatedAnswers: Record<string, unknown>,
  corsHeaders: Record<string, string>,
  overrideMetadata?: EndorsementOverrideMetadata,
): Promise<{ ok: true } | { ok: false; response: Response }> {
  const existingMetadata =
    (asRecord(approval.metadata) as Record<string, Json | undefined> | null) ?? {};

  const nextMetadata: Record<string, Json | undefined> = {
    ...existingMetadata,
    attestation_answers: JSON.parse(JSON.stringify(validatedAnswers)) as Json,
    ...(overrideMetadata ?? {}),
  };

  const { data: updatedApproval, error: metadataError } = await supabase
    .from('approval_requests')
    .update({
      metadata: nextMetadata,
    })
    .eq('id', approval.id)
    .eq('status', 'pending')
    .select('id')
    .maybeSingle();

  if (metadataError || !updatedApproval) {
    console.error('Failed to persist recruitment endorsement answers:', metadataError);
    return {
      ok: false,
      response: jsonResponse(corsHeaders, metadataError ? 500 : 409, {
        success: false,
        error: 'Failed to save endorsement answers',
        error_code: 'DB_ERROR',
      }),
    };
  }

  return { ok: true };
}
