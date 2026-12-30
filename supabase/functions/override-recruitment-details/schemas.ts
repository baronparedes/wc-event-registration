import { z } from '@/shared/validation.ts';

export const STEP_KEY_BY_NUMBER = {
  1: 'register',
  2: 'interview',
  3: 'orientation',
  4: 'observation',
  5: 'evaluation',
  6: 'onboarding',
  7: 'vmt_registration',
  8: 'rfid_releasing',
  9: 'deployment',
} as const;

export const recruitmentRoleSchema = z.enum([
  'Prayer Coach',
  'Usher',
  'Backroom Support',
  'IMT Support',
  'VMT Support',
]);

export const applicationStatusSchema = z.enum([
  'active',
  'archived',
  'on_hold',
  'deployed',
  'declined',
  'withdrawn',
]);

export const pipelineStepStatusSchema = z.enum([
  'locked',
  'pending',
  'scheduled',
  'in_progress',
  'completed',
  'skipped',
  'declined',
]);

export const applicationOverrideSchema = z.object({
  status: applicationStatusSchema.optional(),
  current_step: z.number().int().min(1).max(9).optional(),
  desired_role: recruitmentRoleSchema.optional(),
  confirmed_role: recruitmentRoleSchema.nullable().optional(),
});

export const stepOverrideSchema = z.object({
  step_number: z.number().int().min(1).max(9),
  status: pipelineStepStatusSchema,
  scheduled_at: z.string().datetime({ offset: true }).nullable().optional(),
  completed_at: z.string().datetime({ offset: true }).nullable().optional(),
  assigned_reviewer_id: z.string().uuid().nullable().optional(),
  assigned_reviewer_name: z.string().trim().max(150).nullable().optional(),
  notes: z.string().trim().max(5000).nullable().optional(),
});

export const overrideRecruitmentDetailsSchema = z
  .object({
    application_id: z.string().uuid(),
    override_reason: z
      .string()
      .trim()
      .min(3, 'Override reason must be at least 3 characters')
      .max(1000, 'Override reason must be 1000 characters or fewer'),
    application_updates: applicationOverrideSchema.optional(),
    step_overrides: z.array(stepOverrideSchema).max(9).optional(),
  })
  .superRefine((payload, ctx) => {
    const hasAppUpdates =
      payload.application_updates !== undefined &&
      Object.values(payload.application_updates).some((value) => value !== undefined);
    const hasStepOverrides = (payload.step_overrides?.length ?? 0) > 0;

    if (!hasAppUpdates && !hasStepOverrides) {
      ctx.addIssue({
        code: 'custom',
        message: 'At least one application update or step override is required',
        path: ['application_updates'],
      });
    }

    if (payload.step_overrides) {
      const seen = new Set<number>();
      for (const [index, item] of payload.step_overrides.entries()) {
        if (seen.has(item.step_number)) {
          ctx.addIssue({
            code: 'custom',
            message: `Duplicate override for step ${item.step_number}`,
            path: ['step_overrides', index, 'step_number'],
          });
        }
        seen.add(item.step_number);
      }
    }
  });

export type OverrideRecruitmentDetailsPayload = z.infer<typeof overrideRecruitmentDetailsSchema>;
export type StepOverridePayload = z.infer<typeof stepOverrideSchema>;
