import { z } from '@/shared/validation.ts';

export const recruitmentBriefModeSchema = z.enum([
  'interview_prep',
  'evaluation_prep',
  'deployment_handoff',
]);

export type RecruitmentBriefMode = z.infer<typeof recruitmentBriefModeSchema>;

export const generateRecruitmentBriefPayloadSchema = z.object({
  applicationId: z.string().uuid('Valid applicationId UUID is required'),
  mode: recruitmentBriefModeSchema,
  forceRefresh: z.boolean().optional().default(false),
  readOnly: z.boolean().optional().default(false),
});

export type GenerateRecruitmentBriefPayload = z.infer<typeof generateRecruitmentBriefPayloadSchema>;

export interface RecruitmentBriefResult {
  brief: RecruitmentBrief | null;
  cached: boolean;
  isStale: boolean;
}

export const surveyGapToClarifySchema = z.object({
  topic: z.string().min(1),
  questionRef: z.string().min(1),
  guidance: z.string().min(1),
});

export type SurveyGapToClarify = z.infer<typeof surveyGapToClarifySchema>;

export const interviewPrepBriefSchema = z.object({
  mode: z.literal('interview_prep'),
  summary: z.string().min(1),
  highlights: z.array(z.string()),
  surveyGapsToClarify: z.array(surveyGapToClarifySchema),
  suggestedQuestions: z.array(z.string()),
  watchouts: z.array(z.string()),
  generatedAt: z.string().min(1),
});

export type InterviewPrepBrief = z.infer<typeof interviewPrepBriefSchema>;

export const readinessSignalSchema = z.enum(['strong', 'moderate', 'needs_attention']);

export type ReadinessSignal = z.infer<typeof readinessSignalSchema>;

export const evaluationPrepBriefSchema = z.object({
  mode: z.literal('evaluation_prep'),
  summary: z.string().min(1),
  strengths: z.array(z.string()),
  areasToObserve: z.array(z.string()),
  suggestedFocusPoints: z.array(z.string()),
  readinessSignal: readinessSignalSchema,
  generatedAt: z.string().min(1),
});

export type EvaluationPrepBrief = z.infer<typeof evaluationPrepBriefSchema>;

export const deploymentHandoffBriefSchema = z.object({
  mode: z.literal('deployment_handoff'),
  summary: z.string().min(1),
  roleFitNotes: z.array(z.string()),
  onboardingHighlights: z.array(z.string()),
  followUpItems: z.array(z.string()),
  generatedAt: z.string().min(1),
});

export type DeploymentHandoffBrief = z.infer<typeof deploymentHandoffBriefSchema>;

export const recruitmentBriefSchema = z.discriminatedUnion('mode', [
  interviewPrepBriefSchema,
  evaluationPrepBriefSchema,
  deploymentHandoffBriefSchema,
]);

export type RecruitmentBrief = z.infer<typeof recruitmentBriefSchema>;

export interface SanitizedSurveyMissedItem {
  questionRef: string;
  prompt: string;
  applicantAnswer: string;
  expectedAnswer: string;
  explanation?: string;
}

export interface SanitizedRecruitmentContext {
  applicationType: string;
  status: string;
  currentStep: number;
  desiredRole: string;
  confirmedRole: string | null;
  sourceMemberRole: string | null;
  lifeStage: string;
  gender: string;
  vmtRegistered: boolean;
  serviceCommitments: Record<string, unknown>;
  spiritualBackground: Record<string, unknown>;
  dgroupSummary: {
    isMember?: boolean;
    consistent?: boolean;
    duration?: string;
    hasEndorsementRequested: boolean;
  };
  survey: {
    score: number;
    total: number;
    missedItems: SanitizedSurveyMissedItem[];
  };
  endorsement: {
    status: string;
    decisionNotes: string | null;
    overriddenByAdmin: boolean;
    attestationSummary: Record<string, unknown>;
  } | null;
  timelineSummary: Array<{
    stepNumber: number;
    stepKey: string;
    attemptNumber: number;
    status: string;
    notes: string | null;
  }>;
  stepNotes: Array<{
    stepNumber: number;
    authorRole: string | null;
    content: string;
  }>;
  interviewSheets: Array<{
    attemptNumber: number;
    status: string;
    recommendation: string | null;
    overallRemarks: string | null;
    checklistSummary: Array<{
      key: string;
      answer: string | null;
      remarks: string;
    }>;
    questionNotes: Array<{
      key: string;
      notes: string;
      selectedMethods?: string[];
    }>;
  }>;
  evaluationSheets: Array<{
    attemptNumber: number;
    role: string;
    status: string;
    computedRating: number | null;
    computedRecommendation: string | null;
    recommendation: string | null;
    comments: string | null;
    ratedItemsCount: number;
  }>;
}
