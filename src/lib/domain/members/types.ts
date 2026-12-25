export type MemberLookupProfile = {
  member_token: string;
  role: string;
  first_name: string | null;
  last_initial: string | null;
  avatar_object_key?: string | null;
  user_id?: string;
  category?: string;
  full_name?: string;
  nickname?: string | null;
  last_name?: string | null;
};

export type ExistingRegistrationState = {
  exists: boolean;
  edit_allowed: boolean;
  status: 'submitted' | 'updated' | 'cancelled';
  responses: Record<string, unknown>;
};

export type ExistingSubmissionState = ExistingRegistrationState;

export type MemberLookupResult = {
  profile: MemberLookupProfile | null;
  existing_registration: ExistingRegistrationState | null;
  existing_submission: ExistingSubmissionState | null;
};

export const SUNDAY_KEYS = [
  'first_sunday',
  'second_sunday',
  'third_sunday',
  'fourth_sunday',
  'fifth_sunday',
] as const;

export type TimeSlot = '9AM' | '12NN' | '3PM';
export type SundayKey = (typeof SUNDAY_KEYS)[number];

export type MemberEventHistoryAttendanceAnswer = {
  attendance_field_id: string;
  field_type: string;
  field_key: string;
  label: string;
  answer_text: string | null;
  answer_number: number | null;
};

export type MemberEventHistoryRegistrationAnswer = {
  event_field_id: string;
  field_type: string;
  field_key: string;
  label: string;
  answer_text: string | null;
  answer_number: number | null;
};

export type MemberEventHistorySlotRecord = {
  slot: string;
  recorded_at: string;
};

export type MemberEventHistoryItem = {
  event_id: string;
  event_title: string;
  event_slug: string;
  starts_at: string | null;
  ends_at: string | null;
  location: string | null;
  registration_id: string;
  registration_status: 'submitted' | 'updated' | 'cancelled';
  submitted_at: string | null;
  check_in_status: 'checked_in' | 'not_checked_in';
  official_check_in_time: string | null;
  attendance_enabled: boolean;
  registration_answers: MemberEventHistoryRegistrationAnswer[];
  attendance_answers: MemberEventHistoryAttendanceAnswer[];
  slot_records: MemberEventHistorySlotRecord[];
};

export type MemberNote = {
  id: string;
  text: string;
  author_id: string;
  author_name: string;
  created_at: string;
};

export type AdminMember = {
  id: string;
  member_id: string;
  avatar_object_key: string | null;
  is_active: boolean;
  full_name: string;
  first_name: string | null;
  last_name: string | null;
  nickname: string | null;
  email: string | null;
  phone: string | null;
  date_of_birth: string | null;
  role: string;
  category: string;
  extra_metadata: Record<string, string>;
  created_at: string;
  updated_at: string;
  last_activity?: string;
  has_account?: boolean;
  auth_user_id?: string | null;
  notes: MemberNote[];
};

export type MemberScheduleEntry = {
  member: AdminMember;
  sundayKey: SundayKey;
  timeSlots: TimeSlot[];
};

export type GoogleMemberSyncStage =
  | 'fetching_sheet'
  | 'parsing_rows'
  | 'loading_members'
  | 'resolving_rows'
  | 'upserting_batches';

export type GoogleMemberSyncProgress = {
  stage: GoogleMemberSyncStage;
  message: string;
  percent: number;
  total_sheet_rows?: number;
  parsed_rows?: number;
  resolved_rows?: number;
  processed_rows?: number;
  total_batches?: number;
  current_batch?: number;
  inserted_count?: number;
  updated_count?: number;
  skipped_count?: number;
};

export type GoogleMemberSyncSkippedRow = {
  row_number: number;
  member_id: string;
  reasons: string[];
};

export type GoogleMemberSyncResult = {
  dry_run?: false;
  inserted_count: number;
  updated_count: number;
  skipped_count: number;
  total_sheet_rows: number;
  errors: string[];
  skipped_rows: GoogleMemberSyncSkippedRow[];
  timestamp: string;
};

