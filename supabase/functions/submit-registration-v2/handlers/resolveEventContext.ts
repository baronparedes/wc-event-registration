import type { HandlerResult, SupabaseClient } from '@/shared/handler.ts';
import { isSignedInMembersOnlyEvent, resolveVerifiedMember } from '@/shared/memberAuth.ts';
import { isRegistrationOpenNow } from '@/shared/registrationAvailability.ts';
import type { EventFieldWithValidation } from '@/shared/validation.ts';
import { normalizePrimaryRoleValue } from '@/shared/validation.ts';

interface EventRow {
  id: string;
  duplicate_policy: string;
  registration_mode: 'open' | 'closed';
  registration_opens_at: string | null;
  registration_closes_at: string | null;
  allow_public_registrations?: boolean;
  require_id_lookup?: boolean;
  metadata?: unknown;
}

interface UserRow {
  id: string;
  role: string;
}

interface EventFieldRow {
  id: string;
  field_key: string;
  label: string;
  field_type: string;
  applicability: string;
  is_required: boolean;
  options: unknown;
  validation_rules: unknown;
}

export interface EventContext {
  event: EventRow;
  user: UserRow;
  fields: EventFieldWithValidation[];
  primaryRole: string | null;
}

export async function resolveEventContext(
  supabase: SupabaseClient,
  eventSlug: string,
  memberId: string,
  req?: Request,
): Promise<HandlerResult<EventContext>> {
  const [eventResult, userResult] = await Promise.all([
    supabase
      .from('events')
      .select(
        'id, duplicate_policy, registration_mode, registration_opens_at, registration_closes_at, allow_public_registrations, require_id_lookup, metadata',
      )
      .eq('slug', eventSlug)
      .eq('status', 'published')
      .maybeSingle(),
    supabase.from('users').select('id, role').eq('member_id', memberId).maybeSingle<UserRow>(),
  ]);

  if (eventResult.error) {
    return {
      ok: false,
      errorCode: 'EVENT_LOOKUP_FAILED',
      message: 'Failed to process registration',
      httpStatus: 500,
    };
  }

  if (!eventResult.data) {
    return { ok: false, errorCode: 'EVENT_NOT_FOUND', message: 'Event not found', httpStatus: 200 };
  }

  if (!isRegistrationOpenNow(eventResult.data as EventRow)) {
    return {
      ok: false,
      errorCode: 'REGISTRATION_CLOSED',
      message: 'Registration is currently closed for this event',
      httpStatus: 200,
    };
  }

  const eventData = eventResult.data as EventRow;
  const eventMetadata = (eventData.metadata ?? {}) as Record<string, unknown>;
  const publicAccess = eventMetadata.public_registration_access;
  const isPublicOnly =
    publicAccess === 'public' ||
    (!publicAccess &&
      eventData.allow_public_registrations &&
      eventData.require_id_lookup === false);

  if (isPublicOnly) {
    return {
      ok: false,
      errorCode: 'MEMBER_REGISTRATION_NOT_ALLOWED',
      message: 'Member registration is not allowed for this event',
      httpStatus: 200,
    };
  }

  if (isSignedInMembersOnlyEvent(eventData)) {
    if (!req) {
      return {
        ok: false,
        errorCode: 'MEMBER_AUTH_REQUIRED',
        message: 'You must be signed in as a verified member to register for this event',
        httpStatus: 403,
      };
    }

    const memberAuth = await resolveVerifiedMember(req, supabase);
    if (!memberAuth.isVerifiedMember) {
      return {
        ok: false,
        errorCode: 'MEMBER_AUTH_REQUIRED',
        message: 'You must be signed in as a verified member to register for this event',
        httpStatus: 403,
      };
    }

    if (memberId !== memberAuth.memberId) {
      return {
        ok: false,
        errorCode: 'MEMBER_IDENTITY_MISMATCH',
        message: 'You can only register using your own signed-in member profile',
        httpStatus: 403,
      };
    }
  }

  if (userResult.error) {
    return {
      ok: false,
      errorCode: 'USER_LOOKUP_FAILED',
      message: 'Failed to process registration',
      httpStatus: 500,
    };
  }

  if (!userResult.data) {
    return {
      ok: false,
      errorCode: 'MEMBER_NOT_FOUND',
      message: 'Member not found',
      httpStatus: 200,
    };
  }

  const { data: eventFieldsData, error: fieldsError } = await supabase
    .from('event_fields')
    .select(
      'id, field_key, label, field_type, applicability, is_required, options, validation_rules',
    )
    .eq('event_id', eventResult.data.id)
    .eq('is_active', true)
    .in('applicability', ['members', 'both']);

  if (fieldsError) {
    return {
      ok: false,
      errorCode: 'FIELDS_LOOKUP_FAILED',
      message: 'Failed to process registration',
      httpStatus: 500,
    };
  }

  const fields: EventFieldWithValidation[] = (eventFieldsData ?? []).map(
    (field: EventFieldRow) => ({
      id: field.id,
      field_key: field.field_key,
      label: field.label,
      field_type: field.field_type,
      is_required: field.is_required,
      options: Array.isArray(field.options) ? field.options : [],
      validation_rules: (field.validation_rules ?? {}) as Record<string, unknown>,
    }),
  );

  return {
    ok: true,
    data: {
      event: eventResult.data as EventRow,
      user: userResult.data,
      fields,
      primaryRole: normalizePrimaryRoleValue(userResult.data.role),
    },
  };
}
