import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { generateText } from 'ai';

import {
  ACTION_CATEGORY_MAP,
  ACTION_PERMISSION_MAP,
  type AgentPlanOutput,
  type PipelineSnapshot,
  type RunRecruitmentAgentPayload,
  type ValidatedProposalRecord,
  agentPlanOutputSchema,
  isEligibleInterviewer,
} from './types.ts';

export type GenerateAgentPlanFn = (params: {
  system: string;
  prompt: string;
  model: string;
  apiKey: string;
}) => Promise<{ text: string }>;

export function buildAgentSystemPrompt(): string {
  return [
    'You are the Hub AI Recruitment Agent for the CCF Welcome Center Ministry volunteer recruitment pipeline.',
    'Your job is to inspect the active 9-step recruitment pipeline snapshot and produce concrete, high-signal, human-in-the-loop action proposals for administrators to review and approve.',
    '',
    'CRITICAL RULES:',
    '1. NEVER invent applicant IDs, coach IDs, emails, or facts not present in the snapshot.',
    '2. Output ONLY valid JSON matching this exact shape (no markdown code fences, no commentary):',
    '   { "executive_summary": string, "proposals": [{ "application_id": uuid | null, "category": "scheduling"|"follow_up"|"progression"|"screening", "action_type": "schedule_session"|"assign_coach"|"batch_schedule_orientation"|"send_follow_up_email"|"resend_endorsement"|"complete_step"|"archive_applicant"|"screening_triage", "priority": "high"|"medium"|"low", "title": string, "rationale": string, "proposed_payload": object }] }',
    '3. Use upcoming Sundays from `upcoming_sundays` in Asia/Manila timezone (+08:00), e.g. "2026-01-04T10:30:00+08:00".',
    '4. When recommending coaches (`assigned_reviewer_id` + `assigned_reviewer_name`), balance workload by preferring coaches with the fewest `active_assignments`. STRICT INTERVIEWER RULE: For Step 2 (Interview) `schedule_session` or `assign_coach` proposals, interviewers MUST be limited to OICs (`is_oic: true`) of the SAME gender as the applicant (Male applicant -> Male OIC, Female applicant -> Female OIC). If no same-gender OIC is available in `coaches`, leave `assigned_reviewer_id` and `assigned_reviewer_name` as null.',
    '5. When 2 or more applicants have `orientation_batch_candidate: true`, prefer ONE `batch_schedule_orientation` proposal with `application_id: null` and `proposed_payload.application_ids` listing those applicants, `step_number: 3`, `scheduled_at`, and a balanced coach.',
    '6. For `send_follow_up_email`, ALWAYS include `subject`, warm pastoral `email_body` (plain text paragraphs), AND a short copyable `viber_sms_text`.',
    '7. For `resend_endorsement`, only propose when `endorsement_status === "pending"` and `dgroup_leader_email` is present.',
    '8. For `archive_applicant`, only propose for long-stalled applicants (`archive_candidate: true`) and provide a clear `archive_reason`.',
    '9. For `screening_triage`, propose for new Step 1/2 applicants with `needs_screening_triage: true`, including `triage_summary`, `triage_flags` (short tags like "High Doctrinal Score", "Doctrinal Follow-Up Needed", "Prayer Coach Fit"), and `recommended_role`.',
    '10. For `complete_step`, only propose when `completion_ready: true` (past scheduled session with an assigned coach) and note if DGroup endorsement is still pending before Step 4 or Step 9.',
    '11. Keep proposals concise, prioritized (high -> medium -> low), and capped at the 15 highest-impact actions.',
  ].join('\n');
}

export function buildAgentUserPrompt(
  snapshot: PipelineSnapshot,
  filters: Pick<RunRecruitmentAgentPayload, 'category' | 'stepNumber' | 'role' | 'focusPrompt'>,
): string {
  const filterLines: string[] = [];
  if (filters.category) filterLines.push(`- Focus category: ${filters.category}`);
  if (filters.stepNumber) filterLines.push(`- Focus step: Step ${filters.stepNumber}`);
  if (filters.role) filterLines.push(`- Focus role: ${filters.role}`);
  if (filters.focusPrompt) filterLines.push(`- Reviewer instruction: ${filters.focusPrompt}`);

  return [
    'Analyze the following live recruitment pipeline snapshot and generate prioritized review proposals.',
    filterLines.length > 0 ? `\nActive Scan Filters:\n${filterLines.join('\n')}` : '',
    '\nPipeline Snapshot JSON:',
    JSON.stringify(snapshot),
  ].join('\n');
}

export function parseAgentPlanJson(rawText: string): AgentPlanOutput {
  const trimmed = rawText.trim();
  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const startIdx = unfenced.indexOf('{');
  const endIdx = unfenced.lastIndexOf('}');
  const jsonSlice =
    startIdx >= 0 && endIdx > startIdx ? unfenced.slice(startIdx, endIdx + 1) : unfenced;

  const parsed: unknown = JSON.parse(jsonSlice);
  return agentPlanOutputSchema.parse(parsed);
}