export type GoogleMemberSyncPreviewSummary = {
  total_rows: number;
  insert_count: number;
  update_count: number;
  update_member_id_count: number;
  unchanged_count: number;
  error_count: number;
};

export type GoogleMemberSyncPreviewResult = {
  dry_run: true;
  total_sheet_rows: number;
  skipped_count: number;
  summary: GoogleMemberSyncPreviewSummary;
  preview_rows: import('./csv-import').MemberCsvPreviewRow[];
  errors: string[];
  skipped_rows: GoogleMemberSyncSkippedRow[];
  timestamp: string;
};

export type GoogleMemberSyncStreamEvent =
  | ({ type: 'progress' } & GoogleMemberSyncProgress)
  | { type: 'complete'; result: GoogleMemberSyncResult }
  | { type: 'error'; message: string };

export type GoogleMemberSyncPreviewStreamEvent =
  | ({ type: 'progress' } & GoogleMemberSyncProgress)
  | { type: 'complete'; result: GoogleMemberSyncPreviewResult }
  | { type: 'error'; message: string };

export type GoogleSheetReverseSyncRowStatus =
  | 'will_update'
  | 'already_marked'
  | 'not_found_in_sheet';

export type GoogleSheetReverseSyncRow = {
  status: GoogleSheetReverseSyncRowStatus;
  member_uuid: string;
  row_number: number | null;
  cell_range: string | null;
  current_rfid: string;
  next_rfid: string | null;
  first_name: string;
  last_name: string;
  nickname: string;
  email: string | null;
};

export type GoogleSheetReverseSyncSummary = {
  total_disabled_members: number;
  total_sheet_rows: number;
  to_update_count: number;
  already_marked_count: number;
  not_found_count: number;
};

export type GoogleSheetReverseSyncPreviewResult = {
  success: boolean;
  dry_run: true;
  sheet_title: string;
  rfid_column_letter: string;
  summary: GoogleSheetReverseSyncSummary;
  rows: GoogleSheetReverseSyncRow[];
  timestamp: string;
};

export type GoogleSheetReverseSyncResult = {
  success: boolean;
  dry_run: false;
  sheet_title: string;
  rfid_column_letter: string;
  updated_count: number;
  already_marked_count: number;
  not_found_count: number;
  total_disabled_members: number;
  updated_rows: GoogleSheetReverseSyncRow[];
  timestamp: string;
};

export type MemberUserRow = {
  id: string;
  member_id: string;
  avatar_object_key: string | null;
  is_active: boolean;
  full_name: string;
  first_name: string | null;
  last_name: string | null;
  nickname: string | null;
  email: string | null;
  phone: string | null;
  date_of_birth: string | null;
  role: unknown;
  category: unknown;
  metadata: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
  last_activity?: string | null;
  has_account?: boolean;
  auth_user_id?: string | null;
  notes: MemberNote[];
};

export type MemberUserListRow = MemberUserRow;

export type MemberLatestServiceAttendanceRow = {
  checked_in_at: string;
};

export type MemberImportSnapshotRow = {
  id: string;
  member_id: string | null;
  first_name: string | null;
  last_name: string | null;
  nickname: string | null;
  is_active: boolean;
  email?: string | null;
  phone?: string | null;
  date_of_birth?: string | null;
  role?: string | null;
  category?: string | null;
  metadata?: Record<string, unknown> | null;
};

export type MemberMetadataRow = {
  metadata: Record<string, unknown> | null;
};

export type MemberUpdatePayload = {
  full_name: string;
  first_name: string | null;
  last_name: string | null;
  nickname: string | null;
  email: string | null;
  phone: string | null;
  date_of_birth: string | null;
  role: string;
  category: string;
  metadata: Record<string, unknown>;
};

export type MemberStatusFilter = 'active' | 'deleted' | 'all';

export type MemberAttributeFilter =
  | 'all'
  | 'verified_email'
  | 'no_mobile'
  | 'no_email'
  | 'with_mobile'
  | 'with_email';

export type MemberAttendanceStats = {
  attendanceScore: number;
  committed: number;
  attended: number;
  turnupRate: number;
};

