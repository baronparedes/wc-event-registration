import type { Database } from '@/shared/database.types.ts';
import type { EventFieldWithValidation } from '@/shared/validation.ts';

import {
  type CorsHeaders,
  type EdgeSupabaseClient,
  type PostgrestErrorLike,
  type PublicRegistrationResolutionResult,
  REGISTRATION_EVENT_IDEMPOTENCY_UNIQUE_CONSTRAINT,
  type SubmitPublicRegistrationRequest,
  isPublicRegistrationUniqueConflict,
  isUniqueConstraintError,
  jsonResponse,
} from './types.ts';

export async function checkPublicBlockPolicyDuplicate(params: {
  supabase: EdgeSupabaseClient;
  eventId: string;
  email: string;
  corsHeaders: CorsHeaders;
}): Promise<Response | null> {
  const { supabase, eventId, email, corsHeaders } = params;

  const { data: existingForBlock, error: existingForBlockError } = await supabase
    .from('public_registrations')
    .select('id')
    .eq('event_id', eventId)
    .ilike('email', email)
    .order('submitted_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (existingForBlockError) {
    console.error('Block policy precheck error:', existingForBlockError);
    return jsonResponse(
      {
        success: false,
        error: 'Failed to process registration',
        error_code: 'REGISTRATION_CHECK_FAILED',
      },
      500,
      corsHeaders,
    );
  }

  if (existingForBlock?.id) {
    return jsonResponse(
      {
        success: false,
        error: 'You have already registered for this event',
        error_code: 'DUPLICATE_REGISTRATION',
      },
      200,
      corsHeaders,
    );
  }

  return null;
}

