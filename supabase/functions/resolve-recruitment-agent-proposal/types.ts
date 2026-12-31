import { proposedPayloadSchema } from '@/shared/recruitmentAgent/types.ts';
import { z } from '@/shared/validation.ts';

export const resolveRecruitmentAgentProposalSchema = z.object({
  decision: z.enum(['approve', 'dismiss']),
  proposalIds: z.array(z.string().uuid()).min(1, 'Select at least one proposal').max(25),
  editedPayloads: z.record(z.string().uuid(), proposedPayloadSchema).optional(),
});

export type ResolveRecruitmentAgentProposalRequest = z.infer<
  typeof resolveRecruitmentAgentProposalSchema
>;

export interface ProposalResolutionOutcome {
  proposalId: string;
  status: 'executed' | 'dismissed' | 'failed';
  message: string;
  result?: Record<string, unknown>;
}
