import {
  type DeploymentHandoffBrief,
  type EvaluationPrepBrief,
  type InterviewPrepBrief,
  type ReadinessSignal,
  type RecruitmentBrief,
  type RecruitmentBriefMode,
  type SanitizedRecruitmentContext,
  type SanitizedSurveyMissedItem,
  deploymentHandoffBriefSchema,
  evaluationPrepBriefSchema,
  interviewPrepBriefSchema,
} from './types.ts';

const EMAIL_PATTERN = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const PHONE_PATTERN = /(?:\+?\d[\d\s().-]{7,}\d)/g;

const PII_KEY_PATTERN =
  /(email|phone|mobile|contact|address|street|barangay|city|zip|postal|birth|dob|emergency|name|nickname|first_name|last_name|middle_name|full_name|leader_name|leader_email|leader_phone|access_token|rfid|vmt_id)/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Redacts emails, phone numbers, and any known applicant name tokens from free-text fields.
 */
export function scrubPiiText(text: string, blockedTokens: string[] = []): string {
  let scrubbed = text.replace(EMAIL_PATTERN, '[REDACTED]').replace(PHONE_PATTERN, '[REDACTED]');

  for (const token of blockedTokens) {
    const trimmed = token.trim();
    if (trimmed.length < 2) continue;
    const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`\\b${escaped}\\b`, 'gi');
    scrubbed = scrubbed.replace(regex, 'the applicant');
  }

  return scrubbed.trim();
}

function sanitizeJsonRecord(
  input: unknown,
  blockedTokens: string[],
  depth = 0,
): Record<string, unknown> {
  if (!isRecord(input) || depth > 3) return {};

  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (PII_KEY_PATTERN.test(key)) continue;

    if (typeof value === 'string') {
      const cleaned = scrubPiiText(value, blockedTokens);
      if (cleaned) out[key] = cleaned.slice(0, 600);
    } else if (typeof value === 'number' || typeof value === 'boolean') {
      out[key] = value;
    } else if (Array.isArray(value)) {
      const cleanedList = value
        .slice(0, 20)
        .map((item) => {
          if (typeof item === 'string') return scrubPiiText(item, blockedTokens).slice(0, 200);
          if (typeof item === 'number' || typeof item === 'boolean') return item;
          return null;
        })
        .filter((item) => item !== null && item !== '');
      if (cleanedList.length > 0) out[key] = cleanedList;
    } else if (isRecord(value)) {
      const nested = sanitizeJsonRecord(value, blockedTokens, depth + 1);
      if (Object.keys(nested).length > 0) out[key] = nested;
    }
  }
  return out;
}

export interface RawRecruitmentBriefData {
  application: {
    application_type: string;
    status: string;
    current_step: number;
    desired_role: string;
    confirmed_role: string | null;
    source_member_role: string | null;
    life_stage: string;
    gender: string;
    vmt_registered: boolean;
    full_name?: string | null;
    first_name?: string | null;
    last_name?: string | null;
    middle_name?: string | null;
    nickname?: string | null;
    email?: string | null;
    phone?: string | null;
    date_of_birth?: string | null;
    dgroup_approval_id?: string | null;
    service_commitments: unknown;
    spiritual_background: unknown;
    dgroup_info: unknown;
    survey_answers: unknown;
    survey_score: number;
    survey_total: number;
  };
  transactions: Array<{
    step_number: number;
    step_key: string;
    attempt_number: number;
    status: string;
    notes: string | null;
  }>;
  stepNotes: Array<{
    step_number: number;
    author_role: string | null;
    content: string;
  }>;
  interviewSheets: Array<{
    attempt_number: number;
    status: string;
    recommendation: string | null;
    overall_remarks: string | null;
    checklist_responses: unknown;
    question_responses: unknown;
  }>;
  evaluationSheets: Array<{
    attempt_number: number;
    role: string;
    status: string;
    computed_rating: number | null;
    computed_recommendation: string | null;
    recommendation: string | null;
    comments: string | null;
    rated_items_count: number;
  }>;
  endorsement: {
    status: string;
    decision_notes: string | null;
    metadata: unknown;
  } | null;
  recruitmentSettings: unknown;
}

interface SurveyQuestionSetting {
  field_key?: string;
  label?: string;
  correct_answer?: string;
  explanation?: string;
}

