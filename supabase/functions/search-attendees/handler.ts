import { RATE_LIMIT_PRESETS } from '@/shared/constants.ts';
import { useEdgeHook } from '@/shared/edge.ts';
import { errorResponse, jsonResponse } from '@/shared/http.ts';

import {
  assembleAttendeeSearchResults,
  isMissingPublicRegistrationColumnError,
  matchesDirectUserSearch,
  matchesNicknameLastNameAggregate,
  matchesUserNicknameLastNameAggregate,
  normalizeSearchText,
  uniqueById,
} from './matchingHelpers.ts';
import {
  type AttendanceAnswerRow,
  type CheckInRow,
  type PublicAttendanceAnswerRow,
  type PublicRegistrationAnswerRow,
  type PublicRegistrationSearchRow,
  type RegistrationAnswerRow,
  type RegistrationSearchRow,
  type SearchAttendeesRequest,
  searchAttendeesRequestSchema,
} from './types.ts';

export async function handleSearchAttendees(req: Request): Promise<Response> {
  const guard = await useEdgeHook({
    req,
    functionName: 'search-attendees',
    method: 'POST',
    requireAdmin: true,
    rateLimit: {
      scope: 'search-attendees',
      windowMs: RATE_LIMIT_PRESETS.searchAttendees.windowMs,
      maxHits: RATE_LIMIT_PRESETS.searchAttendees.maxHits,
    },
    schema: searchAttendeesRequestSchema,
  });

  const corsHeaders = guard.corsHeaders;
  const requestId = guard.requestId;

  if (!guard.valid) {
    return guard.response;
  }

  try {
    const { event_id, search_token }: SearchAttendeesRequest = guard.data;
    const adminClient = guard.client;

    const { data: settings, error: settingsError } = await adminClient
      .from('attendance_settings')
      .select('attendance_enabled')
      .eq('event_id', event_id)
      .maybeSingle();

    if (settingsError) {
      return errorResponse(corsHeaders, 500, 'Failed to load attendance settings', undefined, {
        error_code: 'SETTINGS_LOOKUP_FAILED',
      });
    }

    if (!settings?.attendance_enabled) {
      return jsonResponse(
        corsHeaders,
        {
          success: false,
          error: 'Attendance tracking is disabled for this event.',
          error_code: 'ATTENDANCE_DISABLED',
        },
        400,
      );
    }

    const normalizedToken = search_token.trim();
    const normalizedTokenForAggregate = normalizeSearchText(search_token);
    const tokenPattern = `%${normalizedToken}%`;
    const aggregateSeedToken = normalizedTokenForAggregate.split(' ').find(Boolean) ?? '';

    const registrationsQuery = adminClient
      .from('registrations')
      .select(
        'id, user_id, status, submitted_at, users!inner(id, avatar_object_key, member_id, last_name, full_name, email, role, category, nickname)',
      )
      .eq('event_id', event_id)
      .neq('status', 'cancelled')
      .or(
        normalizedTokenForAggregate.includes(' ')
          ? `member_id.ilike.${tokenPattern},full_name.ilike.${tokenPattern},last_name.ilike.${tokenPattern},email.ilike.${tokenPattern},full_name.ilike.%${aggregateSeedToken}%,last_name.ilike.%${aggregateSeedToken}%`
          : `member_id.ilike.${tokenPattern},full_name.ilike.${tokenPattern},last_name.ilike.${tokenPattern},email.ilike.${tokenPattern}`,
        { foreignTable: 'users' },
      )
      .limit(100);

    const publicSearchResult = await adminClient
      .from('public_registrations')
      .select('id, first_name, last_name, nickname, email, status, submitted_at')
      .eq('event_id', event_id)
      .neq('status', 'cancelled')
      .or(
        normalizedTokenForAggregate.includes(' ')
          ? `first_name.ilike.${tokenPattern},last_name.ilike.${tokenPattern},nickname.ilike.${tokenPattern},email.ilike.${tokenPattern},nickname.ilike.%${aggregateSeedToken}%,last_name.ilike.%${aggregateSeedToken}%`
          : `first_name.ilike.${tokenPattern},last_name.ilike.${tokenPattern},nickname.ilike.${tokenPattern},email.ilike.${tokenPattern}`,
      )
      .limit(100);

    const [registrationsResult, publicSearchQueryResult] = await Promise.all([
      registrationsQuery,
      publicSearchResult,
    ]);

    if (registrationsResult.error || publicSearchQueryResult.error) {
      return errorResponse(corsHeaders, 500, 'Failed to search registrations', undefined, {
        error_code: 'REGISTRATION_SEARCH_FAILED',
      });
    }

    const registrationRows = (registrationsResult.data ?? []) as RegistrationSearchRow[];
    const filteredRegistrationRows = registrationRows.filter((registration) => {
      const user = registration.users;
      return (
        matchesDirectUserSearch(user, normalizedTokenForAggregate) ||
        matchesUserNicknameLastNameAggregate(user, normalizedTokenForAggregate)
      );
    });
    const publicSearchRows = (publicSearchQueryResult.data ?? []) as PublicRegistrationSearchRow[];
    const nicknameAggregateRows = publicSearchRows.filter((registration) =>
      matchesNicknameLastNameAggregate(registration, normalizedTokenForAggregate),
    );
    const publicRegistrationRows = uniqueById([...publicSearchRows, ...nicknameAggregateRows]);

    if (filteredRegistrationRows.length === 0 && publicRegistrationRows.length === 0) {
      return jsonResponse(corsHeaders, { success: true, results: [] }, 200);
    }

    const registrationIds = filteredRegistrationRows.map((registration) => registration.id);
    const publicRegistrationIds = publicRegistrationRows.map((registration) => registration.id);
    const allRegistrationRefIds = Array.from(
      new Set([...registrationIds, ...publicRegistrationIds]),
    );

    const [
      checkInsResult,
      publicCheckInsResult,
      attendanceAnswersResult,
      publicAttendanceAnswersResult,
      registrationAnswersResult,
      publicRegistrationAnswersResult,
    ] = await Promise.all([
      allRegistrationRefIds.length > 0
        ? adminClient
            .from('attendance_check_ins')
            .select('registration_id, first_checked_in_at')
            .eq('event_id', event_id)
            .in('registration_id', allRegistrationRefIds)
        : Promise.resolve({ data: [], error: null }),
      publicRegistrationIds.length > 0
        ? adminClient
            .from('attendance_check_ins')
            .select('public_registration_id, first_checked_in_at')
            .eq('event_id', event_id)
            .in('public_registration_id', publicRegistrationIds)
        : Promise.resolve({ data: [], error: null }),
      registrationIds.length > 0
        ? adminClient
            .from('attendance_answers')
            .select(
              'registration_id, attendance_field_id, answer_text, answer_number, attendance_fields!inner(id, field_type, field_key, label, display_order)',
            )
            .in('registration_id', registrationIds)
        : Promise.resolve({ data: [], error: null }),
      publicRegistrationIds.length > 0
        ? adminClient
            .from('public_attendance_answers')
            .select(
              'public_registration_id, attendance_field_id, answer_text, answer_number, attendance_fields!inner(id, field_type, field_key, label, display_order)',
            )
            .in('public_registration_id', publicRegistrationIds)
        : Promise.resolve({ data: [], error: null }),
      registrationIds.length > 0
        ? adminClient
            .from('registration_answers')
            .select(
              'registration_id, event_field_id, answer_text, answer_number, answer_boolean, answer_date, answer_json, event_fields!inner(id, field_type, field_key, label, display_order)',
            )
            .in('registration_id', registrationIds)
        : Promise.resolve({ data: [], error: null }),
      publicRegistrationIds.length > 0
        ? adminClient
            .from('public_registration_answers')
            .select(
              'public_registration_id, event_field_id, answer_text, answer_number, answer_boolean, answer_date, answer_json, event_fields!inner(id, field_type, field_key, label, display_order)',
            )
            .in('public_registration_id', publicRegistrationIds)
        : Promise.resolve({ data: [], error: null }),
    ]);

    const publicCheckInLookupError =
      publicCheckInsResult.error &&
      !isMissingPublicRegistrationColumnError(publicCheckInsResult.error)
        ? publicCheckInsResult.error
        : null;

    if (
      checkInsResult.error ||
      publicCheckInLookupError ||
      attendanceAnswersResult.error ||
      publicAttendanceAnswersResult.error ||
      registrationAnswersResult.error ||
      publicRegistrationAnswersResult.error
    ) {
      return errorResponse(corsHeaders, 500, 'Failed to load attendee details', undefined, {
        error_code: 'ATTENDEE_DETAILS_LOOKUP_FAILED',
      });
    }

    const results = assembleAttendeeSearchResults({
      filteredRegistrationRows,
      publicRegistrationRows,
      registeredIdSet: new Set(registrationIds),
      publicIdSet: new Set(publicRegistrationIds),
      checkIns: (checkInsResult.data ?? []) as CheckInRow[],
      publicCheckIns:
        publicCheckInsResult.error &&
        isMissingPublicRegistrationColumnError(publicCheckInsResult.error)
          ? ([] as CheckInRow[])
          : ((publicCheckInsResult.data ?? []) as CheckInRow[]),
      attendanceAnswers: (attendanceAnswersResult.data ?? []) as AttendanceAnswerRow[],
      publicAttendanceAnswers: (publicAttendanceAnswersResult.data ??
        []) as PublicAttendanceAnswerRow[],
      registrationAnswers: (registrationAnswersResult.data ?? []) as RegistrationAnswerRow[],
      publicRegistrationAnswers: (publicRegistrationAnswersResult.data ??
        []) as PublicRegistrationAnswerRow[],
    });

    return jsonResponse(corsHeaders, { success: true, results }, 200);
  } catch (error) {
    console.error('[search-attendees] unexpected error', {
      requestId,
      error: error instanceof Error ? error.message : String(error),
    });

    return errorResponse(corsHeaders, 500, 'Internal server error');
  }
}
