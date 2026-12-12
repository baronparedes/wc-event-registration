import { createEdgeFunctionCaller, supabase } from '@/lib/infrastructure';

import {
  type ExcuseSundayForecastRequest,
  type SubmitServiceExcuseInput,
  excuseSundayForecastRequestSchema,
  submitServiceExcuseSchema,
} from '../schemas';
import type {
  ExcuseSundayForecastResponse,
  MissedServiceCommitment,
  ServiceExceptionDate,
  ServiceExcuseRequest,
  ServiceWeeklyBrief,
  TriggerWeeklyDebriefParams,
  TriggerWeeklyDebriefResponse,
} from '../types';
import type {
  CommitmentDashboardStatsRawRow,
  CommitmentDashboardStatsRpcFilters,
  MissedServiceCommitmentsArgs,
  ServiceDashboardStatsArgs,
  VolunteerAttendanceLogRpcFilters,
} from './types';

export async function fetchServiceDashboardStats(
  args: ServiceDashboardStatsArgs,
): Promise<unknown> {
  const { data, error } = await supabase.rpc('get_service_dashboard_stats', args);

  if (error) {
    throw new Error(`Failed to fetch service dashboard stats: ${error.message}`);
  }

  return data as unknown;
}

export async function fetchMissedServiceCommitments(
  args: MissedServiceCommitmentsArgs,
): Promise<MissedServiceCommitment[]> {
  const { data, error } = await supabase.rpc('get_missed_service_commitments', args);

  if (error) {
    throw new Error(`Failed to fetch missed service commitments: ${error.message}`);
  }

  return (data ?? []) as MissedServiceCommitment[];
}

export async function fetchCommitmentDashboardStatsPage(
  filters: CommitmentDashboardStatsRpcFilters,
  page: number,
  pageSize: number,
): Promise<CommitmentDashboardStatsRawRow[]> {
  const { data, error } = await supabase.rpc('get_commitment_dashboard_stats', {
    p_start_date: filters.start_date,
    p_end_date: filters.end_date,
    p_search_query: filters.search_query || null,
    p_role: filters.role || null,
    p_category: filters.category || null,
    p_page: page,
    p_page_size: pageSize,
  });

  if (error) {
    throw new Error(`Failed to fetch commitment dashboard stats: ${error.message}`);
  }

  return (data ?? []) as CommitmentDashboardStatsRawRow[];
}

export async function fetchAllCommitmentDashboardStatsForExport(
  filters: CommitmentDashboardStatsRpcFilters,
  pageSize: number,
): Promise<CommitmentDashboardStatsRawRow[]> {
  const { data: firstPageData, error: firstPageError } = await supabase.rpc(
    'get_commitment_dashboard_stats',
    {
      p_start_date: filters.start_date,
      p_end_date: filters.end_date,
      p_search_query: filters.search_query || null,
      p_role: filters.role || null,
      p_category: filters.category || null,
      p_page: 1,
      p_page_size: pageSize,
    },
  );

  if (firstPageError) {
    throw new Error(
      `Failed to fetch commitment dashboard stats for export: ${firstPageError.message}`,
    );
  }

  const rawFirstPageItems = (firstPageData ?? []) as CommitmentDashboardStatsRawRow[];
  const totalCount = rawFirstPageItems.length > 0 ? Number(rawFirstPageItems[0].total_count) : 0;

  const allRows: CommitmentDashboardStatsRawRow[] = [...rawFirstPageItems];

  const totalPages = Math.ceil(totalCount / pageSize);
  if (totalPages > 1) {
    const remainingPagePromises = [];
    for (let page = 2; page <= totalPages; page++) {
      remainingPagePromises.push(
        supabase.rpc('get_commitment_dashboard_stats', {
          p_start_date: filters.start_date,
          p_end_date: filters.end_date,
          p_search_query: filters.search_query || null,
          p_role: filters.role || null,
          p_category: filters.category || null,
          p_page: page,
          p_page_size: pageSize,
        }),
      );
    }

    const remainingResults = await Promise.all(remainingPagePromises);
    for (const res of remainingResults) {
      if (res.error) {
        throw new Error(
          `Failed to fetch commitment dashboard stats page for export: ${res.error.message}`,
        );
      }
      const rawItems = (res.data ?? []) as CommitmentDashboardStatsRawRow[];
      allRows.push(...rawItems);
    }
  }

  return allRows;
}