function extractMissedSurveyItems(
  surveyAnswers: unknown,
  recruitmentSettings: unknown,
  blockedTokens: string[],
): SanitizedSurveyMissedItem[] {
  if (!isRecord(surveyAnswers)) return [];

  const settingsRecord = isRecord(recruitmentSettings) ? recruitmentSettings : {};
  const rawQuestions = Array.isArray(settingsRecord.survey_questions)
    ? (settingsRecord.survey_questions as SurveyQuestionSetting[])
    : [];

  const missed: SanitizedSurveyMissedItem[] = [];

  for (let i = 0; i < rawQuestions.length; i++) {
    const q = rawQuestions[i];
    if (!q || typeof q.field_key !== 'string' || typeof q.correct_answer !== 'string') continue;
    const rawAns = surveyAnswers[q.field_key];
    if (rawAns === undefined || rawAns === null) continue;

    const applicantAnswer = String(rawAns).trim().toLowerCase();
    const expectedAnswer = q.correct_answer.trim().toLowerCase();
    if (applicantAnswer && applicantAnswer !== expectedAnswer) {
      missed.push({
        questionRef: `Q${i + 1} (${q.field_key})`,
        prompt: scrubPiiText(q.label ?? q.field_key, blockedTokens).slice(0, 300),
        applicantAnswer,
        expectedAnswer,
        ...(q.explanation
          ? { explanation: scrubPiiText(q.explanation, blockedTokens).slice(0, 300) }
          : {}),
      });
    }
  }

  return missed;
}

/**
 * Transforms raw recruitment records into a strictly PII-free context object.
 * Excludes email, phone, address, emergency contact, DOB, and all personal names.
 */
