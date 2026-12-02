import type { Json } from '@/shared/database.types.ts';
import {
  type EventFieldWithValidation,
  type FieldValidationError,
  buildFieldOptionCapacityWorkItems,
  buildFullCapacityValidationErrors,
  createOptionUsageCounter,
  extractSelectedOptionValuesFromStoredAnswer,
  incrementOptionUsageFromSelection,
  isFieldVisible,
  validateFieldValue,
} from '@/shared/validation.ts';

import {
  type CorsHeaders,
  type EdgeSupabaseClient,
  type PublicRegistrationAnswerRow,
  jsonResponse,
} from './types.ts';

export function validatePublicResponses(
  fields: EventFieldWithValidation[],
  responses: Record<string, unknown>,
): FieldValidationError[] {
  const validationErrors: FieldValidationError[] = [];

  for (const field of fields) {
    if (!isFieldVisible(field, fields, responses)) {
      continue;
    }

    const fieldValue = responses[field.field_key];
    const error = validateFieldValue(field.field_key, fieldValue, field, fields, responses);
    if (error) {
      validationErrors.push(error);
    }
  }

  return validationErrors;
}

type PublicCapacityValidationResult =
  | { ok: true; errors: FieldValidationError[] }
  | { ok: false; response: Response };

export async function validatePublicOptionCapacities(params: {
  supabase: EdgeSupabaseClient;
  fields: EventFieldWithValidation[];
  responses: Record<string, unknown>;
  isNew: boolean;
  registrationId: string | null;
  corsHeaders: CorsHeaders;
}): Promise<PublicCapacityValidationResult> {
  const { supabase, fields, responses, isNew, registrationId, corsHeaders } = params;

  const capacityWorkItems = buildFieldOptionCapacityWorkItems(fields, responses);
  const validationErrors: FieldValidationError[] = [];

  for (const workItem of capacityWorkItems) {
    const {
      field,
      maxSlotsByOption,
      slotConsumingSelectionsWithoutRole: slotConsumingSelections,
    } = workItem;

    // Public registrations consume slots for global-cap options and wildcard-role options.
    if (slotConsumingSelections.length === 0) {
      continue;
    }

    let answerQuery = supabase
      .from('public_registration_answers')
      .select(
        'answer_text, answer_json, public_registration_id, public_registrations!inner(status)',
      )
      .eq('event_field_id', field.id)
      .neq('public_registrations.status', 'cancelled');

    if (!isNew && registrationId) {
      answerQuery = answerQuery.neq('public_registration_id', registrationId);
    }

    const { data: existingAnswers, error: slotLookupError } =
      await answerQuery.returns<PublicRegistrationAnswerRow[]>();

    if (slotLookupError) {
      console.error('Public slot capacity lookup error:', slotLookupError);
      return {
        ok: false,
        response: jsonResponse(
          {
            success: false,
            error: 'Failed to process registration',
            error_code: 'SLOT_LOOKUP_FAILED',
          },
          500,
          corsHeaders,
        ),
      };
    }

    const usageByOption = createOptionUsageCounter(slotConsumingSelections);

    for (const answer of existingAnswers ?? []) {
      const usedOptions = extractSelectedOptionValuesFromStoredAnswer(field.field_type, {
        answer_text: answer.answer_text,
        answer_json: answer.answer_json as Json,
      });

      incrementOptionUsageFromSelection(usageByOption, slotConsumingSelections, usedOptions);
    }

    validationErrors.push(
      ...buildFullCapacityValidationErrors({
        fieldKey: field.field_key,
        fieldLabel: field.label,
        optionValues: slotConsumingSelections,
        options: field.options,
        maxSlotsByOption,
        usageByOption,
      }),
    );
  }

  return { ok: true, errors: validationErrors };
}
