import { z } from '../validation.ts';

export const AGENT_CATEGORIES = ['scheduling', 'follow_up', 'progression', 'screening'] as const;
export type AgentCategory = (typeof AGENT_CATEGORIES)[number];

export const AGENT_ACTION_TYPES = [
  'schedule_session',
  'assign_coach',
  'batch_schedule_orientation',
  'send_follow_up_email',
  'resend_endorsement',
  'complete_step',
  'archive_applicant',
  'screening_triage',
] as const;
export type AgentActionType = (typeof AGENT_ACTION_TYPES)[number];

export const AGENT_PRIORITIES = ['high', 'medium', 'low'] as const;
export type AgentPriority = (typeof AGENT_PRIORITIES)[number];

export type AgentRequiredPermission =
  | 'canReviewRecruitment'
  | 'canManageRecruitment'
  | 'canDeployRecruitment';

export const ACTION_PERMISSION_MAP: Record<AgentActionType, AgentRequiredPermission> = {
  schedule_session: 'canReviewRecruitment',
  assign_coach: 'canReviewRecruitment',
  batch_schedule_orientation: 'canManageRecruitment',
  send_follow_up_email: 'canReviewRecruitment',
  resend_endorsement: 'canReviewRecruitment',
  complete_step: 'canManageRecruitment',
  archive_applicant: 'canManageRecruitment',
  screening_triage: 'canReviewRecruitment',
};

export const ACTION_CATEGORY_MAP: Record<AgentActionType, AgentCategory> = {
  schedule_session: 'scheduling',
  assign_coach: 'scheduling',
  batch_schedule_orientation: 'scheduling',
  send_follow_up_email: 'follow_up',
  resend_endorsement: 'follow_up',
  complete_step: 'progression',
  archive_applicant: 'progression',
  screening_triage: 'screening',
};

export const runRecruitmentAgentPayloadSchema = z.object({
  triggerSource: z.enum(['ui_scan', 'chat_tool']).optional().default('ui_scan'),
  category: z.enum(AGENT_CATEGORIES).optional(),
  stepNumber: z.number().int().min(1).max(9).optional(),
  role: z.string().trim().min(1).max(100).optional(),
  applicationId: z.string().uuid().optional(),
  focusPrompt: z.string().trim().max(300).optional(),
});

export type RunRecruitmentAgentPayload = z.infer<typeof runRecruitmentAgentPayloadSchema>;

export const proposedPayloadSchema = z.object({
  step_number: z.number().int().min(1).max(9).optional(),
  scheduled_at: z.string().optional().nullable(),
  assigned_reviewer_id: z.string().uuid().optional().nullable(),
  assigned_reviewer_name: z.string().trim().max(150).optional().nullable(),
  application_ids: z.array(z.string().uuid()).optional(),
  applicant_names: z.array(z.string()).optional(),
  subject: z.string().trim().max(200).optional(),
  email_body: z.string().trim().max(4000).optional(),
  viber_sms_text: z.string().trim().max(1500).optional(),
  archive_reason: z.string().trim().max(1000).optional(),
  triage_summary: z.string().trim().max(2000).optional(),
  triage_flags: z.array(z.string().trim().max(120)).optional(),
  recommended_role: z.string().trim().max(100).optional(),
  notes: z.string().trim().max(2000).optional(),
});

export type ProposedPayload = z.infer<typeof proposedPayloadSchema>;

export const rawAgentProposalSchema = z.object({
  application_id: z.string().uuid().nullable().optional(),
  category: z.enum(AGENT_CATEGORIES),
  action_type: z.enum(AGENT_ACTION_TYPES),
  priority: z.enum(AGENT_PRIORITIES).default('medium'),
  title: z.string().trim().min(3).max(160),
  rationale: z.string().trim().min(5).max(800),
  proposed_payload: proposedPayloadSchema.default({}),
});

export const agentPlanOutputSchema = z.object({
  executive_summary: z.string().trim().min(10).max(1200),
  proposals: z.array(rawAgentProposalSchema).max(25),
});

export type AgentPlanOutput = z.infer<typeof agentPlanOutputSchema>;

export type NormalizedGender = 'Male' | 'Female';

export function normalizeGenderValue(raw: unknown): NormalizedGender | null {
  if (typeof raw !== 'string') return null;
  const normalized = raw.trim().toLowerCase();
  if (['male', 'man', 'men', 'm'].includes(normalized)) return 'Male';
  if (['female', 'woman', 'women', 'lady', 'ladies', 'f'].includes(normalized)) return 'Female';
  return null;
}

export function extractUserGender(
  metadata: unknown,
  category?: string | null,
): NormalizedGender | null {
  if (metadata && typeof metadata === 'object' && !Array.isArray(metadata)) {
    const record = metadata as Record<string, unknown>;
    const fromMeta = normalizeGenderValue(record.gender ?? record.sex);
    if (fromMeta) return fromMeta;
  }
  return normalizeGenderValue(category);
}

export function isOicRole(role: string | null | undefined): boolean {
  if (!role) return false;
  return /\boic\b/i.test(role);
}

export function isEligibleInterviewer(
  coach: { is_oic: boolean; gender: NormalizedGender | null },
  applicantGender: NormalizedGender | null,
): boolean {
  if (!coach.is_oic) return false;
  if (!applicantGender || !coach.gender) return false;
  return coach.gender === applicantGender;
}

export interface CollectedApplicantSignal {
  id: string;
  full_name: string;
  nickname: string | null;
  gender: NormalizedGender | null;
  email: string;
  phone: string | null;
  desired_role: string;
  confirmed_role: string | null;
  current_step: number;
  application_type: string;
  created_at: string;
  updated_at: string;
  days_since_activity: number;
  latest_step_status: string | null;
  latest_scheduled_at: string | null;
  assigned_reviewer_id: string | null;
  assigned_reviewer_name: string | null;
  endorsement_status: 'approved' | 'pending' | 'rejected' | 'missing';
  endorsement_pending_days: number | null;
  dgroup_leader_name: string | null;
  dgroup_leader_email: string | null;
  survey_score: number | null;
  survey_total: number | null;
  has_triage_note: boolean;
  flags: {
    unscheduled_coaching: boolean;
    missing_coach: boolean;
    stalled: boolean;
    archive_candidate: boolean;
    needs_endorsement_nudge: boolean;
    needs_screening_triage: boolean;
    orientation_batch_candidate: boolean;
    completion_ready: boolean;
  };
}

export interface CollectedCoachInfo {
  id: string;
  full_name: string;
  role: string;
  is_oic: boolean;
  gender: NormalizedGender | null;
  active_assignments: number;
}

export interface PipelineSnapshot {
  scanned_at_iso: string;
  upcoming_sundays: string[];
  total_active_applicants: number;
  applicants: CollectedApplicantSignal[];
  coaches: CollectedCoachInfo[];
}

export interface ValidatedProposalRecord {
  application_id: string | null;
  category: AgentCategory;
  action_type: AgentActionType;
  priority: AgentPriority;
  title: string;
  rationale: string;
  proposed_payload: ProposedPayload;
  dedupe_key: string;
  required_permission: AgentRequiredPermission;
}