export function sanitizeRecruitmentContext(
  raw: RawRecruitmentBriefData,
): SanitizedRecruitmentContext {
  const { application } = raw;

  const blockedTokens: string[] = [
    application.full_name ?? '',
    application.first_name ?? '',
    application.last_name ?? '',
    application.middle_name ?? '',
    application.nickname ?? '',
    application.email ?? '',
    application.phone ?? '',
  ].filter((t) => t.trim().length > 0);

  const dgroupRaw = isRecord(application.dgroup_info) ? application.dgroup_info : {};
  const dgroupSummary: SanitizedRecruitmentContext['dgroupSummary'] = {
    ...(typeof dgroupRaw.is_member === 'boolean' ? { isMember: dgroupRaw.is_member } : {}),
    ...(typeof dgroupRaw.is_dgroup_member === 'boolean'
      ? { isMember: dgroupRaw.is_dgroup_member }
      : {}),
    ...(typeof dgroupRaw.is_consistent === 'boolean'
      ? { consistent: dgroupRaw.is_consistent }
      : {}),
    ...(typeof dgroupRaw.consistent === 'boolean' ? { consistent: dgroupRaw.consistent } : {}),
    ...(typeof dgroupRaw.duration === 'string' && dgroupRaw.duration.trim()
      ? { duration: scrubPiiText(dgroupRaw.duration, blockedTokens).slice(0, 120) }
      : {}),
    hasEndorsementRequested: Boolean(application.dgroup_approval_id),
  };

  let endorsement: SanitizedRecruitmentContext['endorsement'] = null;
  if (raw.endorsement) {
    const meta = isRecord(raw.endorsement.metadata) ? raw.endorsement.metadata : {};
    let attestationRaw: unknown = meta.attestation_answers;
    if (typeof attestationRaw === 'string') {
      try {
        attestationRaw = JSON.parse(attestationRaw);
      } catch {
        attestationRaw = null;
      }
    }
    endorsement = {
      status: raw.endorsement.status,
      decisionNotes: raw.endorsement.decision_notes
        ? scrubPiiText(raw.endorsement.decision_notes, blockedTokens).slice(0, 600)
        : null,
      overriddenByAdmin: Boolean(meta.overridden_by_admin),
      attestationSummary: sanitizeJsonRecord(attestationRaw, blockedTokens),
    };
  }

  const timelineSummary = raw.transactions.slice(0, 25).map((tx) => ({
    stepNumber: tx.step_number,
    stepKey: tx.step_key,
    attemptNumber: tx.attempt_number,
    status: tx.status,
    notes: tx.notes ? scrubPiiText(tx.notes, blockedTokens).slice(0, 400) : null,
  }));

  const stepNotes = raw.stepNotes.slice(0, 25).map((note) => ({
    stepNumber: note.step_number,
    authorRole: note.author_role,
    content: scrubPiiText(note.content, blockedTokens).slice(0, 500),
  }));

  const interviewSheets = raw.interviewSheets.slice(0, 5).map((sheet) => {
    const checklistSummary: Array<{ key: string; answer: string | null; remarks: string }> = [];
    if (isRecord(sheet.checklist_responses)) {
      for (const [key, val] of Object.entries(sheet.checklist_responses)) {
        if (!isRecord(val)) continue;
        const answer = typeof val.answer === 'string' ? val.answer : null;
        const remarks =
          typeof val.remarks === 'string'
            ? scrubPiiText(val.remarks, blockedTokens).slice(0, 300)
            : '';
        if (answer !== null || remarks) {
          checklistSummary.push({ key, answer, remarks });
        }
      }
    }

    const questionNotes: Array<{ key: string; notes: string; selectedMethods?: string[] }> = [];
    if (isRecord(sheet.question_responses)) {
      for (const [key, val] of Object.entries(sheet.question_responses)) {
        if (!isRecord(val)) continue;
        const notes =
          typeof val.notes === 'string' ? scrubPiiText(val.notes, blockedTokens).slice(0, 400) : '';
        const selectedMethods = Array.isArray(val.selected_methods)
          ? val.selected_methods
              .filter((m): m is string => typeof m === 'string' && m.trim().length > 0)
              .map((m) => scrubPiiText(m, blockedTokens).slice(0, 100))
          : undefined;
        if (notes || (selectedMethods && selectedMethods.length > 0)) {
          questionNotes.push({
            key,
            notes,
            ...(selectedMethods && selectedMethods.length > 0 ? { selectedMethods } : {}),
          });
        }
      }
    }

    return {
      attemptNumber: sheet.attempt_number,
      status: sheet.status,
      recommendation: sheet.recommendation,
      overallRemarks: sheet.overall_remarks
        ? scrubPiiText(sheet.overall_remarks, blockedTokens).slice(0, 600)
        : null,
      checklistSummary,
      questionNotes,
    };
  });

  const evaluationSheets = raw.evaluationSheets.slice(0, 5).map((sheet) => ({
    attemptNumber: sheet.attempt_number,
    role: sheet.role,
    status: sheet.status,
    computedRating: sheet.computed_rating,
    computedRecommendation: sheet.computed_recommendation,
    recommendation: sheet.recommendation,
    comments: sheet.comments ? scrubPiiText(sheet.comments, blockedTokens).slice(0, 600) : null,
    ratedItemsCount: sheet.rated_items_count,
  }));

  return {
    applicationType: application.application_type,
    status: application.status,
    currentStep: application.current_step,
    desiredRole: application.desired_role,
    confirmedRole: application.confirmed_role,
    sourceMemberRole: application.source_member_role,
    lifeStage: application.life_stage,
    gender: application.gender,
    vmtRegistered: application.vmt_registered,
    serviceCommitments: sanitizeJsonRecord(application.service_commitments, blockedTokens),
    spiritualBackground: sanitizeJsonRecord(application.spiritual_background, blockedTokens),
    dgroupSummary,
    survey: {
      score: application.survey_score,
      total: application.survey_total,
      missedItems: extractMissedSurveyItems(
        application.survey_answers,
        raw.recruitmentSettings,
        blockedTokens,
      ),
    },
    endorsement,
    timelineSummary,
    stepNotes,
    interviewSheets,
    evaluationSheets,
  };
}

