import { tool } from 'ai';
import { z } from 'chat-zod';

import type { ToolContext } from './types.ts';

const RECRUITMENT_STEP_LABELS: Record<number, string> = {
  1: 'Registration and Biblical Survey',
  2: 'Interview',
  3: 'Orientation',
  4: 'Observation',
  5: 'Evaluation',
  6: 'Prayer Coach Onboarding',
  7: 'CCF VMT Registration',
  8: 'RFID and Service Commitments',
  9: 'Deployment',
};

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

function sanitizePostgrestFilterTerm(value: string): string {
  return value.replace(/[(),%]/g, '').trim();
}

export function createGetRecruitmentApplicantLookupTool({ client, requestId }: ToolContext) {
  const schema = z.object({
    query: z
      .string()
      .trim()
      .min(1)
      .describe('Applicant first name, nickname, or UUID applicationId to search for.'),
    status: z
      .enum(['active', 'on_hold', 'deployed', 'declined', 'withdrawn', 'archived'])
      .optional()
      .describe('Optional application status filter.'),
  });

  return tool({
    description:
      'Look up recruitment applicants by first name, nickname, or applicationId and return a non-PII summary of their pipeline progress, endorsement status, survey score, and next scheduled session.',
    inputSchema: schema,
    execute: async ({ query, status }) => {
      console.log('[chat:tool:getRecruitmentApplicantLookup] Executing', {
        query,
        status,
        requestId,
      });

      const trimmedQuery = query.trim();
      let appsQuery = client
        .from('recruitment_applications')
        .select(
          'id, first_name, nickname, status, application_type, current_step, desired_role, confirmed_role, dgroup_approval_id, survey_score, survey_total, created_at, updated_at, deployed_at',
        );

      if (UUID_REGEX.test(trimmedQuery)) {
        appsQuery = appsQuery.eq('id', trimmedQuery);
      } else {
        const safeTerm = sanitizePostgrestFilterTerm(trimmedQuery);
        if (!safeTerm) {
          return {
            count: 0,
            matches: [],
            note: 'Search query did not contain valid characters.',
          };
        }
        appsQuery = appsQuery.or(`first_name.ilike.%${safeTerm}%,nickname.ilike.%${safeTerm}%`);
      }

      if (status) {
        appsQuery = appsQuery.eq('status', status);
      }

      const { data: apps, error: appsError } = await appsQuery
        .order('updated_at', { ascending: false })
        .limit(10);

      if (appsError) {
        console.error('[chat:tool:getRecruitmentApplicantLookup] Query error', appsError);
        return { error: appsError.message };
      }

      const matchedApps = apps ?? [];
      if (matchedApps.length === 0) {
        return {
          count: 0,
          matches: [],
          note: `No recruitment applications found matching "${trimmedQuery}".`,
        };
      }

      const appIds = matchedApps.map((app) => app.id);
      const approvalIds = [
        ...new Set(
          matchedApps
            .map((app) => app.dgroup_approval_id)
            .filter((id): id is string => Boolean(id)),
        ),
      ];

      const [txRes, approvalRes] = await Promise.all([
        client
          .from('recruitment_pipeline_transactions')
          .select('id, application_id, step_number, step_key, status, scheduled_at, attempt_number')
          .in('application_id', appIds)
          .order('scheduled_at', { ascending: true }),
        approvalIds.length > 0
          ? client
              .from('approval_requests')
              .select('id, entity_id, status, decided_at, created_at')
              .in('id', approvalIds)
          : Promise.resolve({ data: [], error: null }),
      ]);

      if (txRes.error) {
        console.error('[chat:tool:getRecruitmentApplicantLookup] Transactions error', txRes.error);
        return { error: txRes.error.message };
      }

      if (approvalRes.error) {
        console.error(
          '[chat:tool:getRecruitmentApplicantLookup] Approvals error',
          approvalRes.error,
        );
        return { error: approvalRes.error.message };
      }

      const txsByAppId = new Map<
        string,
        Array<{
          id: string;
          step_number: number;
          step_key: string;
          status: string;
          scheduled_at: string | null;
          attempt_number: number;
        }>
      >();

      for (const tx of txRes.data ?? []) {
        const list = txsByAppId.get(tx.application_id) ?? [];
        list.push(tx);
        txsByAppId.set(tx.application_id, list);
      }

      const approvalById = new Map<string, { status: string }>();
      for (const approval of approvalRes.data ?? []) {
        approvalById.set(approval.id, { status: approval.status });
      }

      const matches = matchedApps.map((app) => {
        const appTxs = txsByAppId.get(app.id) ?? [];
        const scheduledTxs = appTxs
          .filter((tx) => tx.status === 'scheduled')
          .sort((a, b) => {
            const aTime = a.scheduled_at ? Date.parse(a.scheduled_at) : Number.MAX_SAFE_INTEGER;
            const bTime = b.scheduled_at ? Date.parse(b.scheduled_at) : Number.MAX_SAFE_INTEGER;
            return aTime - bTime;
          });

        const nextTx = scheduledTxs[0] ?? null;
        const nextScheduledSession = nextTx
          ? {
              stepNumber: nextTx.step_number,
              stepLabel: getStepLabel(nextTx.step_number),
              scheduledAt: nextTx.scheduled_at,
              attemptNumber: nextTx.attempt_number,
            }
          : null;

        const currentStepTxs = appTxs.filter((tx) => tx.step_number === app.current_step);
        const attemptCount =
          currentStepTxs.length > 0
            ? Math.max(...currentStepTxs.map((tx) => tx.attempt_number))
            : 0;

        const endorsementStatus = app.dgroup_approval_id
          ? (approvalById.get(app.dgroup_approval_id)?.status ?? 'pending')
          : 'not_requested';

        return {
          applicationId: app.id,
          displayLabel: buildApplicantDisplayLabel(app.first_name, app.nickname),
          status: app.status,
          applicationType: app.application_type,
          currentStep: app.current_step,
          currentStepLabel: getStepLabel(app.current_step),
          desiredRole: app.desired_role,
          confirmedRole: app.confirmed_role,
          endorsementStatus,
          surveyScore: app.survey_score,
          surveyTotal: app.survey_total,
          nextScheduledSession,
          attemptCount,
          link: `/admin/recruitment?applicationId=${app.id}`,
        };
      });

      return {
        count: matches.length,
        matches,
      };
    },
  });
}
