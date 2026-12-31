import { createEdgeFunctionCaller, supabase } from '@/lib/infrastructure';

import { normalizeNullablePersonName, normalizePersonName } from './nameNormalization';
import type { ReviewerUserItem } from './types';

export type RecruitmentAgentCategory = 'scheduling' | 'follow_up' | 'progression' | 'screening';

export type RecruitmentAgentActionType =
  | 'schedule_session'
  | 'assign_coach'
  | 'batch_schedule_orientation'
  | 'send_follow_up_email'
  | 'resend_endorsement'
  | 'complete_step'
  | 'archive_applicant'
  | 'screening_triage';

export type RecruitmentAgentPriority = 'high' | 'medium' | 'low';

export type RecruitmentAgentProposalStatus =
  | 'pending'
  | 'executed'
  | 'failed'
  | 'dismissed'
  | 'superseded';

export type RecruitmentAgentRequiredPermission =
  | 'canReviewRecruitment'
  | 'canManageRecruitment'
  | 'canDeployRecruitment';

export interface RecruitmentAgentProposedPayload {
  step_number?: number;
  scheduled_at?: string | null;
  assigned_reviewer_id?: string | null;
  assigned_reviewer_name?: string | null;
  application_ids?: string[];
  applicant_names?: string[];
  subject?: string;
  email_body?: string;
  viber_sms_text?: string;
  archive_reason?: string;
  triage_summary?: string;
  triage_flags?: string[];
  recommended_role?: string;
  notes?: string;
}

export interface RecruitmentAgentRun {
  id: string;
  triggered_by: string | null;
  trigger_source: 'ui_scan' | 'chat_tool';
  scope_filters: Record<string, unknown>;
  status: 'running' | 'completed' | 'failed';
  executive_summary: string | null;
  applicants_scanned: number;
  proposals_created: number;
  model_name: string | null;
  error_message: string | null;
  created_at: string;
  completed_at: string | null;
}

export interface RecruitmentAgentProposalApplicant {
  id: string;
  full_name: string;
  nickname: string | null;
  gender: 'Male' | 'Female' | null;
  email: string;
  phone: string | null;
  desired_role: string;
  confirmed_role: string | null;
  current_step: number;
  avatar_object_key: string | null;
}

export interface RecruitmentAgentProposal {
  id: string;
  run_id: string;
  application_id: string | null;
  category: RecruitmentAgentCategory;
  action_type: RecruitmentAgentActionType;
  priority: RecruitmentAgentPriority;
  status: RecruitmentAgentProposalStatus;
  title: string;
  rationale: string;
  proposed_payload: RecruitmentAgentProposedPayload;
  edited_payload: RecruitmentAgentProposedPayload | null;
  dedupe_key: string;
  required_permission: RecruitmentAgentRequiredPermission;
  reviewed_by: string | null;
  reviewed_at: string | null;
  execution_result: Record<string, unknown> | null;
  execution_error: string | null;
  created_at: string;
  updated_at: string;
  applicant: RecruitmentAgentProposalApplicant | null;
}

export interface RecruitmentAgentQueueResponse {
  latestRun: RecruitmentAgentRun | null;
  proposals: RecruitmentAgentProposal[];
  pendingCount: number;
}

export interface RunRecruitmentAgentScanPayload {
  triggerSource?: 'ui_scan' | 'chat_tool';
  category?: RecruitmentAgentCategory;
  stepNumber?: number;
  role?: string;
  applicationId?: string;
  focusPrompt?: string;
}

export interface RunRecruitmentAgentScanResponse {
  success: boolean;
  run?: RecruitmentAgentRun;
  proposals?: RecruitmentAgentProposal[];
  error?: string;
}

export interface ResolveRecruitmentAgentProposalsPayload {
  decision: 'approve' | 'dismiss';
  proposalIds: string[];
  editedPayloads?: Record<string, RecruitmentAgentProposedPayload>;
}

