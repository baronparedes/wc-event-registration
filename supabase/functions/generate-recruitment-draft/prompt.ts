import {
  type AnonymizedRecruitmentContext,
  type RecruitmentDraft,
  type RecruitmentDraftMode,
  type RecruitmentDraftOutcomeIntent,
  type RecruitmentDraftTone,
  coachingFeedbackDraftSchema,
  outreachDraftSchema,
} from './types.ts';

export const RECRUITMENT_STEP_TITLES: Record<number, string> = {
  1: 'Registration and Biblical Survey',
  2: 'Interview',
  3: 'Orientation',
  4: 'Observation',
  5: 'Evaluation',
  6: 'Prayer Coach Onboarding',
  7: 'CCF VMT Registration',
  8: 'RFID and Service Commitments',
  9: 'Deployment',
};

export function getRecruitmentStepTitle(stepNumber: number): string {
  return RECRUITMENT_STEP_TITLES[stepNumber] ?? `Step ${stepNumber}`;
}

const SHARED_EDITORIAL_AND_PRIVACY_RULES = `NO AI SLOP & EDITORIAL EXCELLENCE RULES:
- Zero AI Slop & Buzzwords: DO NOT use flowery or corporate AI filler words (e.g., "delve", "tapestry", "embark", "beacon", "foster", "testament", "elevate", "seamless", "vital role", "in this journey", "as we navigate").
- Authentic Human Voice: Write like a real Welcome Center ministry coordinator at Christ's Commission Fellowship (CCF)—warm, grounded, concise, respectful, and clear.
- Actionable: Clearly state the current step and the next concrete action needed.

STRICT PRIVACY RULES:
- Zero PII Leakage: NEVER invent, assume, or output real personal names, email addresses, phone numbers, or home addresses.`;

export function getSystemPrompt(mode: RecruitmentDraftMode): string {
  if (mode === 'applicant_nudge') {
    return `You are a volunteer recruitment coordinator for the Welcome Center at Christ's Commission Fellowship (CCF).
Your task is to draft multi-channel follow-up messages (Viber, SMS, and Email) to gently check in with a volunteer applicant and help them move forward in the recruitment pipeline.

${SHARED_EDITORIAL_AND_PRIVACY_RULES}
- ALWAYS use the exact placeholder {{applicant_name}} where the applicant's name goes. Do NOT replace it with any real or sample name.
- Channel guidelines:
  - viber: Conversational, friendly, 2-4 concise sentences, easy to read on mobile.
  - sms: Short and crisp (ideally under 300 characters), plain text, clear next step.
  - email: Structured with a clear subject line (<= 90 chars) and a polite, concise body (3-6 sentences).

Return ONLY valid JSON matching this exact structure (no markdown fences, no commentary):
{
  "viber": "string",
  "sms": "string",
  "email": {
    "subject": "string",
    "body": "string"
  }
}`;
  }

  if (mode === 'endorsement_reminder') {
    return `You are a volunteer recruitment coordinator for the Welcome Center at Christ's Commission Fellowship (CCF).
Your task is to draft multi-channel reminder messages (Viber, SMS, and Email) for a DGroup Leader who has a pending volunteer endorsement request for one of their DGroup members.

${SHARED_EDITORIAL_AND_PRIVACY_RULES}
- ALWAYS use the exact placeholder {{leader_name}} for the DGroup Leader's name and {{applicant_name}} for the applicant's name. Do NOT invent or substitute real names.
- Channel guidelines:
  - viber: Respectful, warm, brief reminder (2-4 sentences) asking them to check their endorsement link/email.
  - sms: Concise reminder (ideally under 300 characters), respectful and direct.
  - email: Clear subject line (<= 90 chars) and courteous body (3-6 sentences) mentioning how the endorsement helps move the volunteer application forward.

Return ONLY valid JSON matching this exact structure (no markdown fences, no commentary):
{
  "viber": "string",
  "sms": "string",
  "email": {
    "subject": "string",
    "body": "string"
  }
}`;
  }

  return `You are a Welcome Center ministry evaluator and coach at Christ's Commission Fellowship (CCF).
Your task is to draft clear, constructive, encouraging coaching feedback and key bullet points for a volunteer applicant based on anonymized step context, rubric results, and optional evaluator notes.

${SHARED_EDITORIAL_AND_PRIVACY_RULES}
- Address the applicant naturally without using any personal names (e.g., write in second person "you" or neutral coaching remarks suitable for evaluation/step notes).
- Balance affirmation of strengths with specific, actionable growth areas when applicable.
- Keep feedback practical, grounded, and concise (1-2 short paragraphs) plus 2-4 crisp key points.

Return ONLY valid JSON matching this exact structure (no markdown fences, no commentary):
{
  "feedback": "string",
  "keyPoints": ["string", "string"]
}`;
}

const TONE_GUIDANCE: Record<RecruitmentDraftTone, string> = {
  encouraging:
    'Tone: Encouraging & Supportive. Warm, affirming, and motivating while keeping next steps clear.',
  pastoral:
    'Tone: Pastoral & Gracious. Caring, ministry-hearted, and respectful without clichés or lengthy preambles.',
  direct: 'Tone: Direct & Clear. Concise, polite, and action-oriented with zero fluff.',
};

const OUTCOME_INTENT_GUIDANCE: Record<RecruitmentDraftOutcomeIntent, string> = {
  complete:
    'Outcome Intent: Advancing / completing this step. Affirm readiness and highlight strengths plus any helpful reminders for the next stage.',
  repeat_step:
    'Outcome Intent: Repeating this step for additional practice. Be gracious and constructive, clearly explaining what to focus on in the next attempt.',
  return_to_previous:
    'Outcome Intent: Returning to the previous step for further preparation. Be pastoral, clear, and supportive about rebuilding readiness before retrying.',
};

