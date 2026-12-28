import { RATE_LIMIT_PRESETS } from '@/shared/constants.ts';
import { useEdgeHook } from '@/shared/edge.ts';
import {
  errorResponse as sharedErrorResponse,
  successResponse as sharedSuccessResponse,
} from '@/shared/http.ts';
import {
  isSignedInMembersOnlyEvent,
  isSignedInMembersOnlyForm,
  resolveVerifiedMember,
} from '@/shared/memberAuth.ts';
import { createMemberLookupToken } from '@/shared/memberLookupToken.ts';
import { tryConvertRfidInput } from '@/shared/rfid.ts';
import { parseRequestBody } from '@/shared/validation.ts';

import {
  getEventBySlug,
  getExistingRegistrationState,
  getExistingSubmissionState,
  getFormBySlug,
  isEventNameLookupAllowed,
  isEventPublicOnly,
  isFormIdLookupAllowed,
  isFormNameLookupAllowed,
} from './existingStateHelpers.ts';
import {
  findUserByMemberId,
  findUserByNameOrNickname,
  normalizeName,
  toProfile,
} from './lookupHelpers.ts';
import {
  type EventLookupRow,
  type FormLookupRow,
  type MemberLookupRequest,
  type UserLookupRow,
  memberLookupRequestSchema,
} from './types.ts';

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.get('authorization');
  if (!authHeader || !authHeader.toLowerCase().startsWith('bearer ')) {
    return null;
  }
  const token = authHeader.slice(7).trim();
  return token.length > 0 ? token : null;
}