export interface ProposalResolutionOutcome {
  proposalId: string;
  status: 'executed' | 'dismissed' | 'failed';
  message: string;
  result?: Record<string, unknown>;
}

export interface ResolveRecruitmentAgentProposalsResponse {
  success: boolean;
  succeededCount: number;
  failedCount: number;
  outcomes: ProposalResolutionOutcome[];
  error?: string;
}

const callRunRecruitmentAgent = createEdgeFunctionCaller<
  RunRecruitmentAgentScanPayload,
  RunRecruitmentAgentScanResponse
>('run-recruitment-agent');

const callResolveRecruitmentAgentProposal = createEdgeFunctionCaller<
  ResolveRecruitmentAgentProposalsPayload,
  ResolveRecruitmentAgentProposalsResponse
>('resolve-recruitment-agent-proposal');

interface RawProposalRow {
  id: string;
  run_id: string;
  application_id: string | null;
  category: RecruitmentAgentCategory;
  action_type: RecruitmentAgentActionType;
  priority: RecruitmentAgentPriority;
  status: RecruitmentAgentProposalStatus;
  title: string;
  rationale: string;
  proposed_payload: RecruitmentAgentProposedPayload | null;
  edited_payload: RecruitmentAgentProposedPayload | null;
  dedupe_key: string;
  required_permission: RecruitmentAgentRequiredPermission;
  reviewed_by: string | null;
  reviewed_at: string | null;
  execution_result: Record<string, unknown> | null;
  execution_error: string | null;
  created_at: string;
  updated_at: string;
}

interface RawApplicantSummaryRow {
  id: string;
  full_name: string;
  nickname: string | null;
  gender: 'Male' | 'Female' | null;
  email: string;
  phone: string | null;
  desired_role: string;
  confirmed_role: string | null;
  current_step: number;
  avatar_object_key: string | null;
}

const PRIORITY_ORDER: Record<RecruitmentAgentPriority, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

function normalizePayloadNames(
  payload: RecruitmentAgentProposedPayload | null | undefined,
): RecruitmentAgentProposedPayload {
  if (!payload || typeof payload !== 'object') return {};
  return {
    ...payload,
    assigned_reviewer_name:
      payload.assigned_reviewer_name !== undefined
        ? normalizeNullablePersonName(payload.assigned_reviewer_name)
        : undefined,
    applicant_names: Array.isArray(payload.applicant_names)
      ? payload.applicant_names.map((name) => normalizePersonName(name))
      : undefined,
  };
}

