import { RATE_LIMIT_PRESETS } from '@/shared/constants.ts';
import { useEdgeHook } from '@/shared/edge.ts';
import { isRegistrationOpenNow } from '@/shared/registrationAvailability.ts';
import { resolveCompoundScopeKey, selectUniquenessComponentFields } from '@/shared/uniqueness.ts';
import { type EventFieldWithValidation, parseRequestBody } from '@/shared/validation.ts';

import {
  checkPublicBlockPolicyDuplicate,
  persistPublicRegistrationAnswers,
  resolveOrCreatePublicRegistration,
} from './persistenceHelpers.ts';
import {
  type EventFieldRow,
  type EventLookupRow,
  type SubmitPublicRegistrationRequest,
  type SubmitPublicRegistrationSuccess,
  jsonResponse,
  resolveRegistrationScopeKey,
  submitPublicRegistrationRequestSchema,
} from './types.ts';
import { validatePublicOptionCapacities, validatePublicResponses } from './validationHelpers.ts';

export async function handleSubmitPublicRegistration(req: Request): Promise<Response> {
  const guard = await useEdgeHook({
    req,
    functionName: 'submit-public-registration',
    method: 'POST',
    publicRateLimit: {
      scope: 'submit-public-registration',
      windowMs: RATE_LIMIT_PRESETS.submitRegistration.windowMs,
      maxHits: RATE_LIMIT_PRESETS.submitRegistration.maxHits,
    },
    requireCaptcha: true,
  });

  const corsHeaders = guard.corsHeaders;

  if (!guard.valid) {
    return guard.response;
  }

  try {
    const parsedBody = await parseRequestBody(req, submitPublicRegistrationRequestSchema);
    if (!parsedBody.success) {
      return jsonResponse(
        {
          success: false,
          error: parsedBody.error,
          detail: parsedBody.details,
          error_code: 'INVALID_REQUEST',
        },
        400,
        corsHeaders,
      );
    }

    const { event_slug, attendee, responses, idempotency_key }: SubmitPublicRegistrationRequest =
      parsedBody.data;

    // Create authenticated client with service role
    const supabase = guard.client;

    // Step 1: Look up event by slug
    const { data: eventData, error: eventError } = await supabase
      .from('events')
      .select(
        'id, duplicate_policy, allow_public_registrations, registration_mode, registration_opens_at, registration_closes_at',
      )
      .eq('slug', event_slug)
      .eq('status', 'published')
      .maybeSingle<EventLookupRow>();

    if (eventError) {
      console.error('Event lookup error:', eventError);
      return jsonResponse(
        {
          success: false,
          error: 'Failed to process registration',
          error_code: 'EVENT_LOOKUP_FAILED',
        },
        500,
        corsHeaders,
      );
    }

    if (!eventData) {
      return jsonResponse(
        {
          success: false,
          error: 'Event not found',
          error_code: 'EVENT_NOT_FOUND',
        },
        200,
        corsHeaders,
      );
    }

    // Check if public registrations are allowed for this event
    if (!eventData.allow_public_registrations) {
      return jsonResponse(
        {
          success: false,
          error: 'Public registrations are not allowed for this event',
          error_code: 'PUBLIC_REGISTRATION_NOT_ALLOWED',
        },
        200,
        corsHeaders,
      );
    }

    if (!isRegistrationOpenNow(eventData)) {
      return jsonResponse(
        {
          success: false,
          error: 'Registration is currently closed for this event',
          error_code: 'REGISTRATION_CLOSED',
        },
        200,
        corsHeaders,
      );
    }

    const eventId = eventData.id;
    const duplicatePolicy = eventData.duplicate_policy;

    // Step 2: Fetch event fields for validation
    const { data: fieldsData, error: fieldsError } = await supabase
      .from('event_fields')
      .select(
        'id, field_key, label, field_type, applicability, is_required, options, validation_rules',
      )
      .eq('event_id', eventId)
      .eq('is_active', true)
      .in('applicability', ['guests', 'both']);

    if (fieldsError) {
      console.error('Fields lookup error:', fieldsError);
      return jsonResponse(
        {
          success: false,
          error: 'Failed to process registration',
          error_code: 'FIELDS_LOOKUP_FAILED',
        },
        500,
        corsHeaders,
      );
    }

    // Step 3: Validate responses against fields and option capacities
    const fields: EventFieldWithValidation[] = (fieldsData || []).map((f: EventFieldRow) => ({
      id: f.id,
      field_key: f.field_key,
      label: f.label,
      field_type: f.field_type,
      is_required: f.is_required,
      options: Array.isArray(f.options) ? f.options : [],
      validation_rules: (f.validation_rules ?? {}) as Record<string, unknown>,
    }));

    const uniquenessFields = selectUniquenessComponentFields(fieldsData || []);
    const compoundScopeResult = resolveCompoundScopeKey(responses, uniquenessFields);
    if (compoundScopeResult.errors.length > 0) {
      return jsonResponse(
        {
          success: false,
          error: 'Validation failed',
          error_code: 'VALIDATION_ERROR',
          errors: compoundScopeResult.errors,
        },
        200,
        corsHeaders,
      );
    }

    const hasCompoundScope = Boolean(compoundScopeResult.scopeKey);
    const registrationScopeKey =
      compoundScopeResult.scopeKey ?? resolveRegistrationScopeKey(duplicatePolicy, idempotency_key);

    if (duplicatePolicy === 'block') {
      const blockedResponse = await checkPublicBlockPolicyDuplicate({
        supabase,
        eventId,
        email: attendee.email,
        corsHeaders,
      });
      if (blockedResponse) {
        return blockedResponse;
      }
    }

    const validationErrors = validatePublicResponses(fields, responses);

    const capacityResult = await validatePublicOptionCapacities({
      supabase,
      fields,
      responses,
      isNew: true,
      registrationId: null,
      corsHeaders,
    });

    if (!capacityResult.ok) {
      return capacityResult.response;
    }

    validationErrors.push(...capacityResult.errors);

    if (validationErrors.length > 0) {
      return jsonResponse(
        {
          success: false,
          error: 'Validation failed',
          error_code: 'VALIDATION_ERROR',
          errors: validationErrors,
        },
        200,
        corsHeaders,
      );
    }

    // Step 4: Insert or recover registration
    const resolution = await resolveOrCreatePublicRegistration({
      supabase,
      eventId,
      registrationScopeKey,
      attendee,
      idempotencyKey: idempotency_key,
      duplicatePolicy,
      hasCompoundScope,
      corsHeaders,
    });

    if (!resolution.ok) {
      return resolution.response;
    }

    const { registrationId, status, isNew, shouldWriteAnswers } = resolution;

    // Step 5 & 6: Write answers and update status if needed
    const persistFailure = await persistPublicRegistrationAnswers({
      supabase,
      registrationId,
      status,
      isNew,
      shouldWriteAnswers,
      fields,
      responses,
      corsHeaders,
    });

    if (persistFailure) {
      return persistFailure;
    }

    const response: SubmitPublicRegistrationSuccess = {
      success: true,
      registration_id: registrationId,
      status,
      is_new: isNew,
      message: isNew ? 'Registration submitted successfully' : 'Registration updated successfully',
    };

    return jsonResponse(response, 200, corsHeaders);
  } catch (error) {
    console.error('Unexpected error:', error);
    return jsonResponse(
      {
        success: false,
        error: 'An unexpected error occurred',
        error_code: 'INTERNAL_ERROR',
      },
      500,
      corsHeaders,
    );
  }
}