export function getSystemPrompt(mode: RecruitmentBriefMode): string {
  const baseRules = `You are a ministry volunteer recruitment assistant for the Welcome Center at Christ's Commission Fellowship (CCF).
Your job is to synthesize structured, practical preparation and handoff briefs for human reviewers and ministry coordinators.

STRICT PRIVACY & ACCURACY RULES:
- Zero PII: Always refer to the candidate strictly as "the applicant". Never invent, assume, or output personal names, email addresses, phone numbers, home addresses, or birth dates.
- Grounded in Evidence: Base every bullet strictly on the provided recruitment context. If data is sparse or missing, state that concisely rather than fabricating details.
- Concise & Actionable: Write like an experienced Welcome Center coordinator—clear, direct, pastoral, and free of corporate buzzwords or AI filler ("delve", "tapestry", "embark", "testament", "beacon", "seamless").
- Return ONLY valid JSON with no markdown commentary outside the JSON object.`;

  if (mode === 'interview_prep') {
    return `${baseRules}

MODE: INTERVIEW PREPARATION BRIEF (Step 2)
Help the interviewer prepare for the applicant's interview by synthesizing their background, biblical survey gaps, endorsement status, and practical questions to clarify.

Return ONLY valid JSON matching this exact structure:
{
  "mode": "interview_prep",
  "summary": "2-3 sentence synthesis of the applicant's readiness and key context for the interviewer",
  "highlights": ["3-5 concise positive signals or key background facts"],
  "surveyGapsToClarify": [
    {
      "topic": "Short biblical/ministry topic name",
      "questionRef": "Question reference from survey (e.g., Q2)",
      "guidance": "1-2 sentence gentle clarification guidance for the interviewer"
    }
  ],
  "suggestedQuestions": ["3-5 targeted, open-ended interview questions tailored to the applicant"],
  "watchouts": ["0-4 practical items to verify or watch for (e.g., schedule conflicts, endorsement status, role expectations)"]
}`;
  }

  if (mode === 'evaluation_prep') {
    return `${baseRules}

MODE: EVALUATION PREPARATION BRIEF (Step 5)
Help the evaluator prepare for the applicant's live practical evaluation by synthesizing interview findings, orientation/observation notes, and key strengths or gaps to observe.

Return ONLY valid JSON matching this exact structure:
{
  "mode": "evaluation_prep",
  "summary": "2-3 sentence synthesis of the applicant's journey up to evaluation",
  "strengths": ["2-5 observed strengths from prior steps and interview"],
  "areasToObserve": ["2-5 specific behaviors, skills, or commitments to verify during evaluation"],
  "suggestedFocusPoints": ["2-4 concrete practical scenarios or checkpoints to test"],
  "readinessSignal": "strong" | "moderate" | "needs_attention"
}`;
  }

  return `${baseRules}

MODE: DEPLOYMENT HANDOFF BRIEF (Steps 7-9)
Help the operations/deployment coordinator onboard the applicant smoothly by summarizing role fit, training/evaluation outcomes, schedule commitments, and post-deployment follow-ups.

Return ONLY valid JSON matching this exact structure:
{
  "mode": "deployment_handoff",
  "summary": "2-3 sentence deployment readiness summary for the receiving ministry team",
  "roleFitNotes": ["2-4 notes on role confirmation, strengths, and service slot alignment"],
  "onboardingHighlights": ["2-4 key milestones, interview/evaluation takeaways, or VMT/onboarding notes"],
  "followUpItems": ["1-4 concrete follow-up actions for the coordinator or team lead after deployment"]
}`;
}

export function getUserPrompt(
  mode: RecruitmentBriefMode,
  sanitizedContext: SanitizedRecruitmentContext,
): string {
  const modeLabelMap: Record<RecruitmentBriefMode, string> = {
    interview_prep: 'Interview Prep Brief',
    evaluation_prep: 'Evaluation Prep Brief',
    deployment_handoff: 'Deployment Handoff Brief',
  };

  return `Generate the ${
    modeLabelMap[mode]
  } for the applicant based ONLY on the sanitized recruitment context below.

Sanitized Recruitment Context (JSON):
${JSON.stringify(sanitizedContext, null, 2)}

Output ONLY the valid JSON object matching the required schema.`;
}

function stripJsonFences(rawText: string): string {
  let cleaned = rawText.trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
  }
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    cleaned = cleaned.slice(firstBrace, lastBrace + 1);
  }
  return cleaned;
}

function toStringArray(value: unknown, maxItems = 8): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter((item) => item.length > 0)
    .slice(0, maxItems);
}

function normalizeReadinessSignal(value: unknown): ReadinessSignal {
  if (value === 'strong' || value === 'moderate' || value === 'needs_attention') {
    return value;
  }
  return 'moderate';
}

