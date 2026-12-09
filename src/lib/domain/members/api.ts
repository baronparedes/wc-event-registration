import { DEFAULT_MEMBER_TURNUP_RATE } from '@/lib/domain/hub-calendar/constants';
import {
  type StreamCallerOptions,
  createEdgeFunctionCaller,
  createEdgeFunctionNdjsonStreamCaller,
  supabase,
} from '@/lib/infrastructure';

import type { MemberCsvPreparedRowInput } from './csv-import/types';
import type { CreateMemberInput } from './schemas';
import type {
  ExistingRegistrationState,
  ExistingSubmissionState,
  GoogleMemberSyncPreviewResult,
  GoogleMemberSyncPreviewStreamEvent,
  GoogleMemberSyncProgress,
  GoogleMemberSyncResult,
  GoogleMemberSyncStreamEvent,
  GoogleSheetReverseSyncPreviewResult,
  GoogleSheetReverseSyncResult,
  MemberLookupProfile,
  MemberLookupResult,
  MemberNote,
} from './types';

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

const MEMBER_USER_SELECT =
  'id, member_id, avatar_object_key, is_active, full_name, first_name, last_name, nickname, email, phone, date_of_birth, role, category, metadata, notes, created_at, updated_at, has_account';

function escapeOrFilterValue(value: string): string {
  return value.replace(/[,%_]/g, (char) => `\\${char}`);
}

export async function fetchAdminMembersPage(params: {
  offset: number;
  pageSize: number;
  searchTerm: string;
  searchTokens: string[];
  statusFilter: MemberStatusFilter;
  attributeFilter?: MemberAttributeFilter;
}): Promise<{ rows: MemberUserListRow[]; count: number | null }> {
  const {
    offset,
    pageSize,
    searchTerm,
    searchTokens,
    statusFilter,
    attributeFilter = 'all',
  } = params;
  let query = supabase
    .from('users')
    .select(
      'id, member_id, avatar_object_key, is_active, full_name, first_name, last_name, nickname, email, phone, date_of_birth, role, category, metadata, notes, created_at, updated_at, last_activity, has_account',
      { count: 'exact' },
    );

  if (statusFilter === 'active') {
    query = query.eq('is_active', true);
  } else if (statusFilter === 'deleted') {
    query = query.eq('is_active', false);
  }

  if (attributeFilter === 'verified_email') {
    query = query.eq('has_account', true).not('email', 'is', null).neq('email', '');
  } else if (attributeFilter === 'no_mobile') {
    query = query.or('phone.is.null,phone.eq.');
  } else if (attributeFilter === 'no_email') {
    query = query.or('email.is.null,email.eq.');
  } else if (attributeFilter === 'with_mobile') {
    query = query.not('phone', 'is', null).neq('phone', '');
  } else if (attributeFilter === 'with_email') {
    query = query.not('email', 'is', null).neq('email', '');
  }

  query = query
    .order('full_name', { ascending: true })
    .order('member_id', { ascending: true })
    .range(offset, offset + pageSize - 1);

  if (searchTokens.length > 0) {
    const escapedSearchTerm = escapeOrFilterValue(searchTerm);
    const escapedTokenPattern = `%${searchTokens
      .map((token) => escapeOrFilterValue(token))
      .join('%')}%`;

    query = query.or(
      `first_name.ilike.%${escapedSearchTerm}%,last_name.ilike.%${escapedSearchTerm}%,nickname.ilike.%${escapedSearchTerm}%,member_id.ilike.%${escapedSearchTerm}%,full_name.ilike.${escapedTokenPattern},email.ilike.${escapedTokenPattern}`,
    );
  }

  const { data, error, count } = await query;

  if (error) throw error;
  return { rows: (data ?? []) as MemberUserListRow[], count };
}

export async function fetchAdminMemberById(
  memberId: string,
  includeInactive: boolean,
): Promise<MemberUserRow | null> {
  let query = supabase.from('users').select(MEMBER_USER_SELECT).eq('id', memberId);

  if (!includeInactive) {
    query = query.eq('is_active', true);
  }

  const { data, error } = await query.maybeSingle();

  if (error) throw error;
  return (data ?? null) as MemberUserRow | null;
}

