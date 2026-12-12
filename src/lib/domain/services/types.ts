export type ServiceLayout = {
  id: string;
  description: string;
  is_active: boolean;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
  created_by: string | null;
  updated_by: string | null;
};

export type ServiceSeat = {
  id: string;
  layout_id: string;
  table_number: string;
  area: string | null;
  seat_number: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
  created_by: string | null;
  updated_by: string | null;
};

export type ServiceAttendanceSeat = {
  id: string;
  table_number: string;
  area: string | null;
  seat_number: string | null;
};

export type ServiceAttendance = {
  id: string;
  user_id: string;
  rfid: string | null;
  service_date: string;
  time_slot: string;
  checked_in_at: string;
  is_walk_in: boolean;
  is_override: boolean;
  is_manual_entry: boolean;
  service_seat_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
  created_by: string | null;
  updated_by: string | null;
  service_seats?: ServiceAttendanceSeat | null;
  user?: {
    member_id: string;
    full_name: string;
    nickname: string | null;
    avatar_object_key?: string | null;
    role?: string | null;
    category?: string | null;
    is_active?: boolean;
  } | null;
};

export type ServiceAttendanceRealtimeEventType = 'INSERT' | 'UPDATE' | 'DELETE';

export type ServiceAttendanceRealtimeEvent = {
  eventType: ServiceAttendanceRealtimeEventType;
  id: string | null;
  user_id: string | null;
  service_date: string | null;
  time_slot: string | null;
  checked_in_at: string | null;
  is_walk_in: boolean;
  is_override: boolean;
};

export type UserCommitmentSnapshot = {
  id: string;
  user_id: string;
  effective_date: string;
  metadata: Record<string, string | null>;
  created_at: string;
};

export type CommitmentDashboardStat = {
  user_id: string;
  member_id: string;
  avatar_object_key: string | null;
  full_name: string;
  nickname: string;
  email: string;
  role: string;
  category: string;
  start_date: string;
  committed: number;
  attended: number;
  absences: number;
  excused: number;
  wi_9am_3pm: number;
  wi_12nn: number;
  wi_5th_sunday: number;
  attendance_score: number;
};

export type ServiceExceptionDate = {
  id: string;
  exception_date: string;
  reason: string;
  created_at: string;
};

export type MissedServiceCommitment = {
  user_id: string;
  member_id: string;
  full_name: string;
  nickname: string | null;
  role: string;
  phone: string | null;
  avatar_object_key: string | null;
  service_date: string;
  time_slot: string;
  status: 'absent' | 'excused';
  category: string | null;
};

export type ServiceExcuseRequest = {
  id: string;
  user_id: string;
  member_id: string;
  request_date: string;
  services: string[];
  reason: string | null;
  status: 'approved' | 'cancelled';
  created_at: string;
  updated_at: string;
};

export type ServiceWeeklyBrief = {
  id: string;
  sunday_date: string;
  turnup_rate: number;
  total_committed: number;
  total_present: number;
  total_walk_ins: number;
  unique_volunteers?: number;
  peak_slot: string;
  summary: string;
  key_highlights: string[];
  metrics_snapshot?: Record<string, unknown>;
  generated_by?: string | null;
  created_at: string;
  updated_at: string;
};

export type TriggerWeeklyDebriefParams = {
  sunday_date?: string;
  force?: boolean;
  notify?: boolean;
};

export type TriggerWeeklyDebriefResponse = {
  success: boolean;
  skipped?: boolean;
  reason?: string;
  message?: string;
  brief: ServiceWeeklyBrief | null;
  metrics: {
    sundayDate: string;
    turnupRate: number;
    peakSlot: string;
    totalCommitted: number;
    totalPresent: number;
    totalWalkIns: number;
  };
  broadcastId?: string | null;
  pushDeliveries?: number;
  emailDeliveries?: number;
};

export type ExcuseForecastTimeSlot = '9AM' | '12NN' | '3PM';

export type ExcuseSundayOrdinalKey =
  | 'first_sunday'
  | 'second_sunday'
  | 'third_sunday'
  | 'fourth_sunday'
  | 'fifth_sunday';

export type MemberSundayCommitments = Record<ExcuseSundayOrdinalKey, ExcuseForecastTimeSlot[]>;

export type ExcuseSlotForecast = {
  slot: ExcuseForecastTimeSlot;
  target: number;
  scheduled: number;
  excused: number;
  activePool: number;
  expectedTurnup: number;
  deficit: number;
  surplus: number;
  isMemberScheduled: boolean;
  isMemberAlreadyExcused: boolean;
  projectedExpectedTurnupIfExcused: number;
  projectedDeficitIfExcused: number;
  projectedSurplusIfExcused: number;
};

export type ExcuseSundayForecastResponse = {
  success: boolean;
  memberCommitments: MemberSundayCommitments;
  hasAnyCommitments: boolean;
  requestDate?: string;
  ordinalLabel?: string;
  roleLabel?: string;
  isRoleFiltered?: boolean;
  slots?: ExcuseSlotForecast[];
};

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