export async function resolveOrCreatePublicRegistration(params: {
  supabase: EdgeSupabaseClient;
  eventId: string;
  registrationScopeKey: string;
  attendee: SubmitPublicRegistrationRequest['attendee'];
  idempotencyKey: string;
  duplicatePolicy: string;
  hasCompoundScope: boolean;
  corsHeaders: CorsHeaders;
}): Promise<PublicRegistrationResolutionResult> {
  const {
    supabase,
    eventId,
    registrationScopeKey,
    attendee,
    idempotencyKey,
    duplicatePolicy,
    hasCompoundScope,
    corsHeaders,
  } = params;

  const { first_name, last_name, nickname, email, phone } = attendee;
  let registrationId: string | null = null;
  let status: 'submitted' | 'updated' = 'submitted';
  let isNew = true;
  let shouldWriteAnswers = true;

  const { data: newReg, error: createError } = await supabase
    .from('public_registrations')
    .insert({
      event_id: eventId,
      registration_scope_key: registrationScopeKey,
      first_name: first_name.trim(),
      last_name: last_name.trim(),
      nickname: typeof nickname === 'string' ? nickname.trim() : null,
      email: email.trim(),
      phone: typeof phone === 'string' ? phone.trim() : null,
      idempotency_key: idempotencyKey,
      status: 'submitted',
    })
    .select('id')
    .single();

  if (!createError && newReg) {
    registrationId = newReg.id;
  } else if (createError && isPublicRegistrationUniqueConflict(createError as PostgrestErrorLike)) {
    const isIdempotencyConflict = isUniqueConstraintError(
      createError as PostgrestErrorLike,
      REGISTRATION_EVENT_IDEMPOTENCY_UNIQUE_CONSTRAINT,
    );

    if (isIdempotencyConflict) {
      const { data: existingByIdempotency, error: idempotencyLookupError } = await supabase
        .from('public_registrations')
        .select('id, status')
        .eq('event_id', eventId)
        .eq('idempotency_key', idempotencyKey)
        .maybeSingle();

      if (idempotencyLookupError) {
        console.error('Idempotency recovery lookup error:', idempotencyLookupError);
        return {
          ok: false,
          response: jsonResponse(
            {
              success: false,
              error: 'Failed to process registration',
              error_code: 'REGISTRATION_IDEMPOTENCY_RECOVERY_FAILED',
            },
            500,
            corsHeaders,
          ),
        };
      }

      if (existingByIdempotency?.id) {
        registrationId = existingByIdempotency.id;
        status = existingByIdempotency.status === 'updated' ? 'updated' : 'submitted';
        isNew = false;
        shouldWriteAnswers = false;
      }
    }

    if (!registrationId) {
      if (hasCompoundScope) {
        if (duplicatePolicy === 'allow_multiple_update') {
          const { data: existingByScope, error: scopeLookupError } = await supabase
            .from('public_registrations')
            .select('id, status')
            .eq('event_id', eventId)
            .eq('registration_scope_key', registrationScopeKey)
            .ilike('email', email)
            .maybeSingle();

          if (scopeLookupError) {
            console.error('Compound-scope conflict recovery check error:', scopeLookupError);
            return {
              ok: false,
              response: jsonResponse(
                {
                  success: false,
                  error: 'Failed to process registration',
                  error_code: 'REGISTRATION_CHECK_FAILED',
                },
                500,
                corsHeaders,
              ),
            };
          }

          if (!existingByScope) {
            console.error(
              'Compound-scope conflict recovery failed: row missing after unique conflict',
              {
                eventId,
                email,
                registrationScopeKey,
              },
            );
            return {
              ok: false,
              response: jsonResponse(
                {
                  success: false,
                  error: 'A registration with the same unique field values already exists.',
                  error_code: 'duplicate_compound_key',
                },
                200,
                corsHeaders,
              ),
            };
          }

          registrationId = existingByScope.id;
          status = 'updated';
          isNew = false;
        }

        if (!registrationId) {
          return {
            ok: false,
            response: jsonResponse(
              {
                success: false,
                error: 'A registration with the same unique field values already exists.',
                error_code: 'duplicate_compound_key',
              },
              200,
              corsHeaders,
            ),
          };
        }
      }

      if (duplicatePolicy === 'allow_multiple') {
        console.error('Allow-multiple public registration conflict without idempotency match', {
          eventId,
          email,
          idempotencyKey,
        });
        return {
          ok: false,
          response: jsonResponse(
            {
              success: false,
              error: 'Failed to process registration',
              error_code: 'REGISTRATION_CONFLICT_RECOVERY_FAILED',
            },
            500,
            corsHeaders,
          ),
        };
      }

      if (duplicatePolicy === 'allow_multiple_update') {
        const { data: existingByScopeForUpdate, error: scopeRecoveryError } = await supabase
          .from('public_registrations')
          .select('id, status')
          .eq('event_id', eventId)
          .eq('registration_scope_key', registrationScopeKey)
          .ilike('email', email)
          .maybeSingle();

        if (scopeRecoveryError) {
          console.error('Allow-multiple-update scope recovery check error:', scopeRecoveryError);
          return {
            ok: false,
            response: jsonResponse(
              {
                success: false,
                error: 'Failed to process registration',
                error_code: 'REGISTRATION_CHECK_FAILED',
              },
              500,
              corsHeaders,
            ),
          };
        }

        if (existingByScopeForUpdate?.id) {
          registrationId = existingByScopeForUpdate.id;
          status = 'updated';
          isNew = false;
        } else {
          return {
            ok: false,
            response: jsonResponse(
              {
                success: false,
                error: 'A registration with the same unique field values already exists.',
                error_code: 'duplicate_compound_key',
              },
              200,
              corsHeaders,
            ),
          };
        }
      }

      if (!registrationId) {
        const { data: existingReg, error: regCheckError } = await supabase
          .from('public_registrations')
          .select('id, status')
          .eq('event_id', eventId)
          .eq('registration_scope_key', 'primary')
          .ilike('email', email)
          .maybeSingle();

        if (regCheckError) {
          console.error('Registration conflict recovery check error:', regCheckError);
          return {
            ok: false,
            response: jsonResponse(
              {
                success: false,
                error: 'Failed to process registration',
                error_code: 'REGISTRATION_CHECK_FAILED',
              },
              500,
              corsHeaders,
            ),
          };
        }

        if (!existingReg) {
          if (duplicatePolicy === 'allow_multiple_update') {
            return {
              ok: false,
              response: jsonResponse(
                {
                  success: false,
                  error: 'A registration with the same unique field values already exists.',
                  error_code: 'duplicate_compound_key',
                },
                200,
                corsHeaders,
              ),
            };
          }

          console.error('Unique constraint violation but no existing registration found');
          return {
            ok: false,
            response: jsonResponse(
              {
                success: false,
                error: 'Failed to process registration',
                error_code: 'DUPLICATE_REGISTRATION',
              },
              500,
              corsHeaders,
            ),
          };
        }

        // Existing registration found
        if (duplicatePolicy === 'block') {
          return {
            ok: false,
            response: jsonResponse(
              {
                success: false,
                error: 'You have already registered for this event',
                error_code: 'DUPLICATE_REGISTRATION',
              },
              200,
              corsHeaders,
            ),
          };
        }

        // duplicatePolicy === 'allow_update'
        registrationId = existingReg.id;
        status = 'updated';
        isNew = false;
      }
    }
  } else if (createError) {
    console.error('Registration insert error:', createError);
    return {
      ok: false,
      response: jsonResponse(
        {
          success: false,
          error: 'Failed to process registration',
          error_code: 'REGISTRATION_INSERT_FAILED',
        },
        500,
        corsHeaders,
      ),
    };
  }

  if (!registrationId) {
    console.error('Failed to obtain registration ID');
    return {
      ok: false,
      response: jsonResponse(
        {
          success: false,
          error: 'Failed to process registration',
          error_code: 'REGISTRATION_ID_NOT_OBTAINED',
        },
        500,
        corsHeaders,
      ),
    };
  }

  return {
    ok: true,
    registrationId,
    status,
    isNew,
    shouldWriteAnswers,
  };
}

