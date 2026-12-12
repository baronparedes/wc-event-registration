import type { MemberCsvPreparedRowInput } from '../csv-import/types';
import type { MemberNote } from '../types';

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