export async function handleMemberLookup(req: Request): Promise<Response> {
  // Step 1: Validation and Gates
  const guard = await useEdgeHook({
    req,
    functionName: 'member-lookup',
    method: 'POST',
    publicRateLimit: {
      scope: 'member-lookup',
      windowMs: RATE_LIMIT_PRESETS.memberLookup.windowMs,
      maxHits: RATE_LIMIT_PRESETS.memberLookup.maxHits,
    },
    requireCaptcha: true,
  });

  const corsHeaders = guard.corsHeaders;

  if (!guard.valid) {
    return guard.response;
  }

  try {
    const parsedBody = await parseRequestBody(req, memberLookupRequestSchema);
    if (!parsedBody.success) {
      return sharedErrorResponse(corsHeaders, 400, parsedBody.error, parsedBody.details);
    }

    const { memberId, name, eventSlug, formSlug }: MemberLookupRequest = parsedBody.data;

    // Prefer memberId if both are provided; otherwise use name
    const isIdLookup = Boolean(memberId?.trim());
    const isNameLookup = !isIdLookup && Boolean(name?.trim());
    const supabase = guard.client;

    // Preload event/form context when slugs are provided
    let eventData: EventLookupRow | null = null;
    let formData: FormLookupRow | null = null;

    if (eventSlug) {
      const eventResult = await getEventBySlug(supabase, eventSlug);
      if (eventResult.error) {
        return sharedErrorResponse(corsHeaders, 500, 'Failed to lookup event', eventResult.error);
      }

      eventData = eventResult.data;

      if (eventData && isEventPublicOnly(eventData)) {
        return sharedErrorResponse(
          corsHeaders,
          400,
          'Member registration is not allowed for this event',
          'member_registration_not_allowed',
        );
      }
    }

    if (formSlug) {
      const formResult = await getFormBySlug(supabase, formSlug);
      if (formResult.error) {
        return sharedErrorResponse(corsHeaders, 500, 'Failed to lookup form', formResult.error);
      }

      formData = formResult.data;
    }

    // Enforce signed-in verified-member lock when event/form is signed_in_members only
    const requiresSignedInMemberLock = Boolean(
      (eventData && isSignedInMembersOnlyEvent(eventData)) ||
      (formData && isSignedInMembersOnlyForm(formData)),
    );
    let lockedVerifiedMemberId: string | null = null;
    if (requiresSignedInMemberLock) {
      const memberAuth = await resolveVerifiedMember(req, supabase);
      if (!memberAuth.isVerifiedMember) {
        return sharedSuccessResponse(
          corsHeaders,
          { profile: null, existing_registration: null, existing_submission: null },
          200,
        );
      }
      lockedVerifiedMemberId = memberAuth.memberId;
    }

    // Enforce event/form name-lookup policy before running name search
    if (isNameLookup && eventSlug && (!eventData || !isEventNameLookupAllowed(eventData))) {
      return sharedSuccessResponse(
        corsHeaders,
        { profile: null, existing_registration: null, existing_submission: null },
        200,
      );
    }

    if (isNameLookup && formSlug && (!formData || !isFormNameLookupAllowed(formData))) {
      return sharedSuccessResponse(
        corsHeaders,
        { profile: null, existing_registration: null, existing_submission: null },
        200,
      );
    }

    const isFormIdLookupRestricted = Boolean(
      isIdLookup && formSlug && formData && !isFormIdLookupAllowed(formData),
    );
    let restrictedCallerEmail: string | null = null;
    if (isFormIdLookupRestricted) {
      const bearerToken = extractBearerToken(req);
      if (!bearerToken) {
        return sharedSuccessResponse(
          corsHeaders,
          { profile: null, existing_registration: null, existing_submission: null },
          200,
        );
      }
      const authUserResult = await supabase.auth.getUser(bearerToken);
      restrictedCallerEmail = authUserResult.data?.user?.email?.trim().toLowerCase() ?? null;
      if (!restrictedCallerEmail) {
        return sharedSuccessResponse(
          corsHeaders,
          { profile: null, existing_registration: null, existing_submission: null },
          200,
        );
      }
    }

    // Step 2: Member Lookup
    const searchValue = isIdLookup ? tryConvertRfidInput(memberId!.trim()) : name!.trim();
    let filteredData: UserLookupRow | null = null;

    if (isIdLookup) {
      filteredData = await findUserByMemberId(supabase, searchValue);

      // On name-only forms, allow ID lookup only when a signed-in member is auto-verifying their own profile
      if (isFormIdLookupRestricted && filteredData) {
        const memberEmail = filteredData.email?.trim().toLowerCase() ?? null;
        if (!memberEmail || restrictedCallerEmail !== memberEmail) {
          return sharedSuccessResponse(
            corsHeaders,
            { profile: null, existing_registration: null, existing_submission: null },
            200,
          );
        }
      }
    } else {
      const lookupResult = await findUserByNameOrNickname(supabase, normalizeName(searchValue));
      if (lookupResult.error) {
        console.error('Query error:', lookupResult.error);
        return sharedErrorResponse(corsHeaders, 500, 'Failed to lookup member', lookupResult.error);
      }
      filteredData = lookupResult.data;
    }

    if (
      lockedVerifiedMemberId &&
      filteredData &&
      filteredData.member_id !== lockedVerifiedMemberId
    ) {
      return sharedSuccessResponse(
        corsHeaders,
        { profile: null, existing_registration: null, existing_submission: null },
        200,
      );
    }

    const memberToken = filteredData
      ? await createMemberLookupToken(filteredData.member_id, eventSlug ?? null)
      : null;

    if (filteredData && !memberToken) {
      return sharedErrorResponse(corsHeaders, 500, 'Failed to issue member lookup token');
    }

    const profile = toProfile(filteredData, memberToken);

    if (!profile || !filteredData || (!eventSlug && !formSlug)) {
      return sharedSuccessResponse(
        corsHeaders,
        { profile, existing_registration: null, existing_submission: null },
        200,
      );
    }

    // Step 3: Existing Form Submission or Event Registration Lookup
    if (formSlug) {
      if (!formData) {
        return sharedSuccessResponse(
          corsHeaders,
          { profile, existing_registration: null, existing_submission: null },
          200,
        );
      }

      const submissionResult = await getExistingSubmissionState(
        supabase,
        formData.id,
        filteredData.id,
        formData.duplicate_policy,
      );

      if (submissionResult.error) {
        return sharedErrorResponse(
          corsHeaders,
          500,
          'Failed to lookup existing form submission',
          submissionResult.error.replace('submission_lookup:', ''),
        );
      }

      return sharedSuccessResponse(
        corsHeaders,
        {
          profile,
          existing_registration: null,
          existing_submission: submissionResult.data,
        },
        200,
      );
    }

    if (!eventData) {
      return sharedSuccessResponse(
        corsHeaders,
        { profile, existing_registration: null, existing_submission: null },
        200,
      );
    }

    const registrationResult = await getExistingRegistrationState(
      supabase,
      eventData.id,
      filteredData.id,
      eventData.duplicate_policy,
    );

    if (registrationResult.error) {
      if (registrationResult.error.startsWith('registration_lookup:')) {
        return sharedErrorResponse(
          corsHeaders,
          500,
          'Failed to lookup existing registration',
          registrationResult.error.replace('registration_lookup:', ''),
        );
      }

      return sharedErrorResponse(
        corsHeaders,
        500,
        'Failed to load registration answers',
        registrationResult.error.replace('answers_lookup:', ''),
      );
    }

    return sharedSuccessResponse(
      corsHeaders,
      {
        profile,
        existing_registration: registrationResult.data,
        existing_submission: null,
      },
      200,
    );
  } catch (error) {
    console.error('Unexpected error:', error);
    return sharedErrorResponse(corsHeaders, 500, 'Internal server error');
  }
}
