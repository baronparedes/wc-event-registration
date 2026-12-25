import type { AttendanceSavedView } from '@/lib/domain/attendance-views';
import {
  createEdgeFunctionCaller,
  createEdgeFunctionTextCaller,
  supabase,
} from '@/lib/infrastructure';

import type { BulkUpsertAttendanceAnswersInput, UpdateAttendanceSettingsInput } from './schemas';
import { normalizeAttendanceTimeslots } from './transforms';
import type {
  AttendanceAnswerTable,
  AttendanceAnswerTargetColumn,
  AttendanceAnswerUpsertRow,
  AttendanceCheckInRow,
  AttendancePublicRegistrationProfileRow,
  AttendanceRegistrationUserRow,
  AttendanceSettings,
  AttendanceSlotRecordRow,
  AttendanceUserProfileRow,
  AttendeeSearchResult,
  BulkUpsertAttendanceAnswersResponse,
  CheckInAttendeeError,
  CheckInAttendeeInput,
  CheckInAttendeeResponse,
  CheckInAttendeeSuccess,
  CheckInResult,
  DeleteSavedViewError,
  DeleteSavedViewSuccess,
  ExportUnregisteredMembersCsvInput,
  ListAttendeesError,
  ListAttendeesInput,
  ListAttendeesSuccess,
  SearchAttendeesError,
  SearchAttendeesInput,
  SearchAttendeesSuccess,
  UnregisteredMembersError,
  UnregisteredMembersReportInput,
  UnregisteredMembersSuccess,
  UpdateAttendanceSettingsError,
  UpdateAttendanceSettingsSuccess,
  UpsertSavedViewError,
  UpsertSavedViewPayload,
  UpsertSavedViewSuccess,
} from './types';

export type {
  AttendanceAnswerTable,
  AttendanceAnswerTargetColumn,
  AttendanceAnswerUpsertRow,
  AttendanceCheckInRow,
  AttendancePublicRegistrationProfileRow,
  AttendanceRegistrationUserRow,
  AttendanceSlotRecordRow,
  AttendanceUserProfileRow,
  BulkUpsertAttendanceAnswersResponse,
  CheckInAttendeeError,
  CheckInAttendeeResponse,
  CheckInAttendeeSuccess,
  UnregisteredMembersSuccess,
  UpsertSavedViewPayload,
};

// ============================================================================
// Direct Supabase Table Queries & Mutations
// ============================================================================

export async function deleteAttendanceAnswers(
  targetTable: AttendanceAnswerTable,
  targetColumn: AttendanceAnswerTargetColumn,
  targetId: string,
  attendanceFieldIds: string[],
): Promise<void> {
  const { error: deleteError } = await supabase
    .from(targetTable)
    .delete()
    .eq(targetColumn, targetId)
    .in('attendance_field_id', attendanceFieldIds);

  if (deleteError) throw deleteError;
}

export async function upsertAttendanceAnswers(
  targetTable: AttendanceAnswerTable,
  rows: AttendanceAnswerUpsertRow[],
  onConflict: string,
): Promise<void> {
  const { error } = await supabase.from(targetTable).upsert(rows, {
    onConflict,
    ignoreDuplicates: false,
  });

  if (error) throw error;
}

export async function fetchAttendanceSlotRecords(
  eventId: string,
): Promise<AttendanceSlotRecordRow[] | null> {
  const { data: slotRecords, error: slotRecordsError } = await supabase
    .from('attendance_slot_records')
    .select('check_in_id, slot, recorded_at')
    .eq('event_id', eventId)
    .order('recorded_at', { ascending: true });

  if (slotRecordsError) throw slotRecordsError;
  return slotRecords as AttendanceSlotRecordRow[] | null;
}

export async function fetchAttendanceCheckInsByIds(
  checkInIds: string[],
): Promise<AttendanceCheckInRow[]> {
  const { data: checkIns, error: checkInsError } = await supabase
    .from('attendance_check_ins')
    .select('id, attendee_kind, registration_id, public_registration_id, first_checked_in_at')
    .in('id', checkInIds);

  if (checkInsError) throw checkInsError;
  return (checkIns ?? []) as AttendanceCheckInRow[];
}

export async function fetchAttendanceRegistrationUsers(
  registrationIds: string[],
): Promise<AttendanceRegistrationUserRow[]> {
  const { data, error } = await supabase
    .from('registrations')
    .select('id, user_id')
    .in('id', registrationIds);

  if (error) throw error;
  return (data ?? []) as AttendanceRegistrationUserRow[];
}

export async function fetchAttendanceUserProfiles(
  userIds: string[],
): Promise<AttendanceUserProfileRow[]> {
  const { data, error } = await supabase
    .from('users')
    .select('id, member_id, full_name, email')
    .in('id', userIds);

  if (error) throw error;
  return (data ?? []) as AttendanceUserProfileRow[];
}

export async function fetchAttendancePublicRegistrationProfiles(
  publicRegistrationIds: string[],
): Promise<AttendancePublicRegistrationProfileRow[]> {
  const { data, error } = await supabase
    .from('public_registrations')
    .select('id, first_name, last_name, email')
    .in('id', publicRegistrationIds);

  if (error) throw error;
  return (data ?? []) as AttendancePublicRegistrationProfileRow[];
}

