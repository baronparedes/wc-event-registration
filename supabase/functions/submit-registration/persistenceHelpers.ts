import type { EventFieldWithValidation } from '@/shared/validation.ts';

import {
  type CorsHeaders,
  type EdgeSupabaseClient,
  type RegistrationResolutionResult,
  jsonResponse,
} from './types.ts';
import {
  type PostgrestErrorLike,
  isRegistrationIdempotencyConflict,
  isRegistrationUniqueConflict,
  resolveIdempotencyRecovery,
} from './utils.ts';

export async function checkBlockPolicyDuplicate(params: {
  supabase: EdgeSupabaseClient;
  eventId: string;
  userId: string;
  corsHeaders: CorsHeaders;
}): Promise<Response | null> {
  const { supabase, eventId, userId, corsHeaders } = params;

  const { data: existingForBlock, error: existingForBlockError } = await supabase
    .from('registrations')
    .select('id')
    .eq('event_id', eventId)
    .eq('user_id', userId)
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
        error: 'Already registered for this event',
        error_code: 'duplicate_blocked',
      },
      200,
      corsHeaders,
    );
  }

  return null;
}

async function markRegistrationUpdated(
  supabase: EdgeSupabaseClient,
  registrationId: string,
  corsHeaders: CorsHeaders,
): Promise<Response | null> {
  const { error: updateError } = await supabase
    .from('registrations')
    .update({ status: 'updated', submitted_at: new Date().toISOString() })
    .eq('id', registrationId);

  if (updateError) {
    console.error('Registration update error:', updateError);
    return jsonResponse(
      {
        success: false,
        error: 'Failed to process registration',
        error_code: 'REGISTRATION_UPDATE_FAILED',
      },
      500,
      corsHeaders,
    );
  }

  return null;
}