function buildFallbackBrief(mode: RecruitmentBriefMode, generatedAt: string): RecruitmentBrief {
  if (mode === 'interview_prep') {
    return {
      mode: 'interview_prep',
      summary:
        'Unable to synthesize a structured AI interview brief from the current response. Please review the applicant profile, biblical survey, and endorsement details directly.',
      highlights: [],
      surveyGapsToClarify: [],
      suggestedQuestions: [
        'What motivated you to apply for this Welcome Center role?',
        'How does your current Sunday schedule align with regular ministry service?',
      ],
      watchouts: ['Review biblical survey responses and DGroup endorsement status manually.'],
      generatedAt,
    };
  }

  if (mode === 'evaluation_prep') {
    return {
      mode: 'evaluation_prep',
      summary:
        'Unable to synthesize a structured AI evaluation brief from the current response. Please review prior interview sheets and recruiter notes directly before the evaluation.',
      strengths: [],
      areasToObserve: [
        'Verify core role readiness and consistency with Welcome Center guidelines.',
      ],
      suggestedFocusPoints: ['Review interview remarks and observation notes before scoring.'],
      readinessSignal: 'moderate',
      generatedAt,
    };
  }

  return {
    mode: 'deployment_handoff',
    summary:
      'Unable to synthesize a structured AI deployment handoff brief from the current response. Please review the confirmed role, service commitments, and evaluation results directly.',
    roleFitNotes: [],
    onboardingHighlights: [],
    followUpItems: ['Confirm Sunday schedule alignment and VMT/operations onboarding completion.'],
    generatedAt,
  };
}

export function parseBriefResponse(
  mode: RecruitmentBriefMode,
  rawText: string,
  generatedAt: string = new Date().toISOString(),
): RecruitmentBrief {
  try {
    const cleaned = stripJsonFences(rawText);
    const parsed: unknown = JSON.parse(cleaned);
    if (!isRecord(parsed)) {
      return buildFallbackBrief(mode, generatedAt);
    }

    const summary =
      typeof parsed.summary === 'string' && parsed.summary.trim().length > 0
        ? parsed.summary.trim()
        : '';

    if (mode === 'interview_prep') {
      const rawGaps = Array.isArray(parsed.surveyGapsToClarify) ? parsed.surveyGapsToClarify : [];
      const surveyGapsToClarify = rawGaps
        .filter((item): item is Record<string, unknown> => isRecord(item))
        .map((item) => ({
          topic: typeof item.topic === 'string' ? item.topic.trim() : '',
          questionRef: typeof item.questionRef === 'string' ? item.questionRef.trim() : '',
          guidance: typeof item.guidance === 'string' ? item.guidance.trim() : '',
        }))
        .filter((gap) => gap.topic && gap.questionRef && gap.guidance)
        .slice(0, 8);

      const candidate: InterviewPrepBrief = {
        mode: 'interview_prep',
        summary,
        highlights: toStringArray(parsed.highlights),
        surveyGapsToClarify,
        suggestedQuestions: toStringArray(parsed.suggestedQuestions),
        watchouts: toStringArray(parsed.watchouts),
        generatedAt,
      };
      const validated = interviewPrepBriefSchema.safeParse(candidate);
      return validated.success ? validated.data : buildFallbackBrief(mode, generatedAt);
    }

    if (mode === 'evaluation_prep') {
      const candidate: EvaluationPrepBrief = {
        mode: 'evaluation_prep',
        summary,
        strengths: toStringArray(parsed.strengths),
        areasToObserve: toStringArray(parsed.areasToObserve),
        suggestedFocusPoints: toStringArray(parsed.suggestedFocusPoints),
        readinessSignal: normalizeReadinessSignal(parsed.readinessSignal),
        generatedAt,
      };
      const validated = evaluationPrepBriefSchema.safeParse(candidate);
      return validated.success ? validated.data : buildFallbackBrief(mode, generatedAt);
    }

    const candidate: DeploymentHandoffBrief = {
      mode: 'deployment_handoff',
      summary,
      roleFitNotes: toStringArray(parsed.roleFitNotes),
      onboardingHighlights: toStringArray(parsed.onboardingHighlights),
      followUpItems: toStringArray(parsed.followUpItems),
      generatedAt,
    };
    const validated = deploymentHandoffBriefSchema.safeParse(candidate);
    return validated.success ? validated.data : buildFallbackBrief(mode, generatedAt);
  } catch {
    return buildFallbackBrief(mode, generatedAt);
  }
}