export async function fetchRecruitmentAgentQueue(
  params: {
    status?: 'pending' | 'executed' | 'dismissed' | 'failed';
    category?: RecruitmentAgentCategory;
  } = {},
): Promise<RecruitmentAgentQueueResponse> {
  const targetStatus = params.status ?? 'pending';

  const [latestRunResult, pendingCountResult, proposalsResult] = await Promise.all([
    supabase
      .from('recruitment_agent_runs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from('recruitment_agent_proposals')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'pending'),
    (() => {
      let query = supabase
        .from('recruitment_agent_proposals')
        .select('*')
        .eq('status', targetStatus)
        .order('created_at', { ascending: false })
        .limit(50);

      if (params.category) {
        query = query.eq('category', params.category);
      }
      return query;
    })(),
  ]);

  if (proposalsResult.error) {
    throw new Error(`Failed to load recruitment agent queue: ${proposalsResult.error.message}`);
  }

  const rawProposals = (proposalsResult.data ?? []) as unknown as RawProposalRow[];
  const appIds = [
    ...new Set(rawProposals.map((p) => p.application_id).filter((id): id is string => Boolean(id))),
  ];

  const applicantMap = new Map<string, RecruitmentAgentProposalApplicant>();
  if (appIds.length > 0) {
    const { data: apps } = await supabase
      .from('recruitment_applications')
      .select(
        'id, full_name, nickname, gender, email, phone, desired_role, confirmed_role, current_step, avatar_object_key',
      )
      .in('id', appIds);

    for (const row of (apps ?? []) as unknown as RawApplicantSummaryRow[]) {
      applicantMap.set(row.id, {
        ...row,
        full_name: normalizePersonName(row.full_name),
        nickname: normalizeNullablePersonName(row.nickname),
      });
    }
  }

  const proposals: RecruitmentAgentProposal[] = rawProposals
    .map((row) => ({
      ...row,
      proposed_payload: normalizePayloadNames(row.proposed_payload),
      edited_payload: row.edited_payload ? normalizePayloadNames(row.edited_payload) : null,
      applicant: row.application_id ? (applicantMap.get(row.application_id) ?? null) : null,
    }))
    .sort((a, b) => {
      const priorityDiff = PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
      if (priorityDiff !== 0) return priorityDiff;
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });

  return {
    latestRun: (latestRunResult.data as unknown as RecruitmentAgentRun | null) ?? null,
    proposals,
    pendingCount: pendingCountResult.count ?? 0,
  };
}

export async function runRecruitmentAgentScan(
  payload: RunRecruitmentAgentScanPayload = {},
): Promise<RunRecruitmentAgentScanResponse> {
  const response = await callRunRecruitmentAgent({
    triggerSource: 'ui_scan',
    ...payload,
  });

  if (!response?.success) {
    throw new Error(response?.error || 'Failed to run Hub AI Recruitment Agent scan');
  }

  return response;
}

export function extractReviewerGender(
  metadata: unknown,
  category?: string | null,
): 'Male' | 'Female' | null {
  const parse = (val: unknown): 'Male' | 'Female' | null => {
    if (typeof val !== 'string') return null;
    const norm = val.trim().toLowerCase();
    if (['male', 'man', 'men', 'm'].includes(norm)) return 'Male';
    if (['female', 'woman', 'women', 'lady', 'ladies', 'f'].includes(norm)) return 'Female';
    return null;
  };
  if (metadata && typeof metadata === 'object' && !Array.isArray(metadata)) {
    const rec = metadata as Record<string, unknown>;
    const fromMeta = parse(rec.gender ?? rec.sex);
    if (fromMeta) return fromMeta;
  }
  return parse(category);
}

interface RawAgentReviewerRow {
  id: string;
  full_name: string;
  nickname: string | null;
  email: string | null;
  role: string | null;
  category: string | null;
  metadata: Record<string, unknown> | null;
  avatar_object_key: string | null;
}

export async function fetchAgentReviewers(): Promise<ReviewerUserItem[]> {
  const { data, error } = await supabase
    .from('users')
    .select('id, full_name, nickname, email, role, category, metadata, avatar_object_key')
    .eq('is_active', true)
    .order('full_name', { ascending: true })
    .limit(200);

  if (error) {
    throw new Error(`Failed to fetch recruitment reviewers: ${error.message}`);
  }

  return ((data ?? []) as unknown as RawAgentReviewerRow[]).map((row) => {
    const fullName = normalizePersonName(row.full_name);
    const nickname = normalizeNullablePersonName(row.nickname);
    return {
      id: row.id,
      name: nickname ? `${fullName} (${nickname})` : fullName,
      full_name: fullName,
      nickname,
      email: row.email,
      role: row.role,
      gender: extractReviewerGender(row.metadata, row.category),
      avatar_object_key: row.avatar_object_key,
    };
  });
}

export async function resolveRecruitmentAgentProposals(
  payload: ResolveRecruitmentAgentProposalsPayload,
): Promise<ResolveRecruitmentAgentProposalsResponse> {
  const response = await callResolveRecruitmentAgentProposal(payload);
  if (!response) {
    throw new Error('Failed to resolve recruitment agent proposal(s)');
  }
  return response;
}