export async function resolveOrCreateRegistration(params: {
  supabase: EdgeSupabaseClient;
  eventId: string;
  userId: string;
  registrationScopeKey: string;
  idempotencyKey: string;
  duplicatePolicy: string;
  hasCompoundScope: boolean;
  corsHeaders: CorsHeaders;
}): Promise<RegistrationResolutionResult> {
  const {
    supabase,
    eventId,
    userId,
    registrationScopeKey,
    idempotencyKey,
    duplicatePolicy,
    hasCompoundScope,
    corsHeaders,
  } = params;

  let registrationId: string | null = null;
  let status: 'submitted' | 'updated' = 'submitted';
  let isNew = true;
  let shouldWriteAnswers = true;

  const { data: newReg, error: createError } = await supabase
    .from('registrations')
    .insert({
      event_id: eventId,
      user_id: userId,
      registration_scope_key: registrationScopeKey,
      idempotency_key: idempotencyKey,
      status: 'submitted',
      source: 'public',
    })
    .select('id')
    .single();

  if (!createError && newReg) {
    registrationId = newReg.id;
  } else if (createError && isRegistrationUniqueConflict(createError as PostgrestErrorLike)) {
    const isIdempotencyConflict = isRegistrationIdempotencyConflict(
      createError as PostgrestErrorLike,
    );

    if (isIdempotencyConflict) {
      const { data: existingByIdempotency, error: idempotencyLookupError } = await supabase
        .from('registrations')
        .select('id, user_id, status')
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

      const recovery = resolveIdempotencyRecovery(existingByIdempotency ?? null, userId);
      if (recovery) {
        registrationId = recovery.registrationId;
        status = recovery.status;
        isNew = recovery.isNew;
        shouldWriteAnswers = recovery.shouldWriteAnswers;
      }
    }

    if (!registrationId) {
      if (hasCompoundScope) {
        if (duplicatePolicy === 'allow_multiple_update') {
          const { data: existingByScope, error: scopeLookupError } = await supabase
            .from('registrations')
            .select('id, status')
            .eq('event_id', eventId)
            .eq('user_id', userId)
            .eq('registration_scope_key', registrationScopeKey)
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
                userId,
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

          const updateFailure = await markRegistrationUpdated(
            supabase,
            registrationId,
            corsHeaders,
          );
          if (updateFailure) {
            return { ok: false, response: updateFailure };
          }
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
        console.error('Allow-multiple registration conflict without idempotency match', {
          eventId,
          userId,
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
          .from('registrations')
          .select('id, status')
          .eq('event_id', eventId)
          .eq('user_id', userId)
          .eq('registration_scope_key', registrationScopeKey)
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

          const updateFailure = await markRegistrationUpdated(
            supabase,
            registrationId,
            corsHeaders,
          );
          if (updateFailure) {
            return { ok: false, response: updateFailure };
          }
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
          .from('registrations')
          .select('id, status')
          .eq('event_id', eventId)
          .eq('user_id', userId)
          .eq('registration_scope_key', 'primary')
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

          console.error(
            'Registration conflict recovery failed: row missing after unique conflict',
            {
              eventId,
              userId,
              idempotencyKey,
            },
          );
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

        if (duplicatePolicy === 'block') {
          return {
            ok: false,
            response: jsonResponse(
              {
                success: false,
                error: 'Already registered for this event',
                error_code: 'duplicate_blocked',
              },
              200,
              corsHeaders,
            ),
          };
        }

        registrationId = existingReg.id;
        status = 'updated';
        isNew = false;

        const updateFailure = await markRegistrationUpdated(supabase, registrationId, corsHeaders);
        if (updateFailure) {
          return { ok: false, response: updateFailure };
        }
      }
    }
  } else {
    console.error('Registration create error:', createError);
    return {
      ok: false,
      response: jsonResponse(
        {
          success: false,
          error: 'Failed to process registration',
          error_code: 'REGISTRATION_CREATE_FAILED',
        },
        500,
        corsHeaders,
      ),
    };
  }

  if (!registrationId) {
    return {
      ok: false,
      response: jsonResponse(
        {
          success: false,
          error: 'Failed to process registration',
          error_code: 'REGISTRATION_RESOLUTION_FAILED',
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

export async function persistRegistrationAnswers(params: {
  supabase: EdgeSupabaseClient;
  registrationId: string;
  isNew: boolean;
  eventFields: EventFieldWithValidation[];
  responses: Record<string, unknown>;
  corsHeaders: CorsHeaders;
}): Promise<Response | null> {
  const { supabase, registrationId, isNew, eventFields, responses, corsHeaders } = params;

  // Delete existing answers if updating (clean slate)
  if (!isNew) {
    const { error: deleteAnswersError } = await supabase
      .from('registration_answers')
      .delete()
      .eq('registration_id', registrationId);

    if (deleteAnswersError) {
      console.error('Delete answers error:', deleteAnswersError);
      // Continue - not fatal
    }
  }

  // Insert registration answers
  const fieldIdMap = new Map(eventFields.map((f) => [f.field_key, f.id]));
  const answersToInsert = Object.entries(responses)
    .map(([fieldKey, answer]) => {
      const fieldId = fieldIdMap.get(fieldKey);
      if (!fieldId) {
        console.warn(`Field ${fieldKey} not found in event`);
        return null;
      }

      // Simple type mapping: assume string for now
      return {
        registration_id: registrationId,
        event_field_id: fieldId,
        answer_text: typeof answer === 'string' ? answer : JSON.stringify(answer),
      };
    })
    .filter((a) => a !== null);

  if (answersToInsert.length > 0) {
    const { error: answersError } = await supabase
      .from('registration_answers')
      .insert(answersToInsert);

    if (answersError) {
      console.error('Answers insert error:', answersError);
      return jsonResponse(
        {
          success: false,
          error: 'Failed to process registration',
          error_code: 'ANSWERS_INSERT_FAILED',
        },
        500,
        corsHeaders,
      );
    }
  }

  return null;
}
