import { z } from '@/shared/validation.ts';

const reviewerAssignmentSchema = z.object({
  reviewer_id: z.string().uuid().optional().nullable(),
  reviewer_name: z.string().trim().max(150).optional().nullable(),
});

export const batchCompleteRecruitmentStepSchema = z.object({
  step_number: z.number().int().min(2, 'Only Steps 2 to 6 can be batch completed').max(6),
  application_ids: z
    .array(z.string().uuid('Invalid application ID'))
    .min(1, 'Select at least one scheduled applicant')
    .max(100, 'You can complete up to 100 applicants at a time'),
  reviewer_assignments: z.record(z.string().uuid(), reviewerAssignmentSchema).optional(),
  notes: z.string().trim().max(5000).optional().nullable(),
  override_endorsement_gate: z.boolean().optional().default(false),
});

export type BatchCompleteRecruitmentStepPayload = z.infer<
  typeof batchCompleteRecruitmentStepSchema
>;
