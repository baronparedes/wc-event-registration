export type ServiceAttendancePageFilters = {
  start_date?: string;
  end_date?: string;
  time_slot?: string;
  is_walk_in?: boolean;
  is_override?: boolean;
  user_id?: string;
  rfid?: string;
};

export type ServiceUserByRfidRow = {
  id: string;
  member_id: string;
  full_name: string;
};

export type ServiceUserByNameRow = {
  id: string;
  member_id: string;
  full_name: string;
  first_name: string | null;
  last_name: string | null;
  nickname: string | null;
};

export type ServiceDashboardStatsArgs = {
  p_year?: number;
  p_month?: number;
  p_sunday_date?: string;
  p_start_date?: string;
  p_end_date?: string;
};

export type MissedServiceCommitmentsArgs = {
  p_year?: number;
  p_month?: number;
  p_sunday_date?: string;
  p_start_date?: string;
  p_end_date?: string;
  p_time_slot?: string;
  p_role?: string;
  p_search_query?: string;
};

export type CommitmentDashboardStatsRpcFilters = {
  start_date: string;
  end_date: string;
  search_query?: string;
  role?: string;
  category?: string;
};

export type CommitmentDashboardStatsRawRow = Record<string, unknown>;

export type VolunteerAttendanceLogRpcFilters = {
  user_id: string;
  start_date: string;
  end_date: string;
};

export type BulkServiceAttendanceCsvRowInput = {
  user_id: string;
  rfid?: string | null;
  service_date: string;
  time_slot: string;
  checked_in_at?: string;
  is_walk_in?: boolean;
  is_override?: boolean;
  is_manual_entry?: boolean;
  service_seat_id?: string | null;
  metadata?: Record<string, unknown>;
};

export type BulkUpsertServiceAttendanceRequest = {
  layout_id: string;
  rows: BulkServiceAttendanceCsvRowInput[];
};

export type BulkUpsertServiceAttendanceResponse = {
  success: boolean;
  message?: string;
  insertedCount?: number;
};
