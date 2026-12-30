import { createEdgeFunctionCaller } from '@/lib/infrastructure';

export type RecruitmentBriefMode = 'interview_prep' | 'evaluation_prep' | 'deployment_handoff';

export type ReadinessSignal = 'strong' | 'moderate' | 'needs_attention';

export interface SurveyGapToClarify {
  topic: string;
  questionRef: string;
  guidance: string;
}

export interface InterviewPrepBrief {
  mode: 'interview_prep';
  summary: string;
  highlights: string[];
  surveyGapsToClarify: SurveyGapToClarify[];
  suggestedQuestions: string[];
  watchouts: string[];
  generatedAt: string;
}

export interface EvaluationPrepBrief {
  mode: 'evaluation_prep';
  summary: string;
  strengths: string[];
  areasToObserve: string[];
  suggestedFocusPoints: string[];
  readinessSignal: ReadinessSignal;
  generatedAt: string;
}

export interface DeploymentHandoffBrief {
  mode: 'deployment_handoff';
  summary: string;
  roleFitNotes: string[];
  onboardingHighlights: string[];
  followUpItems: string[];
  generatedAt: string;
}

export type RecruitmentBrief = InterviewPrepBrief | EvaluationPrepBrief | DeploymentHandoffBrief;

export interface GenerateRecruitmentBriefPayload {
  applicationId: string;
  mode: RecruitmentBriefMode;
  forceRefresh?: boolean;
  readOnly?: boolean;
}

export interface GenerateRecruitmentBriefResponse {
  success: boolean;
  brief?: RecruitmentBrief | null;
  cached?: boolean;
  isStale?: boolean;
  error?: string;
}

export interface RecruitmentBriefResult {
  brief: RecruitmentBrief | null;
  cached: boolean;
  isStale: boolean;
}

const callGenerateRecruitmentBrief = createEdgeFunctionCaller<
  GenerateRecruitmentBriefPayload,
  GenerateRecruitmentBriefResponse
>('generate-recruitment-brief');

export async function generateRecruitmentBrief(
  payload: GenerateRecruitmentBriefPayload,
): Promise<RecruitmentBriefResult> {
  const response = await callGenerateRecruitmentBrief(payload);
  if (!response?.success) {
    throw new Error(response?.error || 'Failed to generate Hub AI recruitment brief');
  }
  if (!payload.readOnly && !response.brief) {
    throw new Error(response?.error || 'Failed to generate Hub AI recruitment brief');
  }
  return {
    brief: response.brief ?? null,
    cached: Boolean(response.cached),
    isStale: Boolean(response.isStale),
  };
}
