import type { TimeSlot } from '@/hooks/domain/members';
import { createEdgeFunctionCaller } from '@/lib/infrastructure';

import type { StandInCandidateInput } from './standIn';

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