export async function fetchVolunteerAttendanceLog(
  filters: VolunteerAttendanceLogRpcFilters,
): Promise<unknown[]> {
  const { data, error } = await supabase.rpc('get_volunteer_attendance_log', {
    p_user_id: filters.user_id,
    p_start_date: filters.start_date,
    p_end_date: filters.end_date,
  });

  if (error) {
    throw new Error(`Failed to fetch volunteer attendance log: ${error.message}`);
  }

  return (data || []) as unknown[];
}

export async function fetchServiceExceptionDates(): Promise<ServiceExceptionDate[]> {
  const { data, error } = await supabase
    .from('service_exception_dates')
    .select('*')
    .order('exception_date', { ascending: true });

  if (error) throw error;
  return (data as unknown as ServiceExceptionDate[]) || [];
}

interface SubmitServiceExcuseResponse {
  success: boolean;
  excuse: ServiceExcuseRequest;
  message?: string;
}

const callSubmitServiceExcuse = createEdgeFunctionCaller<
  SubmitServiceExcuseInput,
  SubmitServiceExcuseResponse
>('submit-service-excuse');

export async function submitServiceExcuse(
  input: SubmitServiceExcuseInput,
): Promise<ServiceExcuseRequest> {
  const validated = submitServiceExcuseSchema.parse(input);
  const response = await callSubmitServiceExcuse(validated);
  return response.excuse;
}

const callGetExcuseSundayForecast = createEdgeFunctionCaller<
  ExcuseSundayForecastRequest,
  ExcuseSundayForecastResponse
>('get-excuse-sunday-forecast');

export async function fetchExcuseSundayForecast(
  input: ExcuseSundayForecastRequest,
): Promise<ExcuseSundayForecastResponse> {
  const validated = excuseSundayForecastRequestSchema.parse(input);
  return await callGetExcuseSundayForecast(validated);
}

export async function cancelServiceExcuse(id: string): Promise<void> {
  const { error } = await supabase
    .from('service_excuse_requests')
    .update({ status: 'cancelled' })
    .eq('id', id);

  if (error) {
    throw new Error(`Failed to cancel excuse request: ${error.message}`);
  }
}

export async function fetchMemberServiceExcuses(
  userId: string,
  startDate?: string,
  endDate?: string,
): Promise<ServiceExcuseRequest[]> {
  let query = supabase
    .from('service_excuse_requests')
    .select('*')
    .eq('user_id', userId)
    .order('start_date', { ascending: false, nullsFirst: false })
    .order('request_date', { ascending: false });

  if (startDate) {
    query = query.or(`request_date.gte.${startDate},end_date.gte.${startDate}`);
  }
  if (endDate) {
    query = query.or(`request_date.lte.${endDate},start_date.lte.${endDate}`);
  }

  const { data, error } = await query;
  if (error) {
    throw new Error(`Failed to fetch excuse requests: ${error.message}`);
  }

  return (data ?? []) as unknown as ServiceExcuseRequest[];
}

const callWeeklySundayDebrief = createEdgeFunctionCaller<
  TriggerWeeklyDebriefParams,
  TriggerWeeklyDebriefResponse
>('cron-weekly-sunday-debrief');

export async function triggerWeeklySundayDebrief(
  params: TriggerWeeklyDebriefParams = {},
): Promise<TriggerWeeklyDebriefResponse> {
  return await callWeeklySundayDebrief(params);
}

export async function fetchServiceWeeklyBriefs(limit = 20): Promise<ServiceWeeklyBrief[]> {
  const { data, error } = await supabase
    .from('service_weekly_briefs')
    .select('*')
    .order('sunday_date', { ascending: false })
    .limit(limit);

  if (error) {
    throw new Error(`Failed to fetch weekly briefs: ${error.message}`);
  }

  return (data ?? []) as unknown as ServiceWeeklyBrief[];
}

export async function fetchServiceWeeklyBriefByDate(
  sundayDate: string,
): Promise<ServiceWeeklyBrief | null> {
  const { data, error } = await supabase
    .from('service_weekly_briefs')
    .select('*')
    .eq('sunday_date', sundayDate)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to fetch weekly brief for ${sundayDate}: ${error.message}`);
  }

  return (data as unknown as ServiceWeeklyBrief) ?? null;
}
