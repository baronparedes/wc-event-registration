import { z } from '@/shared/validation.ts';

export const cronUpcomingRecruitmentRemindersPayloadSchema = z
  .object({
    sunday_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'sunday_date must be formatted as YYYY-MM-DD')
      .optional(),
    force: z.boolean().optional(),
  })
  .optional();

export type CronUpcomingRecruitmentRemindersPayload = NonNullable<
  z.infer<typeof cronUpcomingRecruitmentRemindersPayloadSchema>
>;

export interface ScheduledRecruitmentActivity {
  transactionId: string;
  applicationId: string;
  authUserId: string | null;
  accessToken: string | null;
  applicantEmail: string;
  applicantName: string;
  role: string;
  stepNumber: number;
  stepLabel: string;
  scheduledAt: string;
  timeLabel: string;
  assignedReviewerId: string | null;
  assignedReviewerName: string | null;
}

export interface CoachActivityGroup {
  coachId: string;
  coachName: string;
  activities: ScheduledRecruitmentActivity[];
}

export interface ResolvedCoachContact {
  email: string;
  name?: string;
  authUserId: string | null;
}