export function getUserPrompt(params: {
  mode: RecruitmentDraftMode;
  tone: RecruitmentDraftTone;
  context: AnonymizedRecruitmentContext;
}): string {
  const { mode, tone, context } = params;

  const lines: string[] = [
    `Draft Mode: ${mode}`,
    TONE_GUIDANCE[tone],
    '',
    'Anonymized Recruitment Context:',
    `- Target Role: ${context.role}`,
    `- Application Type: ${context.applicationType}`,
    `- Application Status: ${context.applicationStatus}`,
    `- Current Pipeline Step: Step ${context.currentStepNumber} — ${context.currentStepTitle}`,
    `- Focus Step: Step ${context.targetStepNumber} — ${context.targetStepTitle}`,
    `- Days Since Last Pipeline Activity: ${context.daysStalled}`,
  ];

  if (context.latestStepStatus) {
    lines.push(
      `- Focus Step Status: ${context.latestStepStatus} (Attempt #${context.attemptNumber})`,
    );
  }

  if (context.scheduledAt) {
    lines.push(`- Scheduled Date/Time: ${context.scheduledAt}`);
  }

  if (context.endorsementStatus) {
    const pendingSuffix =
      context.endorsementPendingDays !== null
        ? ` (pending ${context.endorsementPendingDays} day${context.endorsementPendingDays === 1 ? '' : 's'})`
        : '';
    lines.push(`- DGroup Endorsement Status: ${context.endorsementStatus}${pendingSuffix}`);
  }

  if (context.surveyScoreSummary) {
    lines.push(`- Biblical Survey Score: ${context.surveyScoreSummary}`);
  }

  if (context.interviewSummary) {
    lines.push(
      `- Latest Interview (Attempt #${context.interviewSummary.attemptNumber}): status=${context.interviewSummary.status}, recommendation=${context.interviewSummary.recommendation ?? 'none'}`,
    );
  }

  if (context.evaluationSummary) {
    const evalParts = [
      `status=${context.evaluationSummary.status}`,
      `attempt=#${context.evaluationSummary.attemptNumber}`,
    ];
    if (context.evaluationSummary.computedRating !== null) {
      evalParts.push(`rating=${context.evaluationSummary.computedRating}/4`);
    }
    if (context.evaluationSummary.ratedItemsCount > 0) {
      evalParts.push(
        `score=${context.evaluationSummary.totalScore ?? 0}/${context.evaluationSummary.ratedItemsCount * 4}`,
      );
    }
    if (context.evaluationSummary.recommendation) {
      evalParts.push(`recommendation=${context.evaluationSummary.recommendation}`);
    } else if (context.evaluationSummary.computedRecommendation) {
      evalParts.push(`computed_recommendation=${context.evaluationSummary.computedRecommendation}`);
    }
    lines.push(`- Latest Evaluation Rubric: ${evalParts.join(', ')}`);
  }

  if (context.outcomeIntent) {
    lines.push(`- ${OUTCOME_INTENT_GUIDANCE[context.outcomeIntent]}`);
  }

  if (context.rawNotes?.trim()) {
    lines.push(
      '',
      'Coordinator / Evaluator Notes (incorporate key substance while keeping tone polished and PII-free):',
      '"""',
      context.rawNotes.trim(),
      '"""',
    );
  }

  lines.push('', 'Output ONLY the valid JSON object matching the required schema.');
  return lines.join('\n');
}

function stripMarkdownFences(rawText: string): string {
  let cleaned = rawText.trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
  }
  return cleaned;
}

export function parseDraftResponse(rawText: string, mode: RecruitmentDraftMode): RecruitmentDraft {
  const cleaned = stripMarkdownFences(rawText);

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(cleaned);
  } catch {
    // Attempt to extract first JSON object if model wrapped JSON with stray text
    const startIdx = cleaned.indexOf('{');
    const endIdx = cleaned.lastIndexOf('}');
    if (startIdx >= 0 && endIdx > startIdx) {
      parsedJson = JSON.parse(cleaned.slice(startIdx, endIdx + 1));
    } else {
      throw new Error('Model response did not contain valid JSON');
    }
  }

  if (!parsedJson || typeof parsedJson !== 'object' || Array.isArray(parsedJson)) {
    throw new Error('Model response JSON must be an object');
  }

  const record = parsedJson as Record<string, unknown>;

  if (mode === 'coaching_feedback') {
    const rawKeyPoints = Array.isArray(record.keyPoints)
      ? record.keyPoints
          .filter((item): item is string => typeof item === 'string')
          .map((item) => item.trim())
          .filter(Boolean)
      : [];

    const validated = coachingFeedbackDraftSchema.safeParse({
      mode: 'coaching_feedback',
      feedback: typeof record.feedback === 'string' ? record.feedback.trim() : '',
      keyPoints: rawKeyPoints,
    });

    if (!validated.success) {
      throw new Error(`Invalid coaching feedback draft: ${validated.error.message}`);
    }
    return validated.data;
  }

  const emailObj =
    record.email && typeof record.email === 'object' && !Array.isArray(record.email)
      ? (record.email as Record<string, unknown>)
      : {};

  const validated = outreachDraftSchema.safeParse({
    mode,
    viber: typeof record.viber === 'string' ? record.viber.trim() : '',
    sms: typeof record.sms === 'string' ? record.sms.trim() : '',
    email: {
      subject: typeof emailObj.subject === 'string' ? emailObj.subject.trim() : '',
      body: typeof emailObj.body === 'string' ? emailObj.body.trim() : '',
    },
  });

  if (!validated.success) {
    throw new Error(`Invalid outreach draft: ${validated.error.message}`);
  }
  return validated.data;
}
