import type { AttendanceFieldType } from '@/lib/domain/attendance-fields';
import type { AttendanceSavedView } from '@/lib/domain/attendance-views';
import type { EventFieldType } from '@/lib/domain/event-fields';

export type AttendeeKind = 'registered' | 'public';

export type CheckInStatus = 'checked_in' | 'already_checked_in' | 'rejected';

export type AttendanceTimeslotConfig = {
  slot_at: string;
  opens_at: string | null;
  closes_at: string | null;
};

export type AttendanceSettings = {
  event_id: string;
  attendance_enabled: boolean;
  timeslot_enabled: boolean;
  enforce_check_in_event_window: boolean;
  timeslots: AttendanceTimeslotConfig[];
  updated_at: string;
};

export type CheckInResult = {
  success: boolean;
  status: CheckInStatus;
  official_check_in_time: string | null;
  attendee_kind: AttendeeKind;
  message: string;
};

export type AttendanceCheckInRealtimeEvent = {
  check_in_id: string | null;
  event_id: string;
  attendee_kind: AttendeeKind;
  registration_id: string | null;
  public_registration_id: string | null;
  first_checked_in_at: string;
};

export type AttendanceSlotPayload = {
  slot: string;
};

export type TimeslotAttendanceRecord = {
  event_id: string;
  attendee_ref: string;
  slot: string;
  recorded_at: string;
};

export type AttendanceSlotAttendee = {
  check_in_id: string;
  attendee_kind: 'registered' | 'public';
  registration_id: string | null;
  public_registration_id: string | null;
  full_name: string;
  member_id: string | null;
  email: string | null;
  official_check_in_time: string | null;
  recorded_at: string;
};

export type AttendanceSlotSummary = {
  slot: string;
  count: number;
  attendees: AttendanceSlotAttendee[];
};

export type AttendanceAnswer = {
  id: string;
  registration_id: string | null;
  public_registration_id: string | null;
  attendance_field_id: string;
  answer_text: string | null;
  answer_number: number | null;
  created_at: string;
  updated_at: string;
};

export type RegistrantAttendanceRow = {
  attendee_kind: 'registered' | 'public';
  registration_id: string | null;
  public_registration_id: string | null;
  member_id: string | null;
  nickname: string;
  last_name: string;
  full_name: string;
  email: string | null;
  phone?: string | null;
  role?: string | null;
  category?: string | null;
  check_in_status?: 'checked_in' | 'not_checked_in';
  answers: AttendanceAnswer[];
};

export type AttendanceAnswerSummary = {
  attendance_field_id: string;
  field_type: AttendanceFieldType;
  field_key: string;
  label: string;
  answer_text: string | null;
  answer_number: number | null;
};

export type RegistrationAnswerSummary = {
  event_field_id: string;
  field_type: EventFieldType;
  field_key: string;
  label: string;
  answer_text: string | null;
  answer_number: number | null;
};

export type AttendeeSearchResult = {
  attendee_kind: 'registered' | 'public';
  registration_id: string;
  public_registration_id: string | null;
  user_id: string | null;
  avatar_object_key?: string | null;
  member_id: string | null;
  nickname: string;
  last_name: string;
  full_name: string;
  email: string | null;
  phone?: string | null;
  role: string | null;
  category: string | null;
  registration_status: 'submitted' | 'updated' | 'cancelled';
  submitted_at: string;
  check_in_status: 'checked_in' | 'not_checked_in';
  official_check_in_time: string | null;
  check_in_id?: string | null;
  registration_answers: RegistrationAnswerSummary[];
  attendance_answers: AttendanceAnswerSummary[];
  slot_records?: AttendanceSlotRecord[];
};

export type AttendanceSlotRecord = {
  slot: string;
  recorded_at: string;
};

export type SearchAttendeesInput = {
  event_id: string;
  search_token: string;
};

export type CheckInAttendeeInput = {
  event_id: string;
  attendee_kind: 'registered' | 'public';
  registration_id?: string;
  public_registration_id?: string;
  slot?: string;
};

export type UnregisteredMember = {
  user_id: string;
  member_id: string | null;
  full_name: string;
  email: string | null;
  role: string | null;
  category: string | null;
};

export type UnregisteredMembersReportInput = {
  event_id: string;
  page_size: number;
  offset: number;
  search_term?: string;
};

export type ExportUnregisteredMembersCsvInput = {
  event_id: string;
};

export type AttendanceSlotRecordInsertEvent = {
  event_id: string;
  check_in_id: string;
  slot_record: AttendanceSlotRecord;
};

// ============================================================================
// Repository & Edge Function Boundary Types
// ============================================================================

export type AttendanceAnswerTable = 'attendance_answers' | 'public_attendance_answers';
export type AttendanceAnswerTargetColumn = 'registration_id' | 'public_registration_id';

export type AttendanceAnswerUpsertRow = {
  id: string;
  attendance_field_id: string;
  answer_text: string | null;
  answer_number: number | null;
  registration_id?: string;
  public_registration_id?: string;
};

export type AttendanceSlotRecordRow = {
  check_in_id: string;
  slot: string;
  recorded_at: string;
};

export type AttendanceCheckInRow = {
  id: string;
  attendee_kind: AttendeeKind;
  registration_id: string | null;
  public_registration_id: string | null;
  first_checked_in_at: string | null;
};

export type AttendanceRegistrationUserRow = {
  id: string;
  user_id: string | null;
};

export type AttendanceUserProfileRow = {
  id: string;
  member_id: string | null;
  full_name: string | null;
  email: string | null;
};

export type AttendancePublicRegistrationProfileRow = {
  id: string;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
};

export type BulkUpsertAttendanceAnswersResponse = {
  success: boolean;
  imported_count: number;
  error?: string;
};

export type CheckInAttendeeSuccess = {
  success: true;
  result: CheckInResult;
};

export type CheckInAttendeeError = {
  success: false;
  error: string;
  error_code?: string;
  detail?: string;
};

export type CheckInAttendeeResponse = CheckInAttendeeSuccess | CheckInAttendeeError;

export type DeleteSavedViewSuccess = {
  success: true;
};

export type DeleteSavedViewError = {
  success: false;
  error: string;
  error_code?: string;
  detail?: string;
};

export type UpdateAttendanceSettingsSuccess = {
  success: true;
  settings: AttendanceSettings;
};

export type UpdateAttendanceSettingsError = {
  success: false;
  error: string;
  error_code?: string;
  detail?: string;
};

export type UpsertSavedViewPayload = {
  id?: string;
  event_id: string;
  name?: string;
  view_config: Record<string, unknown>;
};

export type UpsertSavedViewSuccess = {
  success: true;
} & AttendanceSavedView;

export type UpsertSavedViewError = {
  success: false;
  error: string;
  error_code?: string;
  detail?: string;
};

export type UnregisteredMembersSuccess = {
  success: true;
  items: UnregisteredMember[];
  total_count: number;
  has_more: boolean;
  next_cursor: string | null;
};

export type UnregisteredMembersError = {
  success: false;
  error: string;
  error_code?: string;
  detail?: string;
};

export type ListAttendeesInput = {
  event_id: string;
};

export type ListAttendeesSuccess = {
  success: true;
  results: AttendeeSearchResult[];
};

export type ListAttendeesError = {
  success: false;
  error: string;
  error_code?: string;
};

export type SearchAttendeesSuccess = {
  success: true;
  results: AttendeeSearchResult[];
};

export type SearchAttendeesError = {
  success: false;
  error: string;
  error_code?: string;
  detail?: string;
};
