import { createEdgeFunctionCaller } from '@/lib/infrastructure';

export type RecruitmentDraftMode = 'applicant_nudge' | 'endorsement_reminder' | 'coaching_feedback';

export type RecruitmentDraftTone = 'encouraging' | 'pastoral' | 'direct';

export type RecruitmentDraftOutcomeIntent = 'complete' | 'repeat_step' | 'return_to_previous';

export interface OutreachDraft {
  mode: 'applicant_nudge' | 'endorsement_reminder';
  viber: string;
  sms: string;
  email: {
    subject: string;
    body: string;
  };
}

export interface CoachingFeedbackDraft {
  mode: 'coaching_feedback';
  feedback: string;
  keyPoints: string[];
}

export type RecruitmentDraft = OutreachDraft | CoachingFeedbackDraft;

export interface GenerateRecruitmentDraftPayload {
  applicationId: string;
  mode: RecruitmentDraftMode;
  tone?: RecruitmentDraftTone;
  stepNumber?: number;
  rawNotes?: string;
  outcomeIntent?: RecruitmentDraftOutcomeIntent;
}

export interface GenerateRecruitmentDraftResponse {
  success: boolean;
  draft: RecruitmentDraft;
  error?: string;
}

const callGenerateRecruitmentDraft = createEdgeFunctionCaller<
  GenerateRecruitmentDraftPayload,
  GenerateRecruitmentDraftResponse
>('generate-recruitment-draft');

export async function generateRecruitmentDraft(
  payload: GenerateRecruitmentDraftPayload,
): Promise<GenerateRecruitmentDraftResponse> {
  const response = await callGenerateRecruitmentDraft(payload);

  if (!response?.success || !response.draft) {
    throw new Error(response?.error || 'Failed to generate recruitment draft');
  }

  return response;
}