export type FetchMembersAttendanceScoresOptions = {
  weeks?: number;
  dateRange?: { startDate: string; endDate: string };
};

export type AdminMemberExcuseStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';

export type AdminMemberExcuseUser = {
  id: string;
  member_id: string;
  full_name: string;
  avatar_object_key: string | null;
  role: string;
  category: string;
  is_active: boolean;
  email: string | null;
};

export type AdminMemberExcuseRow = {
  id: string;
  user_id: string;
  member_id: string;
  request_date: string;
  start_date: string | null;
  end_date: string | null;
  is_long_leave: boolean;
  services: string[];
  reason: string | null;
  status: AdminMemberExcuseStatus;
  approval_request_id: string | null;
  created_at: string;
  updated_at: string;
  user: AdminMemberExcuseUser | null;
};

export type AdminMemberExcusesKpisRpcRow = {
  today_date: string;
  next_sunday_date: string;
  returning_soon_end_date: string;
  currently_on_long_leave_count: number;
  upcoming_sunday_excuses_count: number;
  pending_long_leaves_count: number;
  returning_soon_count: number;
  total_excuses_count: number;
};

export type FetchAdminMemberExcusesPageParams = {
  offset: number;
  pageSize: number;
  kpiFilter: 'all' | 'on_long_leave' | 'upcoming_sunday' | 'pending_long_leave' | 'returning_soon';
  typeFilter: 'all' | 'long_leave' | 'single_sunday';
  statusFilter: 'all' | 'active_upcoming' | AdminMemberExcuseStatus;
  searchTerm: string;
};

export interface BulkUpsertMembersInput {
  rows: import('./csv-import/types').MemberCsvPreparedRowInput[];
}

export interface BulkUpsertMembersResponse {
  success: boolean;
  inserted_count: number;
  updated_count: number;
  imported_count: number;
  error?: string;
  details?: string[];
}

export interface CreateMemberResponse {
  success: true;
  id: string;
  member_id: string;
  full_name: string;
}

export interface UpdateMemberIdRequest {
  id: string;
  member_id: string;
}

export interface UpdateMemberIdResponse {
  success: true;
  id: string;
  member_id: string;
}

export interface UploadMemberAvatarRequest {
  id: string;
  image_base64: string;
}

export interface UploadMemberAvatarResponse {
  success: true;
  avatar_object_key: string;
}

export type ExcusedMemberRecord = {
  userId?: string;
  memberId: string;
  requestDate: string;
  services: string;
  reason?: string;
  status?: 'approved' | 'pending';
  isLongLeave?: boolean;
};

export type MemberLookupParams = {
  memberId?: string;
  name?: string;
  eventSlug?: string;
  formSlug?: string;
};

export interface MemberLookupResponse {
  success: true;
  profile: MemberLookupProfile | null;
  existing_registration: ExistingRegistrationState | null;
  existing_submission: ExistingSubmissionState | null;
}

export type RawAdminMemberExcusePageRpcRow = {
  id: string;
  user_id: string;
  member_id: string;
  request_date: string;
  start_date: string | null;
  end_date: string | null;
  is_long_leave: boolean;
  services: string[] | null;
  reason: string | null;
  status: AdminMemberExcuseStatus;
  approval_request_id: string | null;
  created_at: string;
  updated_at: string;
  user_member_id: string | null;
  user_full_name: string | null;
  user_avatar_object_key: string | null;
  user_role: string | null;
  user_category: string | null;
  user_is_active: boolean | null;
  user_email: string | null;
  total_count: number;
};

export type GetExcusedMembersRequest = {
  year: number;
  monthIndex: number;
};

export type GetExcusedMembersResponse = {
  success: boolean;
  records: ExcusedMemberRecord[];
  error?: string;
};

export type GetMemberExcusedScheduleRequest = {
  year: number;
  monthIndex: number;
  userId?: string;
};

export type GetMemberExcusedScheduleResponse = {
  success: boolean;
  records: ExcusedMemberRecord[];
  error?: string;
};
