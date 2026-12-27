import type { TimeSlot } from '@/lib/domain/members';
import type {
  RecruitmentApplicationStatus,
  RecruitmentRole,
  RecruitmentStepKey,
  RecruitmentStepNumber,
} from '@/lib/domain/recruitment';
import { createEdgeFunctionCaller, supabase } from '@/lib/infrastructure';

import { toManilaIsoDateKey } from './calendar';
import type { StandInCandidateInput } from './standIn';
import type { ScheduledRecruitmentEntry } from './types';

export type RecommendStandInPayload = {
  targetDate: string;
  timeSlot: TimeSlot;
  role: string;
  excusedMemberToken?: string;
  neededCount?: number;
  candidates: StandInCandidateInput[];
};

export type StandInRecommendation = {
  candidateToken: string;
  rank: number;
  reasoning: string;
};

export type StandInInvitations = {
  sms: string;
  viber: string;
  whatsapp?: string;
  email: {
    subject: string;
    body: string;
  };
};

export type RecommendStandInResponse = {
  recommendations: StandInRecommendation[];
  invitations: StandInInvitations;
};

const callRecommendStandIn = createEdgeFunctionCaller<
  RecommendStandInPayload,
  { success: boolean; data: RecommendStandInResponse }
>('recommend-stand-in');

export async function recommendStandIn(
  payload: RecommendStandInPayload,
): Promise<RecommendStandInResponse> {
  const result = await callRecommendStandIn(payload);
  if (!result || !result.success || !result.data) {
    throw new Error('Failed to generate stand-in recommendation');
  }
  return result.data;
}

export type SendUpcomingSundayForecastPayload = {
  sunday_date?: string;
  notify?: boolean;
};

export type SendUpcomingSundayForecastResponse = {
  success: boolean;
  forecast: {
    sundayDate: string;
    ordinalLabel: string;
    overallTurnupRate: number;
    totalScheduled: number;
    totalExcused: number;
    totalActivePool: number;
    totalExpected: number;
  };
  brief: {
    summary: string;
    keyHighlights: string[];
    usedAi: boolean;
  };
  recipientRoles: string[];
  broadcastId: string | null;
  pushDeliveries: number;
  emailDeliveries: number;
  error?: string;
};

const callUpcomingSundayForecast = createEdgeFunctionCaller<
  SendUpcomingSundayForecastPayload,
  SendUpcomingSundayForecastResponse
>('cron-upcoming-sunday-forecast');

export async function sendUpcomingSundayForecast(
  payload: SendUpcomingSundayForecastPayload = {},
): Promise<SendUpcomingSundayForecastResponse> {
  const result = await callUpcomingSundayForecast(payload);
  if (!result || !result.success) {
    throw new Error(result?.error || 'Failed to send upcoming Sunday forecast notification');
  }
  return result;
}

export type SendUpcomingRecruitmentRemindersPayload = {
  sunday_date?: string;
  force?: boolean;
};

export type SendUpcomingRecruitmentRemindersResponse = {
  success: boolean;
  skipped: boolean;
  reason?: 'disabled' | 'no_upcoming_activities';
  sundayDate: string;
  sundayLabel: string;
  totalActivities: number;
  unassignedCount: number;
  recipientRoles: string[];
  applicantEmails: number;
  coachEmails: number;
  digestEmails: number;
  emailDeliveries: number;
  pushDeliveries: number;
  digestBroadcastId: string | null;
  error?: string;
};

const callUpcomingRecruitmentReminders = createEdgeFunctionCaller<
  SendUpcomingRecruitmentRemindersPayload,
  SendUpcomingRecruitmentRemindersResponse
>('cron-upcoming-recruitment-reminders');

export async function sendUpcomingRecruitmentReminders(
  payload: SendUpcomingRecruitmentRemindersPayload = {},
): Promise<SendUpcomingRecruitmentRemindersResponse> {
  const result = await callUpcomingRecruitmentReminders(payload);
  if (!result || !result.success) {
    throw new Error(result?.error || 'Failed to send upcoming recruitment activity reminders');
  }
  return result;
}

