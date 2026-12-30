import { z } from '@/shared/validation.ts';

export const recruitmentDraftModeSchema = z.enum([
  'applicant_nudge',
  'endorsement_reminder',
  'coaching_feedback',
]);
export type RecruitmentDraftMode = z.infer<typeof recruitmentDraftModeSchema>;

export const recruitmentDraftToneSchema = z.enum(['encouraging', 'pastoral', 'direct']);
export type RecruitmentDraftTone = z.infer<typeof recruitmentDraftToneSchema>;

export const recruitmentDraftOutcomeIntentSchema = z.enum([
  'complete',
  'repeat_step',
  'return_to_previous',
]);
export type RecruitmentDraftOutcomeIntent = z.infer<typeof recruitmentDraftOutcomeIntentSchema>;

export const generateRecruitmentDraftPayloadSchema = z.object({
  applicationId: z.string().uuid('Valid application ID is required'),
  mode: recruitmentDraftModeSchema,
  tone: recruitmentDraftToneSchema.optional().default('encouraging'),
  stepNumber: z.number().int().min(1).max(9).optional(),
  rawNotes: z.string().max(2000, 'Notes exceed maximum length of 2000 characters').optional(),
  outcomeIntent: recruitmentDraftOutcomeIntentSchema.optional(),
});

export type GenerateRecruitmentDraftPayload = z.infer<typeof generateRecruitmentDraftPayloadSchema>;

export const outreachEmailDraftSchema = z.object({
  subject: z.string().min(1),
  body: z.string().min(1),
});

export const applicantNudgeDraftSchema = z.object({
  mode: z.literal('applicant_nudge'),
  viber: z.string().min(1),
  sms: z.string().min(1),
  email: outreachEmailDraftSchema,
});

export const endorsementReminderDraftSchema = z.object({
  mode: z.literal('endorsement_reminder'),
  viber: z.string().min(1),
  sms: z.string().min(1),
  email: outreachEmailDraftSchema,
});

export const outreachDraftSchema = z.discriminatedUnion('mode', [
  applicantNudgeDraftSchema,
  endorsementReminderDraftSchema,
]);
export type OutreachDraft = z.infer<typeof outreachDraftSchema>;

export const coachingFeedbackDraftSchema = z.object({
  mode: z.literal('coaching_feedback'),
  feedback: z.string().min(1),
  keyPoints: z.array(z.string().min(1)),
});
export type CoachingFeedbackDraft = z.infer<typeof coachingFeedbackDraftSchema>;

export const recruitmentDraftSchema = z.discriminatedUnion('mode', [
  applicantNudgeDraftSchema,
  endorsementReminderDraftSchema,
  coachingFeedbackDraftSchema,
]);
export type RecruitmentDraft = z.infer<typeof recruitmentDraftSchema>;

export interface AnonymizedEvaluationSummary {
  computedRating: number | null;
  computedRecommendation: string | null;
  recommendation: string | null;
  ratedItemsCount: number;
  totalScore: number | null;
  attemptNumber: number;
  status: string;
}

export interface AnonymizedInterviewSummary {
  recommendation: string | null;
  status: string;
  attemptNumber: number;
}

/**
 * Strictly PII-free recruitment context passed to Gemini.
 * Never includes applicant names, leader names, emails, phone numbers, or addresses.
 */
export interface AnonymizedRecruitmentContext {
  role: string;
  applicationType: string;
  applicationStatus: string;
  currentStepNumber: number;
  currentStepTitle: string;
  targetStepNumber: number;
  targetStepTitle: string;
  daysStalled: number;
  latestStepStatus: string | null;
  scheduledAt: string | null;
  attemptNumber: number;
  endorsementStatus: string | null;
  endorsementPendingDays: number | null;
  surveyScoreSummary: string | null;
  evaluationSummary: AnonymizedEvaluationSummary | null;
  interviewSummary: AnonymizedInterviewSummary | null;
  rawNotes?: string;
  outcomeIntent?: RecruitmentDraftOutcomeIntent;
}
