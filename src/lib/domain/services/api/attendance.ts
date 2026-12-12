import { createEdgeFunctionCaller, supabase } from '@/lib/infrastructure';

import type { CreateServiceAttendanceInput, UpdateServiceAttendanceInput } from '../schemas';
import type { ServiceAttendance, UserCommitmentSnapshot } from '../types';
import type {
  BulkUpsertServiceAttendanceRequest,
  BulkUpsertServiceAttendanceResponse,
  ServiceAttendancePageFilters,
  ServiceUserByNameRow,
  ServiceUserByRfidRow,
} from './types';

export async function fetchServiceAttendancePage(params: {
  offset: number;
  pageSize: number;
  filters: ServiceAttendancePageFilters;
}): Promise<{ rows: ServiceAttendance[]; count: number | null }> {
  const { offset, pageSize, filters } = params;
  let query = supabase
    .from('service_attendance')
    .select(
      `
          *,
          service_seats (
            id,
            table_number,
            seat_number,
            area
          ),
          user:users!service_attendance_user_id_fkey(
            member_id,
            full_name,
            nickname,
            avatar_object_key,
            role,
            category,
            is_active
          )
        `,
      { count: 'exact' },
    )
    .order('checked_in_at', { ascending: false })
    .range(offset, offset + pageSize - 1);

  if (filters.start_date || filters.end_date) {
    const effectiveStart = filters.start_date ?? filters.end_date!;
    const effectiveEnd = filters.end_date ?? filters.start_date!;
    query = query.gte('service_date', effectiveStart).lte('service_date', effectiveEnd);
  }
  if (filters.time_slot) {
    query = query.eq('time_slot', filters.time_slot);
  }
  if (filters.is_walk_in !== undefined) {
    query = query.eq('is_walk_in', filters.is_walk_in);
  }
  if (filters.is_override !== undefined) {
    query = query.eq('is_override', filters.is_override);
  }
  if (filters.user_id) {
    query = query.eq('user_id', filters.user_id);
  }
  if (filters.rfid) {
    query = query.eq('rfid', filters.rfid);
  }

  const { data, error, count } = await query;

  if (error) {
    throw new Error(`Failed to fetch service attendance: ${error.message}`);
  }

  return { rows: (data as ServiceAttendance[]) ?? [], count };
}

export async function recordServiceAttendance(
  input: CreateServiceAttendanceInput,
): Promise<ServiceAttendance> {
  const { data, error } = await supabase
    .from('service_attendance')
    .insert({
      user_id: input.user_id,
      rfid: input.rfid ?? null,
      service_date: input.service_date,
      time_slot: input.time_slot,
      checked_in_at: input.checked_in_at ?? new Date().toISOString(),
      is_walk_in: input.is_walk_in ?? false,
      is_override: input.is_override ?? false,
      is_manual_entry: input.is_manual_entry ?? false,
      service_seat_id: input.service_seat_id ?? null,
      metadata: input.metadata ?? {},
    })
    .select()
    .single();

  if (error) {
    throw new Error(`Failed to record service attendance: ${error.message}`);
  }

  return data as ServiceAttendance;
}

export async function updateServiceAttendance(
  id: string,
  input: UpdateServiceAttendanceInput,
): Promise<ServiceAttendance> {
  const { data, error } = await supabase
    .from('service_attendance')
    .update(input)
    .eq('id', id)
    .select()
    .single();

  if (error) {
    throw new Error(`Failed to update service attendance: ${error.message}`);
  }

  return data as ServiceAttendance;
}

export async function deleteServiceAttendance(id: string): Promise<void> {
  const { error } = await supabase.from('service_attendance').delete().eq('id', id);

  if (error) {
    throw new Error(`Failed to delete service attendance record: ${error.message}`);
  }
}

export async function fetchServiceUsersByRfids(rfids: string[]): Promise<ServiceUserByRfidRow[]> {
  const { data, error } = await supabase
    .from('users')
    .select('id, member_id, full_name')
    .in('member_id', rfids);

  if (error) {
    throw error;
  }

  return (data ?? []) as ServiceUserByRfidRow[];
}

export async function fetchServiceUsersByNameFilter(
  orFilter: string,
): Promise<ServiceUserByNameRow[]> {
  const { data, error } = await supabase
    .from('users')
    .select('id, member_id, full_name, first_name, last_name, nickname')
    .or(orFilter);

  if (error) {
    throw error;
  }

  return (data ?? []) as ServiceUserByNameRow[];
}

export async function fetchUserCommitmentHistory(
  userId: string,
): Promise<UserCommitmentSnapshot[]> {
  const { data, error } = await supabase
    .from('user_commitment_history')
    .select('*')
    .eq('user_id', userId)
    .order('effective_date', { ascending: false })
    .order('created_at', { ascending: false });

  if (error) throw error;
  return (data as unknown as UserCommitmentSnapshot[]) || [];
}

export async function bulkUpsertServiceAttendance(
  payload: BulkUpsertServiceAttendanceRequest,
): Promise<BulkUpsertServiceAttendanceResponse> {
  const caller = createEdgeFunctionCaller<
    BulkUpsertServiceAttendanceRequest,
    BulkUpsertServiceAttendanceResponse
  >('bulk-upsert-service-attendance');

  const response = await caller(payload);
  if (!response.success) {
    throw new Error(response.message || 'Bulk upsert failed');
  }

  return response;
}
