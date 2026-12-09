import type { SupabaseClient } from '@supabase/supabase-js';

export interface UpsertExcuseParams {
  userId: string;
  memberId: string;
  requestDate: string;
  startDate: string;
  endDate: string;
  isLongLeave: boolean;
  services: string[];
  reason?: string | null;
  status: 'approved' | 'pending';
}

export interface ServiceExcuseRecord {
  id: string;
  user_id: string;
  member_id: string;
  request_date: string;
  start_date: string;
  end_date: string;
  is_long_leave: boolean;
  services: string[];
  reason: string | null;
  status: string;
  approval_request_id?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface OverlappingLongLeave {
  id: string;
  status: string;
  start_date: string;
  end_date: string;
}

/**
 * Checks whether the user already has a pending or approved long leave request
 * whose inclusive date range overlaps [startDate, endDate].
 */
export async function findOverlappingLongLeave(
  supabase: SupabaseClient,
  userId: string,
  startDate: string,
  endDate: string,
): Promise<{ overlap?: OverlappingLongLeave; error?: string; errorCode?: string }> {
  const { data, error } = await supabase
    .from('service_excuse_requests')
    .select('id, status, start_date, end_date, request_date')
    .eq('user_id', userId)
    .eq('is_long_leave', true)
    .in('status', ['approved', 'pending']);

  if (error) {
    console.error('Error checking overlapping long leave:', error);
    return {
      error: 'Database error checking existing long leave requests',
      errorCode: 'DB_ERROR',
    };
  }

  const rows = Array.isArray(data)
    ? (data as Array<{
        id: string;
        status: string;
        start_date?: string | null;
        end_date?: string | null;
        request_date: string;
      }>)
    : [];

  for (const row of rows) {
    const existingStart = row.start_date || row.request_date;
    const existingEnd = row.end_date || row.start_date || row.request_date;
    if (existingStart <= endDate && existingEnd >= startDate) {
      return {
        overlap: {
          id: row.id,
          status: row.status,
          start_date: existingStart,
          end_date: existingEnd,
        },
      };
    }
  }

  return {};
}

export async function upsertServiceExcuse(
  supabase: SupabaseClient,
  params: UpsertExcuseParams,
): Promise<{ record?: ServiceExcuseRecord; error?: string; errorCode?: string }> {
  if (params.isLongLeave) {
    const { data: inserted, error: insertError } = await supabase
      .from('service_excuse_requests')
      .insert({
        user_id: params.userId,
        member_id: params.memberId,
        request_date: params.requestDate,
        start_date: params.startDate,
        end_date: params.endDate,
        is_long_leave: true,
        services: params.services,
        reason: params.reason ?? null,
        status: params.status,
      })
      .select()
      .single();

    if (insertError || !inserted) {
      console.error('Error inserting long leave request:', insertError);
      return {
        error: 'Failed to submit long leave request',
        errorCode: 'DB_INSERT_ERROR',
      };
    }

    return { record: inserted as ServiceExcuseRecord };
  }

  // Check if a single-day excuse request already exists for this date
  const { data: existing, error: existingError } = await supabase
    .from('service_excuse_requests')
    .select('id, status')
    .eq('user_id', params.userId)
    .eq('request_date', params.requestDate)
    .eq('is_long_leave', false)
    .in('status', ['approved', 'pending'])
    .maybeSingle();

  if (existingError) {
    console.error('Error checking existing excuse:', existingError);
    return {
      error: 'Database error checking existing excuse request',
      errorCode: 'DB_ERROR',
    };
  }

  if (existing) {
    const { data: updated, error: updateError } = await supabase
      .from('service_excuse_requests')
      .update({
        services: params.services,
        reason: params.reason ?? null,
        start_date: params.startDate,
        end_date: params.endDate,
        is_long_leave: params.isLongLeave,
        status: params.status,
        updated_at: new Date().toISOString(),
      })
      .eq('id', existing.id)
      .select()
      .single();

    if (updateError || !updated) {
      console.error('Error updating excuse request:', updateError);
      return {
        error: 'Failed to update excuse request',
        errorCode: 'DB_UPDATE_ERROR',
      };
    }
    return { record: updated as ServiceExcuseRecord };
  }

  const { data: inserted, error: insertError } = await supabase
    .from('service_excuse_requests')
    .insert({
      user_id: params.userId,
      member_id: params.memberId,
      request_date: params.requestDate,
      start_date: params.startDate,
      end_date: params.endDate,
      is_long_leave: params.isLongLeave,
      services: params.services,
      reason: params.reason ?? null,
      status: params.status,
    })
    .select()
    .single();

  if (insertError || !inserted) {
    console.error('Error inserting excuse request:', insertError);
    return {
      error: 'Failed to submit excuse request',
      errorCode: 'DB_INSERT_ERROR',
    };
  }

  return { record: inserted as ServiceExcuseRecord };
}

export async function linkApprovalToExcuse(
  supabase: SupabaseClient,
  excuseId: string,
  approvalId: string,
): Promise<void> {
  await supabase
    .from('service_excuse_requests')
    .update({ approval_request_id: approvalId })
    .eq('id', excuseId);
}