export async function fetchAttendanceSavedView(viewId: string): Promise<AttendanceSavedView> {
  const { data, error } = await supabase
    .from('attendance_saved_views')
    .select('*')
    .eq('id', viewId)
    .single();

  if (error) throw error;
  return data as AttendanceSavedView;
}

export async function fetchAttendanceSavedViews(eventId: string): Promise<AttendanceSavedView[]> {
  const { data, error } = await supabase
    .from('attendance_saved_views')
    .select('*')
    .eq('event_id', eventId)
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true });

  if (error) throw error;
  return (data || []) as AttendanceSavedView[];
}

export async function fetchAttendanceSettings(eventId: string): Promise<AttendanceSettings | null> {
  const { data, error } = await supabase
    .from('attendance_settings')
    .select(
      'event_id, attendance_enabled, timeslot_enabled, enforce_check_in_event_window, timeslots, updated_at',
    )
    .eq('event_id', eventId)
    .maybeSingle();

  if (error) throw error;
  return data as AttendanceSettings | null;
}

// ============================================================================
// Edge Function Operations
// ============================================================================

export async function bulkUpsertAttendanceAnswers(
  input: BulkUpsertAttendanceAnswersInput,
): Promise<BulkUpsertAttendanceAnswersResponse> {
  const caller = createEdgeFunctionCaller<
    BulkUpsertAttendanceAnswersInput,
    BulkUpsertAttendanceAnswersResponse
  >('bulk-upsert-attendance-answers');
  return caller(input);
}

export async function checkInAttendeeRaw(
  payload: CheckInAttendeeInput,
): Promise<CheckInAttendeeResponse> {
  const caller = createEdgeFunctionCaller<CheckInAttendeeInput, CheckInAttendeeResponse>(
    'check-in-attendee',
  );
  return caller(payload);
}

export async function checkInAttendee(payload: CheckInAttendeeInput): Promise<CheckInResult> {
  const response = await checkInAttendeeRaw(payload);
  if (!response.success) {
    throw new Error(response.error || 'Failed to check in attendee.');
  }
  return response.result;
}

export async function deleteAttendanceSavedView(id: string): Promise<void> {
  const caller = createEdgeFunctionCaller<
    { id: string },
    DeleteSavedViewSuccess | DeleteSavedViewError
  >('delete-attendance-saved-view');
  const response = await caller({ id });
  if (!response.success) {
    throw new Error(response.error || 'Failed to delete view.');
  }
}

export async function updateAttendanceSettings(
  payload: UpdateAttendanceSettingsInput,
): Promise<AttendanceSettings> {
  const caller = createEdgeFunctionCaller<
    UpdateAttendanceSettingsInput,
    UpdateAttendanceSettingsSuccess | UpdateAttendanceSettingsError
  >('update-attendance-settings');
  const response = await caller(payload);
  if (!response.success) {
    throw new Error(response.error || 'Failed to update attendance settings.');
  }
  return {
    ...response.settings,
    timeslots: normalizeAttendanceTimeslots(response.settings.timeslots),
  };
}

export async function upsertAttendanceSavedView(
  payload: UpsertSavedViewPayload,
): Promise<AttendanceSavedView> {
  const caller = createEdgeFunctionCaller<
    UpsertSavedViewPayload,
    UpsertSavedViewSuccess | UpsertSavedViewError
  >('upsert-attendance-saved-view');
  const response = await caller(payload);
  if (!response.success) {
    throw new Error(response.error || 'Failed to save view.');
  }
  return response;
}

export async function fetchUnregisteredMembersReport(
  input: UnregisteredMembersReportInput,
): Promise<UnregisteredMembersSuccess> {
  const caller = createEdgeFunctionCaller<
    UnregisteredMembersReportInput,
    UnregisteredMembersSuccess | UnregisteredMembersError
  >('list-unregistered-members');
  const response = await caller(input);
  if (!response.success) {
    throw new Error(response.error || 'Failed to load unregistered members report.');
  }
  return response;
}

export async function fetchEventAttendees(eventId: string): Promise<AttendeeSearchResult[]> {
  const caller = createEdgeFunctionCaller<
    ListAttendeesInput,
    ListAttendeesSuccess | ListAttendeesError
  >('list-attendees-v2');
  const response = await caller({ event_id: eventId });
  if (!response.success) {
    throw new Error(response.error || 'Failed to load attendee list.');
  }
  return response.results;
}

export async function searchAttendees(
  input: SearchAttendeesInput,
): Promise<AttendeeSearchResult[]> {
  const caller = createEdgeFunctionCaller<
    SearchAttendeesInput,
    SearchAttendeesSuccess | SearchAttendeesError
  >('search-attendees');
  const response = await caller(input);
  if (!response.success) {
    throw new Error(response.error || 'Failed to search attendees.');
  }
  return response.results;
}

export async function downloadAttendanceCsv(eventId: string) {
  const caller = createEdgeFunctionTextCaller<{ event_id: string }>('download-attendance-csv');
  return caller({ event_id: eventId });
}

export async function exportAttendanceCsv(eventId: string) {
  const caller = createEdgeFunctionTextCaller<{ event_id: string }>('export-attendance-csv');
  return caller({ event_id: eventId });
}

export async function exportUnregisteredMembersCsv(eventId: string) {
  const caller = createEdgeFunctionTextCaller<ExportUnregisteredMembersCsvInput>(
    'export-unregistered-members-csv',
  );
  return caller({ event_id: eventId });
}