const SCHEDULABLE_RECRUITMENT_STEPS: RecruitmentStepNumber[] = [2, 3, 4, 5, 6];
const VISIBLE_RECRUITMENT_STAGE_STATUSES = ['scheduled', 'in_progress', 'completed'] as const;

type RawScheduledRecruitmentRow = {
  id: string;
  application_id: string;
  step_number: number;
  step_key: string;
  attempt_number: number;
  status: string;
  scheduled_at: string | null;
  assigned_reviewer_name: string | null;
  created_at: string;
  recruitment_applications:
    | {
        id: string;
        full_name: string;
        nickname: string;
        avatar_object_key: string | null;
        desired_role: string;
        confirmed_role: string | null;
        status: string;
      }
    | Array<{
        id: string;
        full_name: string;
        nickname: string;
        avatar_object_key: string | null;
        desired_role: string;
        confirmed_role: string | null;
        status: string;
      }>
    | null;
};

function isVisibleStageStatus(status: string): status is ScheduledRecruitmentEntry['status'] {
  return (VISIBLE_RECRUITMENT_STAGE_STATUSES as readonly string[]).includes(status);
}

/**
 * Fetches scheduled recruitment sessions (Steps 2–6) for the viewed month,
 * including both active scheduled/in-progress sessions and completed sessions.
 * Uses a ±1 day UTC buffer around the month boundaries and buckets dates in Asia/Manila time.
 */
export async function fetchHubCalendarScheduledRecruitments(
  year: number,
  monthIndex: number,
): Promise<ScheduledRecruitmentEntry[]> {
  // Buffer by 1 day on each side in UTC to cover Asia/Manila (+08:00) boundaries cleanly
  const rangeStart = new Date(Date.UTC(year, monthIndex, 0, 0, 0, 0)).toISOString();
  const rangeEnd = new Date(Date.UTC(year, monthIndex + 1, 2, 0, 0, 0)).toISOString();

  const { data, error } = await supabase
    .from('recruitment_pipeline_transactions')
    .select(
      `
      id,
      application_id,
      step_number,
      step_key,
      attempt_number,
      status,
      scheduled_at,
      assigned_reviewer_name,
      created_at,
      recruitment_applications!inner (
        id,
        full_name,
        nickname,
        avatar_object_key,
        desired_role,
        confirmed_role,
        status
      )
    `,
    )
    .in('step_number', SCHEDULABLE_RECRUITMENT_STEPS)
    .in('status', [...VISIBLE_RECRUITMENT_STAGE_STATUSES])
    .not('scheduled_at', 'is', null)
    .gte('scheduled_at', rangeStart)
    .lt('scheduled_at', rangeEnd)
    .order('scheduled_at', { ascending: true });

  if (error) {
    throw new Error(`Failed to fetch scheduled recruitments: ${error.message}`);
  }

  const rows = (data ?? []) as unknown as RawScheduledRecruitmentRow[];
  const monthPrefix = `${year}-${String(monthIndex + 1).padStart(2, '0')}-`;

  const entries: ScheduledRecruitmentEntry[] = [];
  for (const row of rows) {
    if (!row.scheduled_at || !isVisibleStageStatus(row.status)) continue;

    const app = Array.isArray(row.recruitment_applications)
      ? row.recruitment_applications[0]
      : row.recruitment_applications;
    if (!app) continue;

    const isoDate = toManilaIsoDateKey(row.scheduled_at);
    if (!isoDate || !isoDate.startsWith(monthPrefix)) continue;

    entries.push({
      transactionId: row.id,
      applicationId: row.application_id,
      stepNumber: row.step_number as RecruitmentStepNumber,
      stepKey: row.step_key as RecruitmentStepKey,
      attemptNumber: row.attempt_number,
      status: row.status,
      scheduledAt: row.scheduled_at,
      isoDate,
      assignedReviewerName: row.assigned_reviewer_name,
      fullName: app.full_name,
      nickname: app.nickname,
      avatarObjectKey: app.avatar_object_key,
      desiredRole: app.desired_role as RecruitmentRole,
      confirmedRole: (app.confirmed_role ?? null) as RecruitmentRole | null,
      applicationStatus: app.status as RecruitmentApplicationStatus,
      createdAt: row.created_at,
    });
  }

  return entries;
}
