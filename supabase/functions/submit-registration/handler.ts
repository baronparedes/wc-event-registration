import { RATE_LIMIT_PRESETS } from '@/shared/constants.ts';
import { useEdgeHook } from '@/shared/edge.ts';
import { isRegistrationOpenNow } from '@/shared/registrationAvailability.ts';
import { resolveCompoundScopeKey, selectUniquenessComponentFields } from '@/shared/uniqueness.ts';
import { type EventFieldWithValidation, parseRequestBody } from '@/shared/validation.ts';

import {
  checkBlockPolicyDuplicate,
  persistRegistrationAnswers,
  resolveOrCreateRegistration,
} from './persistenceHelpers.ts';
import { type EventFieldRow, type UserLookupRow, jsonResponse } from './types.ts';
import {
  type SubmitRegistrationRequest,
  resolveRegistrationScopeKey,
  submitRegistrationRequestSchema,
} from './utils.ts';
import {
  extractMemberRole,
  validateMemberOptionCapacities,
  validateMemberResponses,
} from './validationHelpers.ts';

export async function handleSubmitRegistration(req: Request): Promise<Response> {
  const guard = await useEdgeHook({
    req,
    functionName: 'submit-registration',
    method: 'POST',
    publicRateLimit: {
      scope: 'submit-registration',
      windowMs: RATE_LIMIT_PRESETS.submitRegistration.windowMs,
      maxHits: RATE_LIMIT_PRESETS.submitRegistration.maxHits,
    },
  });

  const corsHeaders = guard.corsHeaders;

  if (!guard.valid) {
    return guard.response;
  }

  try {
    const parsedBody = await parseRequestBody(req, submitRegistrationRequestSchema);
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

    const { event_slug, member_id, responses, idempotency_key }: SubmitRegistrationRequest =
      parsedBody.data;

    // Create authenticated client with service role
    const supabase = guard.client;

    // Step 1: Look up event by slug
    const { data: eventData, error: eventError } = await supabase
      .from('events')
      .select(
        'id, duplicate_policy, registration_mode, registration_opens_at, registration_closes_at, allow_public_registrations, require_id_lookup, metadata',
      )
      .eq('slug', event_slug)
      .eq('status', 'published')
      .maybeSingle();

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

    const eventMetadata = (eventData.metadata ?? {}) as Record<string, unknown>;
    const publicAccess = eventMetadata.public_registration_access;
    const isPublicOnly =
      publicAccess === 'public' ||
      (!publicAccess &&
        eventData.allow_public_registrations &&
        eventData.require_id_lookup === false);

    if (isPublicOnly) {
      return jsonResponse(
        {
          success: false,
          error: 'Member registration is not allowed for this event',
          error_code: 'MEMBER_REGISTRATION_NOT_ALLOWED',
        },
        200,
        corsHeaders,
      );
    }

    // Step 2: Look up user by member_id
    const { data: userData, error: userError } = await supabase
      .from('users')
      .select('id, role')
      .eq('member_id', member_id)
      .maybeSingle<UserLookupRow>();

    if (userError) {
      console.error('User lookup error:', userError);
      return jsonResponse(
        {
          success: false,
          error: 'Failed to process registration',
          error_code: 'USER_LOOKUP_FAILED',
        },
        500,
        corsHeaders,
      );
    }

    if (!userData) {
      return jsonResponse(
        {
          success: false,
          error: 'Member not found',
          error_code: 'MEMBER_NOT_FOUND',
        },
        200,
        corsHeaders,
      );
    }

    const userId = userData.id;
    const memberRole = extractMemberRole(userData.role);
    const eventId = eventData.id;
    const duplicatePolicy = eventData.duplicate_policy;

    const { data: eventFieldsData, error: fieldsError } = await supabase
      .from('event_fields')
      .select(
        'id, field_key, label, field_type, applicability, is_required, options, validation_rules',
      )
      .eq('event_id', eventId)
      .eq('is_active', true)
      .in('applicability', ['members', 'both']);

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

    const eventFields: EventFieldWithValidation[] = (eventFieldsData || []).map(
      (field: EventFieldRow) => ({
        id: field.id,
        field_key: field.field_key,
        label: field.label,
        field_type: field.field_type,
        is_required: field.is_required,
        options: Array.isArray(field.options) ? field.options : [],
        validation_rules: field.validation_rules || {},
      }),
    );

    const uniquenessFields = selectUniquenessComponentFields(eventFieldsData || []);
    const compoundScopeResult = resolveCompoundScopeKey(responses, uniquenessFields);
    if (compoundScopeResult.errors.length > 0) {
      return jsonResponse(
        {
          success: false,
          error: 'Validation failed',
          error_code: 'VALIDATION_FAILED',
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
      const blockedResponse = await checkBlockPolicyDuplicate({
        supabase,
        eventId,
        userId,
        corsHeaders,
      });
      if (blockedResponse) {
        return blockedResponse;
      }
    }

    // Step 3: Insert registration first, then recover from unique conflicts.
    const resolution = await resolveOrCreateRegistration({
      supabase,
      eventId,
      userId,
      registrationScopeKey,
      idempotencyKey: idempotency_key,
      duplicatePolicy,
      hasCompoundScope,
      corsHeaders,
    });

    if (!resolution.ok) {
      return resolution.response;
    }

    const { registrationId, status, isNew, shouldWriteAnswers } = resolution;

    if (!shouldWriteAnswers) {
      return jsonResponse(
        {
          success: true,
          registration_id: registrationId,
          status,
          is_new: isNew,
          message:
            status === 'updated'
              ? 'Registration updated successfully'
              : 'Registration submitted successfully',
        },
        200,
        corsHeaders,
      );
    }

    // Step 4: Validate all response values and option slot capacities
    const validationErrors = validateMemberResponses(eventFields, responses);

    const capacityResult = await validateMemberOptionCapacities({
      supabase,
      eventFields,
      responses,
      isNew,
      registrationId,
      memberRole,
      corsHeaders,
    });

    if (!capacityResult.ok) {
      return capacityResult.response;
    }

    validationErrors.push(...capacityResult.errors);

    if (validationErrors.length > 0) {
      console.warn('Registration validation failed:', validationErrors);
      return jsonResponse(
        {
          success: false,
          error: 'Validation failed',
          error_code: 'VALIDATION_FAILED',
          errors: validationErrors,
        },
        200,
        corsHeaders,
      );
    }

    // Step 5 & 6: Replace/insert registration answers
    const answersFailure = await persistRegistrationAnswers({
      supabase,
      registrationId,
      isNew,
      eventFields,
      responses,
      corsHeaders,
    });

    if (answersFailure) {
      return answersFailure;
    }

    return jsonResponse(
      {
        success: true,
        registration_id: registrationId,
        status,
        is_new: isNew,
        message: isNew
          ? 'Registration submitted successfully'
          : 'Registration updated successfully',
      },
      200,
      corsHeaders,
    );
  } catch (error) {
    console.error('Unexpected error:', error);

    return jsonResponse(
      {
        success: false,
        error: 'Failed to process registration',
        error_code: 'INTERNAL_ERROR',
      },
      500,
      corsHeaders,
    );
  }
}