export function validateAndNormalizeProposals(
  plan: AgentPlanOutput,
  snapshot: PipelineSnapshot,
  categoryFilter?: RunRecruitmentAgentPayload['category'],
): ValidatedProposalRecord[] {
  const applicantMap = new Map(snapshot.applicants.map((a) => [a.id, a]));
  const coachMap = new Map(snapshot.coaches.map((c) => [c.id, c]));
  const seenDedupeKeys = new Set<string>();
  const validated: ValidatedProposalRecord[] = [];

  for (const raw of plan.proposals) {
    const canonicalCategory = ACTION_CATEGORY_MAP[raw.action_type];
    if (categoryFilter && canonicalCategory !== categoryFilter) {
      continue;
    }

    const payload = { ...raw.proposed_payload };

    if (raw.action_type === 'batch_schedule_orientation') {
      const validIds = (payload.application_ids ?? []).filter((id) => applicantMap.has(id));
      if (validIds.length === 0) continue;
      payload.application_ids = validIds;
      payload.applicant_names = validIds.map(
        (id) => applicantMap.get(id)?.full_name ?? 'Applicant',
      );
      payload.step_number = 3;

      if (payload.assigned_reviewer_id && !coachMap.has(payload.assigned_reviewer_id)) {
        payload.assigned_reviewer_id = null;
        payload.assigned_reviewer_name = null;
      } else if (payload.assigned_reviewer_id) {
        payload.assigned_reviewer_name =
          coachMap.get(payload.assigned_reviewer_id)?.full_name ?? payload.assigned_reviewer_name;
      }

      const dedupeKey = `batch:batch_schedule_orientation:3:${[...validIds].sort().join(',')}`;
      if (seenDedupeKeys.has(dedupeKey)) continue;
      seenDedupeKeys.add(dedupeKey);

      validated.push({
        application_id: null,
        category: canonicalCategory,
        action_type: raw.action_type,
        priority: raw.priority,
        title: raw.title,
        rationale: raw.rationale,
        proposed_payload: payload,
        dedupe_key: dedupeKey,
        required_permission: ACTION_PERMISSION_MAP[raw.action_type],
      });
      continue;
    }

    const appId = raw.application_id ?? null;
    if (!appId || !applicantMap.has(appId)) {
      continue;
    }
    const applicant = applicantMap.get(appId)!;

    if (
      raw.action_type === 'resend_endorsement' &&
      (applicant.endorsement_status !== 'pending' || !applicant.dgroup_leader_email)
    ) {
      continue;
    }

    if (
      (raw.action_type === 'schedule_session' ||
        raw.action_type === 'assign_coach' ||
        raw.action_type === 'complete_step') &&
      !payload.step_number
    ) {
      payload.step_number = applicant.current_step;
    }

    const isStep2InterviewerAction =
      (raw.action_type === 'schedule_session' || raw.action_type === 'assign_coach') &&
      payload.step_number === 2;

    if (isStep2InterviewerAction) {
      const pickedCoach = payload.assigned_reviewer_id
        ? coachMap.get(payload.assigned_reviewer_id)
        : undefined;

      if (pickedCoach && isEligibleInterviewer(pickedCoach, applicant.gender)) {
        payload.assigned_reviewer_name = pickedCoach.full_name;
      } else {
        // Deterministically pick the least-loaded eligible same-gender OIC, or leave unassigned
        const fallbackOic = snapshot.coaches.find((c) =>
          isEligibleInterviewer(c, applicant.gender),
        );
        payload.assigned_reviewer_id = fallbackOic?.id ?? null;
        payload.assigned_reviewer_name = fallbackOic?.full_name ?? null;
      }
    } else if (payload.assigned_reviewer_id && !coachMap.has(payload.assigned_reviewer_id)) {
      payload.assigned_reviewer_id = null;
      payload.assigned_reviewer_name = null;
    } else if (payload.assigned_reviewer_id) {
      payload.assigned_reviewer_name =
        coachMap.get(payload.assigned_reviewer_id)?.full_name ?? payload.assigned_reviewer_name;
    }

    const stepTag = payload.step_number ?? applicant.current_step;
    const dedupeKey = `${appId}:${raw.action_type}:${stepTag}`;
    if (seenDedupeKeys.has(dedupeKey)) continue;
    seenDedupeKeys.add(dedupeKey);

    validated.push({
      application_id: appId,
      category: canonicalCategory,
      action_type: raw.action_type,
      priority: raw.priority,
      title: raw.title,
      rationale: raw.rationale,
      proposed_payload: payload,
      dedupe_key: dedupeKey,
      required_permission: ACTION_PERMISSION_MAP[raw.action_type],
    });
  }

  return validated;
}

export async function defaultGenerateAgentPlan(params: {
  system: string;
  prompt: string;
  model: string;
  apiKey: string;
}): Promise<{ text: string }> {
  const google = createGoogleGenerativeAI({ apiKey: params.apiKey });
  const result = await generateText({
    model: google(params.model),
    system: params.system,
    prompt: params.prompt,
  });
  return { text: result.text };
}

export async function planRecruitmentProposals(params: {
  snapshot: PipelineSnapshot;
  filters: Pick<RunRecruitmentAgentPayload, 'category' | 'stepNumber' | 'role' | 'focusPrompt'>;
  apiKey: string;
  model: string;
  generateFn?: GenerateAgentPlanFn;
}): Promise<{ executiveSummary: string; proposals: ValidatedProposalRecord[] }> {
  const { snapshot, filters, apiKey, model, generateFn = defaultGenerateAgentPlan } = params;

  if (snapshot.applicants.length === 0) {
    return {
      executiveSummary:
        'No active recruitment applicants match the selected scan filters. The review queue is clear.',
      proposals: [],
    };
  }

  const system = buildAgentSystemPrompt();
  const prompt = buildAgentUserPrompt(snapshot, filters);
  const { text } = await generateFn({ system, prompt, model, apiKey });

  const parsedPlan = parseAgentPlanJson(text);
  const proposals = validateAndNormalizeProposals(parsedPlan, snapshot, filters.category);

  return {
    executiveSummary: parsedPlan.executive_summary,
    proposals,
  };
}
