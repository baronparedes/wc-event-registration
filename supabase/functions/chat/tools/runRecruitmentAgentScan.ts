import { tool } from 'ai';
import { z } from 'chat-zod';

import {
  AgentNotConfiguredError,
  executeRecruitmentAgentScan,
} from '@/shared/recruitmentAgent/service.ts';

import type { ToolContext } from './types.ts';

export function createRunRecruitmentAgentScanTool({ client, requestId, userId }: ToolContext) {
  const schema = z.object({
    category: z
      .enum(['scheduling', 'follow_up', 'progression', 'screening'])
      .optional()
      .describe('Optional category to focus the scan on.'),
    stepNumber: z
      .number()
      .int()
      .min(1)
      .max(9)
      .optional()
      .describe('Optional pipeline step number (1-9) to scope the scan.'),
    role: z
      .string()
      .trim()
      .max(100)
      .optional()
      .describe('Optional volunteer role filter (e.g. "Usher", "Prayer Coach").'),
    focusPrompt: z
      .string()
      .trim()
      .max(300)
      .optional()
      .describe('Optional specific instruction or focus for the recruitment agent scan.'),
  });

  return tool({
    description:
      'Runs an on-demand Hub AI Recruitment Agent scan across active recruitment applications and stages prioritized, human-in-the-loop action proposals into the Review Queue (/admin/recruitment?tab=agent). Never mutates recruitment records directly.',
    inputSchema: schema,
    execute: async ({ category, stepNumber, role, focusPrompt }) => {
      console.log('[chat:tool:runRecruitmentAgentScan] Executing', {
        category,
        stepNumber,
        role,
        focusPrompt,
        requestId,
      });

      try {
        const result = await executeRecruitmentAgentScan({
          supabase: client,
          triggeredBy: userId ?? null,
          payload: {
            triggerSource: 'chat_tool',
            category,
            stepNumber,
            role,
            focusPrompt,
          },
        });

        const byCategory: Record<string, number> = {};
        for (const p of result.proposals) {
          byCategory[p.category] = (byCategory[p.category] ?? 0) + 1;
        }

        return {
          success: true,
          review_queue_url: '/admin/recruitment?tab=agent',
          run_id: result.run.id,
          applicants_scanned: result.run.applicants_scanned,
          proposals_created: result.run.proposals_created,
          executive_summary: result.run.executive_summary,
          proposals_by_category: byCategory,
          top_proposals: result.proposals.slice(0, 8).map((p) => ({
            priority: p.priority,
            category: p.category,
            action_type: p.action_type,
            title: p.title,
            rationale: p.rationale,
            required_permission: p.required_permission,
          })),
        };
      } catch (err) {
        if (err instanceof AgentNotConfiguredError) {
          return { error: err.message };
        }
        return {
          error: err instanceof Error ? err.message : 'Failed to run recruitment agent scan',
        };
      }
    },
  });
}
