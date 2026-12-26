import { z } from '@/shared/validation.ts';

const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000;

export function isSundayInManila(isoDateTime: string): boolean {
  const parsed = new Date(isoDateTime);
  if (Number.isNaN(parsed.getTime())) return false;
  const manilaDate = new Date(parsed.getTime() + MANILA_OFFSET_MS);
  return manilaDate.getUTCDay() === 0;
}

export const batchScheduleOrientationSchema = z.object({
  application_ids: z
    .array(z.string().uuid('Invalid application ID'))
    .min(1, 'Select at least one eligible applicant')
    .max(100, 'You can schedule up to 100 applicants at a time'),
  scheduled_at: z
    .string()
    .datetime({ offset: true, message: 'A valid orientation date and time is required' })
    .refine(isSundayInManila, 'Orientation date must fall on a Sunday'),
  assigned_reviewer_id: z.string().uuid().optional().nullable(),
  assigned_reviewer_name: z.string().trim().max(150).optional().nullable(),
});

export type BatchScheduleOrientationPayload = z.infer<typeof batchScheduleOrientationSchema>;