interface PublicAnswerInsertRow {
  public_registration_id: string;
  event_field_id: string;
  answer_text: string | null;
  answer_number: number | null;
  answer_boolean: boolean | null;
  answer_date: string | null;
  answer_json: unknown | null;
}

function buildPublicAnswerRows(
  fields: EventFieldWithValidation[],
  responses: Record<string, unknown>,
  registrationId: string,
): PublicAnswerInsertRow[] {
  const rows: PublicAnswerInsertRow[] = [];

  for (const field of fields) {
    const value = responses[field.field_key];

    // Skip empty optional fields
    if (value === null || value === undefined || value === '') {
      continue;
    }

    let answerText: string | null = null;
    let answerNumber: number | null = null;
    let answerBoolean: boolean | null = null;
    let answerDate: string | null = null;
    let answerJson: unknown | null = null;

    if (field.field_type === 'number') {
      answerNumber = typeof value === 'number' ? value : Number(value);
    } else if (field.field_type === 'boolean') {
      answerBoolean = value === true || value === 'true' || value === 1;
    } else if (field.field_type === 'date') {
      answerDate = String(value);
    } else if (field.field_type === 'multi_select_toggle') {
      answerJson = value;
    } else if (field.field_type === 'multi_select') {
      answerJson = Array.isArray(value) ? value : [value];
    } else {
      answerText = String(value);
    }

    rows.push({
      public_registration_id: registrationId,
      event_field_id: field.id,
      answer_text: answerText,
      answer_number: answerNumber,
      answer_boolean: answerBoolean,
      answer_date: answerDate,
      answer_json: answerJson,
    });
  }

  return rows;
}

export async function persistPublicRegistrationAnswers(params: {
  supabase: EdgeSupabaseClient;
  registrationId: string;
  status: 'submitted' | 'updated';
  isNew: boolean;
  shouldWriteAnswers: boolean;
  fields: EventFieldWithValidation[];
  responses: Record<string, unknown>;
  corsHeaders: CorsHeaders;
}): Promise<Response | null> {
  const {
    supabase,
    registrationId,
    status,
    isNew,
    shouldWriteAnswers,
    fields,
    responses,
    corsHeaders,
  } = params;

  if (shouldWriteAnswers && fields.length > 0) {
    // Delete existing answers for update case
    if (!isNew) {
      const { error: deleteError } = await supabase
        .from('public_registration_answers')
        .delete()
        .eq('public_registration_id', registrationId);

      if (deleteError) {
        console.error('Delete existing answers error:', deleteError);
        return jsonResponse(
          {
            success: false,
            error: 'Failed to process registration',
            error_code: 'DELETE_ANSWERS_FAILED',
          },
          500,
          corsHeaders,
        );
      }
    }

    // Insert new answers
    const answersToInsert = buildPublicAnswerRows(fields, responses, registrationId);

    if (answersToInsert.length > 0) {
      const { error: insertAnswersError } = await supabase
        .from('public_registration_answers')
        .insert(
          answersToInsert as unknown as Database['public']['Tables']['public_registration_answers']['Insert'][],
        );

      if (insertAnswersError) {
        console.error('Insert answers error:', insertAnswersError);
        return jsonResponse(
          {
            success: false,
            error: 'Failed to save registration answers',
            error_code: 'INSERT_ANSWERS_FAILED',
          },
          500,
          corsHeaders,
        );
      }
    }
  }

  // Update registration status if it was updated
  if (!isNew && status === 'updated') {
    const { error: updateError } = await supabase
      .from('public_registrations')
      .update({ status: 'updated' })
      .eq('id', registrationId);

    if (updateError) {
      console.error('Update status error:', updateError);
    }
  }

  return null;
}
