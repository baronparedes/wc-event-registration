import { tool } from 'ai';
import { z } from 'chat-zod';

import { describeDateRange, formatDate, getPhNow, resolveDateRange } from './timeframes.ts';
import type { ToolContext } from './types.ts';

const RECRUITMENT_STEP_LABELS: Record<number, string> = {
  2: 'Interview',
  3: 'Orientation',
  4: 'Observation',
  5: 'Evaluation',
  6: 'Prayer Coach Onboarding',
};

const EXCLUDED_APPLICATION_STATUSES = new Set(['archived', 'cancelled', 'declined', 'withdrawn']);

type EmbeddedApplication = {
  id: string;
  first_name: string;
  nickname: string;
  desired_role: string;
  confirmed_role: string | null;
  status: string;
  application_type: string;
};

type ScheduledTransactionRow = {
  id: string;
  application_id: string;
  step_number: number;
  step_key: string;
  status: string;
  scheduled_at: string | null;
  assigned_reviewer_id: string | null;
  attempt_number: number;
  recruitment_applications: EmbeddedApplication | EmbeddedApplication[] | null;
};

function getStepLabel(stepNumber: number): string {
  return RECRUITMENT_STEP_LABELS[stepNumber] ?? `Step ${stepNumber}`;
}

function buildApplicantDisplayLabel(firstName: string | null, nickname: string | null): string {
  const cleanFirst = firstName?.trim() ?? '';
  const cleanNick = nickname?.trim() ?? '';
  if (cleanFirst && cleanNick && cleanFirst.toLowerCase() !== cleanNick.toLowerCase()) {
    return `${cleanFirst} (${cleanNick})`;
  }
  return cleanFirst || cleanNick || 'Applicant';
}

function unwrapApplication(
  embedded: EmbeddedApplication | EmbeddedApplication[] | null,
): EmbeddedApplication | null {
  if (!embedded) return null;
  return Array.isArray(embedded) ? (embedded[0] ?? null) : embedded;
}

export function createGetUpcomingRecruitmentSessionsTool({ client, requestId }: ToolContext) {
  const schema = z.object({
    targetStartDate: z
      .string()
      .optional()
      .describe(
        'Start of the session date range in YYYY-MM-DD format. Resolve any natural-language timeframe to a concrete date before calling this tool.',
      ),
    targetEndDate: z
      .string()
      .optional()
      .describe(
        'End of the session date range in YYYY-MM-DD format. Resolve any natural-language timeframe to a concrete date before calling this tool.',
      ),
    stepNumber: z
      .number()
      .int()
      .min(2)
      .max(6)
      .optional()
      .describe(
        'Optional pipeline step filter (2=Interview, 3=Orientation, 4=Observation, 5=Evaluation, 6=Prayer Coach Onboarding).',
      ),
    onlyUnassigned: z
      .boolean()
      .optional()
      .describe('When true, return only sessions that do not have an assigned coach/reviewer.'),
  });

  return tool({
    description:
      'Retrieve upcoming scheduled recruitment sessions (interviews, orientations, observations, evaluations, onboarding) with assigned coach tokens and unassigned flags.',
    inputSchema: schema,
    execute: async ({ targetStartDate, targetEndDate, stepNumber, onlyUnassigned }) => {
      const now = getPhNow();
      const range = resolveDateRange(targetStartDate, targetEndDate, 'coming_sunday', now);

      console.log('[chat:tool:getUpcomingRecruitmentSessions] Executing', {
        targetStartDate,
        targetEndDate,
        stepNumber,
        onlyUnassigned,
        requestId,
      });

      if (!range) {
        return { error: 'Could not resolve a date range for the request.' };
      }

      const startIso = `${formatDate(range.start)}T00:00:00+08:00`;
      const endIso = `${formatDate(range.end)}T23:59:59+08:00`;

      let txQuery = client
        .from('recruitment_pipeline_transactions')
        .select(
          'id, application_id, step_number, step_key, status, scheduled_at, assigned_reviewer_id, attempt_number, recruitment_applications!inner(id, first_name, nickname, desired_role, confirmed_role, status, application_type)',
        )
        .eq('status', 'scheduled')
        .gte('scheduled_at', startIso)
        .lte('scheduled_at', endIso)
        .order('scheduled_at', { ascending: true });

      if (stepNumber !== undefined) {
        txQuery = txQuery.eq('step_number', stepNumber);
      }

      const { data: rawRows, error: txError } = await txQuery;
      if (txError) {
        console.error('[chat:tool:getUpcomingRecruitmentSessions] Query error', txError);
        return { error: txError.message };
      }

      const rows = (rawRows ?? []) as unknown as ScheduledTransactionRow[];

      const activeRows = rows.filter((row) => {
        const app = unwrapApplication(row.recruitment_applications);
        if (!app) return false;
        return !EXCLUDED_APPLICATION_STATUSES.has(app.status.toLowerCase());
      });

      const reviewerIds = [
        ...new Set(
          activeRows
            .map((row) => row.assigned_reviewer_id)
            .filter((id): id is string => Boolean(id)),
        ),
      ];

      const tokenByUserId = new Map<string, string>();
      if (reviewerIds.length > 0) {
        const { data: tokenRows, error: tokenError } = await client
          .from('user_tokens')
          .select('user_id, token')
          .in('user_id', reviewerIds);

        if (tokenError) {
          console.error(
            '[chat:tool:getUpcomingRecruitmentSessions] Token lookup error',
            tokenError,
          );
          return { error: tokenError.message };
        }

        for (const tokenRow of tokenRows ?? []) {
          if (tokenRow.user_id && tokenRow.token) {
            tokenByUserId.set(tokenRow.user_id, tokenRow.token);
          }
        }
      }

      const mappedSessions = activeRows.flatMap((row) => {
        const app = unwrapApplication(row.recruitment_applications);
        if (!app) return [];

        const resolvedCoachToken = row.assigned_reviewer_id
          ? (tokenByUserId.get(row.assigned_reviewer_id) ?? null)
          : null;
        const isUnassigned = !resolvedCoachToken;
        const coach = resolvedCoachToken ?? 'Unassigned';

        return [
          {
            transactionId: row.id,
            applicationId: app.id,
            displayLabel: buildApplicantDisplayLabel(app.first_name, app.nickname),
            role: app.confirmed_role?.trim() || app.desired_role,
            applicationType: app.application_type,
            stepNumber: row.step_number,
            stepLabel: getStepLabel(row.step_number),
            scheduledAt: row.scheduled_at,
            attemptNumber: row.attempt_number,
            coach,
            isUnassigned,
            link: `/admin/recruitment?applicationId=${app.id}`,
          },
        ];
      });

      const sessions = onlyUnassigned
        ? mappedSessions.filter((session) => session.isUnassigned)
        : mappedSessions;

      const unassignedCount = sessions.filter((session) => session.isUnassigned).length;

      return {
        timeframe: describeDateRange(range),
        stepNumber: stepNumber ?? null,
        onlyUnassigned: onlyUnassigned ?? false,
        totalSessions: sessions.length,
        unassignedCount,
        sessions,
      };
    },
  });
}
