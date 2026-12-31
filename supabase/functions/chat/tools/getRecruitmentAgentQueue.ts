import { tool } from 'ai';
import { z } from 'chat-zod';

import type { ToolContext } from './types.ts';

function buildApplicantDisplayLabel(firstName: string | null, nickname: string | null): string {
  const cleanFirst = firstName?.trim() ?? '';
  const cleanNick = nickname?.trim() ?? '';
  if (cleanFirst && cleanNick && cleanFirst.toLowerCase() !== cleanNick.toLowerCase()) {
    return `${cleanFirst} (${cleanNick})`;
  }
  return cleanFirst || cleanNick || 'Applicant';
}

export function createGetRecruitmentAgentQueueTool({ client, requestId }: ToolContext) {
  const schema = z.object({
    status: z
      .enum(['pending', 'executed', 'dismissed', 'failed'])
      .optional()
      .default('pending')
      .describe('Proposal status to filter by. Defaults to "pending".'),
    category: z
      .enum(['scheduling', 'follow_up', 'progression', 'screening'])
      .optional()
      .describe('Optional agent workflow category filter.'),
    priority: z.enum(['high', 'medium', 'low']).optional().describe('Optional priority filter.'),
    limit: z
      .number()
      .int()
      .min(1)
      .max(25)
      .optional()
      .default(15)
      .describe('Maximum number of proposals to return (default 15).'),
  });

  return tool({
    description:
      'Lists Hub AI Recruitment Agent proposals in the review queue along with the latest pipeline scan summary. Never exposes applicant email, phone, or last name PII.',
    inputSchema: schema,
    execute: async ({ status, category, priority, limit }) => {
      console.log('[chat:tool:getRecruitmentAgentQueue] Executing', {
        status,
        category,
        priority,
        limit,
        requestId,
      });

      const [latestRunResult, proposalsResult] = await Promise.all([
        client
          .from('recruitment_agent_runs')
          .select(
            'id, status, executive_summary, applicants_scanned, proposals_created, created_at, completed_at',
          )
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
        (() => {
          let query = client
            .from('recruitment_agent_proposals')
            .select(
              'id, application_id, category, action_type, priority, status, title, rationale, required_permission, created_at',
            )
            .eq('status', status ?? 'pending')
            .order('created_at', { ascending: false })
            .limit(limit ?? 15);

          if (category) query = query.eq('category', category);
          if (priority) query = query.eq('priority', priority);
          return query;
        })(),
      ]);

      if (proposalsResult.error) {
        return { error: proposalsResult.error.message };
      }

      const proposals = proposalsResult.data ?? [];
      const appIds = [
        ...new Set(
          proposals.map((p) => p.application_id).filter((id): id is string => Boolean(id)),
        ),
      ];

      const appLabelMap = new Map<string, string>();
      if (appIds.length > 0) {
        const { data: apps } = await client
          .from('recruitment_applications')
          .select('id, first_name, nickname')
          .in('id', appIds);

        for (const app of apps ?? []) {
          appLabelMap.set(app.id, buildApplicantDisplayLabel(app.first_name, app.nickname));
        }
      }

      return {
        review_queue_url: '/admin/recruitment?tab=agent',
        latest_run: latestRunResult.data
          ? {
              status: latestRunResult.data.status,
              executive_summary: latestRunResult.data.executive_summary,
              applicants_scanned: latestRunResult.data.applicants_scanned,
              proposals_created: latestRunResult.data.proposals_created,
              scanned_at: latestRunResult.data.completed_at ?? latestRunResult.data.created_at,
            }
          : null,
        count: proposals.length,
        proposals: proposals.map((p) => ({
          id: p.id,
          category: p.category,
          action_type: p.action_type,
          priority: p.priority,
          status: p.status,
          title: p.title,
          rationale: p.rationale,
          required_permission: p.required_permission,
          applicant_label: p.application_id
            ? (appLabelMap.get(p.application_id) ?? 'Applicant')
            : 'Cohort / Multiple Applicants',
          applicant_url: p.application_id
            ? `/admin/recruitment?applicationId=${p.application_id}`
            : '/admin/recruitment?tab=agent',
          created_at: p.created_at,
        })),
      };
    },
  });
}
