import { tool } from 'ai';
import { z } from 'chat-zod';

import { describeDateRange, formatDate, getPhNow, resolveDateRange } from './timeframes.ts';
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

const MS_PER_DAY = 86_400_000;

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

function matchesRoleFilter(
  desiredRole: string | null,
  confirmedRole: string | null,
  roleFilter: string | undefined,
): boolean {
  const normalized = roleFilter?.trim().toLowerCase();
  if (!normalized) return true;
  const desired = desiredRole?.toLowerCase() ?? '';
  const confirmed = confirmedRole?.toLowerCase() ?? '';
  return desired.includes(normalized) || confirmed.includes(normalized);
}

export function createGetRecruitmentPipelineSummaryTool({ client, requestId }: ToolContext) {
  const schema = z.object({
    targetStartDate: z
      .string()
      .optional()
      .describe(
        'Start of the application date range in YYYY-MM-DD format. Resolve any natural-language timeframe to a concrete date before calling this tool.',
      ),
    targetEndDate: z
      .string()
      .optional()
      .describe(
        'End of the application date range in YYYY-MM-DD format. Resolve any natural-language timeframe to a concrete date before calling this tool.',
      ),
    role: z
      .string()
      .trim()
      .optional()
      .describe(
        'Optional role filter matching desired_role or confirmed_role (e.g. "Usher", "Prayer Coach").',
      ),
    staleDays: z
      .number()
      .int()
      .min(1)
      .default(14)
      .describe(
        'Minimum days without progress or with a pending DGroup endorsement before flagging an active applicant as stalled (default: 14).',
      ),
  });

  return tool({
    description:
      'Retrieve a summary of the volunteer recruitment pipeline, including counts by status, step, and role, deployment conversion rate, and stalled applicants.',
    inputSchema: schema,
    execute: async ({ targetStartDate, targetEndDate, role, staleDays = 14 }) => {
      const now = getPhNow();
      const range = resolveDateRange(targetStartDate, targetEndDate, 'none', now);

      console.log('[chat:tool:getRecruitmentPipelineSummary] Executing', {
        targetStartDate,
        targetEndDate,
        role,
        staleDays,
        requestId,
      });

      let appsQuery = client
        .from('recruitment_applications')
        .select(
          'id, first_name, nickname, status, application_type, current_step, desired_role, confirmed_role, dgroup_approval_id, created_at, updated_at, deployed_at',
        );

      if (range) {
        const startIso = `${formatDate(range.start)}T00:00:00+08:00`;
        const endIso = `${formatDate(range.end)}T23:59:59+08:00`;
        appsQuery = appsQuery.gte('created_at', startIso).lte('created_at', endIso);
      }

      const [appsRes, pendingApprovalsRes] = await Promise.all([
        appsQuery,
        client
          .from('approval_requests')
          .select('id, entity_id, status, created_at, updated_at')
          .eq('entity_type', 'recruitment_endorsement')
          .eq('status', 'pending'),
      ]);

      if (appsRes.error) {
        console.error(
          '[chat:tool:getRecruitmentPipelineSummary] Applications query error',
          appsRes.error,
        );
        return { error: appsRes.error.message };
      }

      if (pendingApprovalsRes.error) {
        console.error(
          '[chat:tool:getRecruitmentPipelineSummary] Pending approvals query error',
          pendingApprovalsRes.error,
        );
        return { error: pendingApprovalsRes.error.message };
      }

      const filteredApps = (appsRes.data ?? []).filter((app) =>
        matchesRoleFilter(app.desired_role, app.confirmed_role, role),
      );

      const pendingByApprovalId = new Map<string, { id: string; created_at: string }>();
      const pendingByEntityId = new Map<string, { id: string; created_at: string }>();

      for (const approval of pendingApprovalsRes.data ?? []) {
        pendingByApprovalId.set(approval.id, approval);
        pendingByEntityId.set(approval.entity_id, approval);
      }

      const countsByStatus: Record<string, number> = {};
      const stepCounts = new Map<number, number>();
      for (let step = 1; step <= 9; step += 1) {
        stepCounts.set(step, 0);
      }
      const countsByRole: Record<string, number> = {};

      let deployedCount = 0;
      let pendingEndorsementsCount = 0;
      const nowMs = Date.now();

      type StalledApplicant = {
        applicationId: string;
        displayLabel: string;
        currentStep: number;
        currentStepLabel: string;
        role: string;
        daysStalled: number;
        bottleneckReason: string;
        link: string;
      };

      const stalledApplicants: StalledApplicant[] = [];

      for (const app of filteredApps) {
        countsByStatus[app.status] = (countsByStatus[app.status] ?? 0) + 1;
        stepCounts.set(app.current_step, (stepCounts.get(app.current_step) ?? 0) + 1);

        const effectiveRole =
          app.confirmed_role?.trim() || app.desired_role?.trim() || 'Unspecified';
        countsByRole[effectiveRole] = (countsByRole[effectiveRole] ?? 0) + 1;

        if (app.status === 'deployed') {
          deployedCount += 1;
        }

        const pendingApproval =
          (app.dgroup_approval_id ? pendingByApprovalId.get(app.dgroup_approval_id) : undefined) ??
          pendingByEntityId.get(app.id);

        if (pendingApproval) {
          pendingEndorsementsCount += 1;
        }

        if (app.status === 'active') {
          const updatedAtMs = Date.parse(app.updated_at);
          const daysSinceUpdate = Number.isNaN(updatedAtMs)
            ? 0
            : Math.max(0, Math.floor((nowMs - updatedAtMs) / MS_PER_DAY));

          const endorsementCreatedMs = pendingApproval
            ? Date.parse(pendingApproval.created_at)
            : NaN;
          const daysPendingEndorsement =
            pendingApproval && !Number.isNaN(endorsementCreatedMs)
              ? Math.max(0, Math.floor((nowMs - endorsementCreatedMs) / MS_PER_DAY))
              : null;

          const isUpdateStalled = daysSinceUpdate >= staleDays;
          const isEndorsementStalled =
            daysPendingEndorsement !== null && daysPendingEndorsement >= staleDays;

          if (isUpdateStalled || isEndorsementStalled) {
            const stepLabel = getStepLabel(app.current_step);
            let bottleneckReason: string;
            if (isUpdateStalled && isEndorsementStalled) {
              bottleneckReason = `Pending DGroup Leader endorsement and no activity on Step ${app.current_step} (${stepLabel})`;
            } else if (isEndorsementStalled) {
              bottleneckReason = 'Pending DGroup Leader endorsement';
            } else {
              bottleneckReason = `No pipeline activity on Step ${app.current_step} (${stepLabel})`;
            }

            stalledApplicants.push({
              applicationId: app.id,
              displayLabel: buildApplicantDisplayLabel(app.first_name, app.nickname),
              currentStep: app.current_step,
              currentStepLabel: stepLabel,
              role: effectiveRole,
              daysStalled: Math.max(daysSinceUpdate, daysPendingEndorsement ?? 0),
              bottleneckReason,
              link: `/admin/recruitment?applicationId=${app.id}`,
            });
          }
        }
      }

      stalledApplicants.sort((a, b) => b.daysStalled - a.daysStalled);

      const totalApplications = filteredApps.length;
      const conversionRate =
        totalApplications > 0 ? Number(((deployedCount / totalApplications) * 100).toFixed(1)) : 0;

      const countsByStep = Array.from({ length: 9 }, (_, index) => {
        const stepNumber = index + 1;
        return {
          stepNumber,
          stepLabel: getStepLabel(stepNumber),
          count: stepCounts.get(stepNumber) ?? 0,
        };
      });

      return {
        timeframe: range ? describeDateRange(range) : null,
        roleFilter: role ?? null,
        staleDays,
        totalApplications,
        deployedCount,
        conversionRate,
        pendingEndorsementsCount,
        countsByStatus,
        countsByStep,
        countsByRole,
        stalledCount: stalledApplicants.length,
        stalledApplicants,
      };
    },
  });
}