export async function fetchMemberByEmail(email: string): Promise<MemberUserRow | null> {
  const { data, error } = await supabase
    .from('users')
    .select(MEMBER_USER_SELECT)
    .ilike('email', email)
    .maybeSingle();

  if (error) throw error;
  return (data ?? null) as MemberUserRow | null;
}

export async function fetchMemberLatestServiceAttendance(
  userId: string,
): Promise<MemberLatestServiceAttendanceRow | null> {
  const { data } = await supabase
    .from('service_attendance')
    .select('checked_in_at')
    .eq('user_id', userId)
    .order('checked_in_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  return (data ?? null) as MemberLatestServiceAttendanceRow | null;
}

export async function fetchActiveMembers(): Promise<MemberUserRow[]> {
  const { data, error } = await supabase
    .from('users')
    .select(`${MEMBER_USER_SELECT}, last_activity`)
    .eq('is_active', true)
    .order('full_name', { ascending: true })
    .order('member_id', { ascending: true });

  if (error) throw error;
  return (data ?? []) as MemberUserRow[];
}

export async function fetchMembersImportSnapshot(): Promise<MemberImportSnapshotRow[]> {
  const { data, error } = await supabase
    .from('users')
    .select(
      'id, member_id, first_name, last_name, nickname, is_active, email, phone, date_of_birth, role, category, metadata',
    )
    .order('created_at', { ascending: true });

  if (error) {
    throw error;
  }

  return (data ?? []) as MemberImportSnapshotRow[];
}

export async function fetchMemberEventHistory(userId: string): Promise<unknown> {
  const { data, error } = await supabase.rpc('get_member_event_history', {
    p_user_id: userId,
  });

  if (error) throw error;
  return data as unknown;
}

export async function fetchMemberMetadata(id: string): Promise<MemberMetadataRow | null> {
  const { data, error } = await supabase
    .from('users')
    .select('metadata')
    .eq('id', id)
    .maybeSingle();

  if (error) throw error;
  return (data ?? null) as MemberMetadataRow | null;
}

export async function updateMember(id: string, values: MemberUpdatePayload): Promise<void> {
  const { error } = await supabase.from('users').update(values).eq('id', id);

  if (error) throw error;
}

export async function setMemberActiveStatus(
  id: string,
  isActive: boolean,
): Promise<{ id: string } | null> {
  const { data, error } = await supabase
    .from('users')
    .update({ is_active: isActive })
    .eq('id', id)
    .eq('is_active', !isActive)
    .select('id')
    .maybeSingle();

  if (error) throw error;
  return (data ?? null) as { id: string } | null;
}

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

export async function fetchMembersAttendanceScores(
  weeksOrOptions: number | FetchMembersAttendanceScoresOptions = 12,
): Promise<Map<string, MemberAttendanceStats>> {
  const isOptionsObject = typeof weeksOrOptions === 'object' && weeksOrOptions !== null;
  const weeks = isOptionsObject ? (weeksOrOptions.weeks ?? 12) : weeksOrOptions;
  const customDateRange = isOptionsObject ? weeksOrOptions.dateRange : undefined;

  const endDate = customDateRange
    ? customDateRange.endDate
    : new Date().toISOString().split('T')[0];

  let startDate: string;
  if (customDateRange) {
    startDate = customDateRange.startDate;
  } else {
    const pastDate = new Date();
    pastDate.setDate(pastDate.getDate() - weeks * 7);
    startDate = pastDate.toISOString().split('T')[0];
  }

  const { data, error } = await supabase.rpc('get_commitment_dashboard_stats', {
    p_start_date: startDate,
    p_end_date: endDate,
    p_search_query: null,
    p_role: null,
    p_category: null,
    p_page: 1,
    p_page_size: 500,
  });

  if (error) {
    throw new Error(`Failed to fetch attendance scores: ${error.message}`);
  }

  const rawRows = (data ?? []) as Array<{
    user_id: string;
    attendance_score: number;
    committed?: number;
    attended?: number;
    excused?: number;
    total_count: number;
  }>;
  const totalCount = rawRows.length > 0 ? Number(rawRows[0].total_count) : 0;
  const statsMap = new Map<string, MemberAttendanceStats>();

  const processRow = (row: {
    user_id: string;
    attendance_score: number;
    committed?: number;
    attended?: number;
    excused?: number;
  }) => {
    if (!row.user_id) return;
    const committed = Number(row.committed ?? 0);
    const attended = Number(row.attended ?? 0);
    const excused = Number(row.excused ?? 0);
    const effectiveCommitted = Math.max(0, committed - excused);
    let turnupRate = DEFAULT_MEMBER_TURNUP_RATE;
    if (effectiveCommitted > 0) {
      turnupRate = Math.min(1, Math.max(0, attended / effectiveCommitted));
    } else if (attended > 0) {
      turnupRate = 1;
    }

    statsMap.set(row.user_id, {
      attendanceScore: Number(row.attendance_score),
      committed,
      attended,
      turnupRate,
    });
  };

  for (const row of rawRows) {
    processRow(row);
  }

  const totalPages = Math.ceil(totalCount / 500);
  if (totalPages > 1) {
    const remainingPagePromises = [];
    for (let page = 2; page <= totalPages; page++) {
      remainingPagePromises.push(
        supabase.rpc('get_commitment_dashboard_stats', {
          p_start_date: startDate,
          p_end_date: endDate,
          p_search_query: null,
          p_role: null,
          p_category: null,
          p_page: page,
          p_page_size: 500,
        }),
      );
    }

    const remainingResults = await Promise.all(remainingPagePromises);
    for (const res of remainingResults) {
      if (res.error) {
        throw new Error(`Failed to fetch attendance scores page: ${res.error.message}`);
      }
      const pageRows = (res.data ?? []) as Array<{
        user_id: string;
        attendance_score: number;
        committed?: number;
        attended?: number;
        excused?: number;
      }>;
      for (const row of pageRows) {
        processRow(row);
      }
    }
  }

  return statsMap;
}

export async function addMemberNote(
  memberId: string,
  text: string,
  authorId: string,
  authorName: string,
): Promise<void> {
  const { error } = await supabase.rpc('add_member_note', {
    p_user_id: memberId,
    p_text: text,
    p_author_id: authorId,
    p_author_name: authorName,
  });

  if (error) throw error;
}

export async function deleteMemberNote(memberId: string, noteId: string): Promise<void> {
  const { error } = await supabase.rpc('delete_member_note', {
    p_user_id: memberId,
    p_note_id: noteId,
  });

  if (error) throw error;
}

export async function syncMembersFromGoogleSheet(
  onProgress: (progress: GoogleMemberSyncProgress) => void,
  options?: StreamCallerOptions,
): Promise<GoogleMemberSyncResult> {
  const caller = createEdgeFunctionNdjsonStreamCaller<
    { stream: true },
    GoogleMemberSyncStreamEvent
  >('cron-sync-members-sheet');

  let finalResult: GoogleMemberSyncResult | null = null;
  let streamError: string | null = null;

  await caller(
    { stream: true },
    (event) => {
      if (event.type === 'progress') {
        onProgress({
          stage: event.stage,
          message: event.message,
          percent: event.percent,
          total_sheet_rows: event.total_sheet_rows,
          parsed_rows: event.parsed_rows,
          resolved_rows: event.resolved_rows,
          processed_rows: event.processed_rows,
          total_batches: event.total_batches,
          current_batch: event.current_batch,
          inserted_count: event.inserted_count,
          updated_count: event.updated_count,
          skipped_count: event.skipped_count,
        });
      } else if (event.type === 'complete') {
        finalResult = event.result;
      } else if (event.type === 'error') {
        streamError = event.message;
      }
    },
    options,
  );

  if (streamError) {
    throw new Error(streamError);
  }

  if (!finalResult) {
    throw new Error('Sync stream ended before a final result was received.');
  }

  return finalResult;
}

export async function previewMembersFromGoogleSheet(
  onProgress: (progress: GoogleMemberSyncProgress) => void,
  options?: StreamCallerOptions,
): Promise<GoogleMemberSyncPreviewResult> {
  const caller = createEdgeFunctionNdjsonStreamCaller<
    { stream: true; dry_run: true },
    GoogleMemberSyncPreviewStreamEvent
  >('cron-sync-members-sheet');

  let finalPreview: GoogleMemberSyncPreviewResult | null = null;
  let streamError: string | null = null;

  await caller(
    { stream: true, dry_run: true },
    (event) => {
      if (event.type === 'progress') {
        onProgress({
          stage: event.stage,
          message: event.message,
          percent: event.percent,
          total_sheet_rows: event.total_sheet_rows,
          parsed_rows: event.parsed_rows,
          resolved_rows: event.resolved_rows,
          processed_rows: event.processed_rows,
          total_batches: event.total_batches,
          current_batch: event.current_batch,
          inserted_count: event.inserted_count,
          updated_count: event.updated_count,
          skipped_count: event.skipped_count,
        });
      } else if (event.type === 'complete') {
        finalPreview = event.result;
      } else if (event.type === 'error') {
        streamError = event.message;
      }
    },
    options,
  );

  if (streamError) {
    throw new Error(streamError);
  }

  if (!finalPreview) {
    throw new Error('Preview stream ended before a result was received.');
  }

  return finalPreview;
}

export async function previewReverseSyncDisabledMembers(): Promise<GoogleSheetReverseSyncPreviewResult> {
  const caller = createEdgeFunctionCaller<{ dry_run: true }, GoogleSheetReverseSyncPreviewResult>(
    'sync-disabled-members-to-sheet',
  );
  return caller({ dry_run: true });
}

export async function executeReverseSyncDisabledMembers(): Promise<GoogleSheetReverseSyncResult> {
  const caller = createEdgeFunctionCaller<{ dry_run: false }, GoogleSheetReverseSyncResult>(
    'sync-disabled-members-to-sheet',
  );
  return caller({ dry_run: false });
}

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

type RawAdminMemberExcusePageRpcRow = {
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

export async function fetchAdminMemberExcusesKpis(): Promise<AdminMemberExcusesKpisRpcRow> {
  const { data, error } = await supabase.rpc('get_admin_member_excuses_kpis');

  if (error) {
    throw new Error(`Failed to fetch member excuses KPIs: ${error.message}`);
  }

  const rows = (data ?? []) as AdminMemberExcusesKpisRpcRow[];
  const first = rows[0];
  if (!first) {
    throw new Error('Failed to fetch member excuses KPIs: empty response');
  }

  return {
    today_date: String(first.today_date).slice(0, 10),
    next_sunday_date: String(first.next_sunday_date).slice(0, 10),
    returning_soon_end_date: String(first.returning_soon_end_date).slice(0, 10),
    currently_on_long_leave_count: Number(first.currently_on_long_leave_count ?? 0),
    upcoming_sunday_excuses_count: Number(first.upcoming_sunday_excuses_count ?? 0),
    pending_long_leaves_count: Number(first.pending_long_leaves_count ?? 0),
    returning_soon_count: Number(first.returning_soon_count ?? 0),
    total_excuses_count: Number(first.total_excuses_count ?? 0),
  };
}

export async function fetchAdminMemberExcusesPage(
  params: FetchAdminMemberExcusesPageParams,
): Promise<{ rows: AdminMemberExcuseRow[]; count: number }> {
  const { data, error } = await supabase.rpc('get_admin_member_excuses_page', {
    p_kpi_filter: params.kpiFilter,
    p_type_filter: params.typeFilter,
    p_status_filter: params.statusFilter,
    p_search: params.searchTerm.trim() || null,
    p_limit: params.pageSize,
    p_offset: params.offset,
  });

  if (error) {
    throw new Error(`Failed to fetch member excuses page: ${error.message}`);
  }

  const rawRows = (data ?? []) as RawAdminMemberExcusePageRpcRow[];
  const totalCount = rawRows.length > 0 ? Number(rawRows[0].total_count ?? 0) : 0;

  const rows: AdminMemberExcuseRow[] = rawRows.map((row) => ({
    id: row.id,
    user_id: row.user_id,
    member_id: row.member_id,
    request_date: String(row.request_date).slice(0, 10),
    start_date: row.start_date ? String(row.start_date).slice(0, 10) : null,
    end_date: row.end_date ? String(row.end_date).slice(0, 10) : null,
    is_long_leave: Boolean(row.is_long_leave),
    services: Array.isArray(row.services) ? row.services : [],
    reason: row.reason,
    status: row.status,
    approval_request_id: row.approval_request_id,
    created_at: row.created_at,
    updated_at: row.updated_at,
    user: row.user_full_name
      ? {
          id: row.user_id,
          member_id: row.user_member_id ?? row.member_id,
          full_name: row.user_full_name,
          avatar_object_key: row.user_avatar_object_key,
          role: row.user_role ?? 'Member',
          category: row.user_category ?? 'General',
          is_active: row.user_is_active ?? true,
          email: row.user_email,
        }
      : null,
  }));

  return { rows, count: totalCount };
}

export interface BulkUpsertMembersInput {
  rows: MemberCsvPreparedRowInput[];
}

export interface BulkUpsertMembersResponse {
  success: boolean;
  inserted_count: number;
  updated_count: number;
  imported_count: number;
  error?: string;
  details?: string[];
}

export async function bulkUpsertMembers(
  input: BulkUpsertMembersInput,
): Promise<BulkUpsertMembersResponse> {
  const caller = createEdgeFunctionCaller<BulkUpsertMembersInput, BulkUpsertMembersResponse>(
    'bulk-upsert-members',
  );
  return caller(input);
}

export interface CreateMemberResponse {
  success: true;
  id: string;
  member_id: string;
  full_name: string;
}

export async function createMember(input: CreateMemberInput): Promise<CreateMemberResponse> {
  const caller = createEdgeFunctionCaller<CreateMemberInput, CreateMemberResponse>('create-member');
  return caller(input);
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

export async function updateMemberId(
  payload: UpdateMemberIdRequest,
): Promise<UpdateMemberIdResponse> {
  const caller = createEdgeFunctionCaller<UpdateMemberIdRequest, UpdateMemberIdResponse>(
    'update-member-id',
  );
  return caller(payload);
}

export interface UploadMemberAvatarRequest {
  id: string;
  image_base64: string;
}

export interface UploadMemberAvatarResponse {
  success: true;
  avatar_object_key: string;
}

export async function uploadMemberAvatar(
  payload: UploadMemberAvatarRequest,
): Promise<UploadMemberAvatarResponse> {
  const caller = createEdgeFunctionCaller<UploadMemberAvatarRequest, UploadMemberAvatarResponse>(
    'upload-member-avatar',
  );
  return caller(payload);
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

type GetExcusedMembersRequest = {
  year: number;
  monthIndex: number;
};

type GetExcusedMembersResponse = {
  success: boolean;
  records: ExcusedMemberRecord[];
  error?: string;
};

export async function fetchExcusedMembers(
  year: number,
  monthIndex: number,
): Promise<ExcusedMemberRecord[]> {
  const caller = createEdgeFunctionCaller<GetExcusedMembersRequest, GetExcusedMembersResponse>(
    'get-excused-members',
  );
  const result = await caller({ year, monthIndex });
  if (!result.success) {
    throw new Error(result.error || 'Failed to fetch excused members');
  }
  return result.records;
}

type GetMemberExcusedScheduleRequest = {
  year: number;
  monthIndex: number;
  userId?: string;
};

type GetMemberExcusedScheduleResponse = {
  success: boolean;
  records: ExcusedMemberRecord[];
  error?: string;
};

export async function fetchMemberExcusedSchedule(
  year: number,
  monthIndex: number,
  userId?: string,
): Promise<ExcusedMemberRecord[]> {
  const caller = createEdgeFunctionCaller<
    GetMemberExcusedScheduleRequest,
    GetMemberExcusedScheduleResponse
  >('get-member-excused-schedule');
  const result = await caller({ year, monthIndex, userId });
  if (!result.success) {
    throw new Error(result.error || 'Failed to fetch excused schedule');
  }
  return result.records;
}

export type MemberLookupParams = {
  memberId?: string;
  name?: string;
  eventSlug?: string;
  formSlug?: string;
};

interface MemberLookupResponse {
  success: true;
  profile: MemberLookupProfile | null;
  existing_registration: ExistingRegistrationState | null;
  existing_submission: ExistingSubmissionState | null;
}

export async function lookupMember(params: MemberLookupParams): Promise<MemberLookupResult> {
  const caller = createEdgeFunctionCaller<MemberLookupParams, MemberLookupResponse>(
    'member-lookup',
  );
  const response = await caller(params);
  return {
    profile: response.profile,
    existing_registration: response.existing_registration ?? null,
    existing_submission: response.existing_submission ?? null,
  };
}
