import {
  normalizeAttestationAnswerNames,
  normalizePersonName,
} from '@/lib/domain/recruitment/nameNormalization';
import { createEdgeFunctionCaller, supabase } from '@/lib/infrastructure';

import { submitApprovalDecisionSchema } from './schemas';
import type {
  ApprovalDecisionResponse,
  ApprovalRequest,
  ApprovalReviewData,
  DelegateApprovalInput,
  DelegateApprovalResponse,
  FetchApprovalsFilters,
  SlodUserItem,
  SubmitApprovalDecisionInput,
} from './types';

interface ProcessApprovalDecisionPayload {
  action: 'get_review_data' | 'submit_decision' | 'delegate_approval';
  token?: string;
  approval_id?: string;
  application_id?: string;
  decision?: 'approved' | 'rejected';
  notes?: string | null;
  reviewer_email?: string | null;
  attestation_answers?: Record<string, unknown>;
  assigned_to_email?: string | null;
  assigned_to_user_id?: string | null;
}

interface ProcessApprovalDecisionResponse {
  success: boolean;
  approval?: ApprovalReviewData['approval'];
  entity_details?: Record<string, unknown> | null;
  message?: string;
  status?: ApprovalRequest['status'];
  result?: unknown;
  error?: string;
}

const callProcessApprovalDecision = createEdgeFunctionCaller<
  ProcessApprovalDecisionPayload,
  ProcessApprovalDecisionResponse
>('process-approval-decision');

function normalizeRecruitmentApprovalRequest(request: ApprovalRequest): ApprovalRequest {
  if (request.entity_type !== 'recruitment_endorsement') {
    return request;
  }

  const normalizedRequesterName =
    typeof request.requester_name === 'string'
      ? normalizePersonName(request.requester_name)
      : request.requester_name;

  const rawMeta =
    typeof request.metadata === 'object' &&
    request.metadata !== null &&
    !Array.isArray(request.metadata)
      ? (request.metadata as Record<string, unknown>)
      : null;

  const rawAnswers =
    rawMeta &&
    typeof rawMeta.attestation_answers === 'object' &&
    rawMeta.attestation_answers !== null &&
    !Array.isArray(rawMeta.attestation_answers)
      ? (rawMeta.attestation_answers as Record<string, unknown>)
      : null;

  const normalizedMeta =
    rawMeta && rawAnswers
      ? {
          ...rawMeta,
          attestation_answers: normalizeAttestationAnswerNames(rawAnswers),
        }
      : request.metadata;

  return {
    ...request,
    requester_name: normalizedRequesterName,
    metadata: normalizedMeta,
  };
}

export async function fetchApprovalRequests(
  filters?: FetchApprovalsFilters,
): Promise<ApprovalRequest[]> {
  let query = supabase
    .from('approval_requests')
    .select('*, requester_user:users!requester_user_id(avatar_object_key)')
    .order('created_at', { ascending: false });

  if (filters?.status && filters.status !== 'all') {
    query = query.eq('status', filters.status);
  }

  if (filters?.entity_type && filters.entity_type !== 'all') {
    query = query.eq('entity_type', filters.entity_type);
  }

  if (filters?.search && filters.search.trim()) {
    const term = `%${filters.search.trim()}%`;
    query = query.or(
      `title.ilike.${term},requester_name.ilike.${term},requester_email.ilike.${term},summary.ilike.${term}`,
    );
  }

  const { data, error } = await query;
  if (error) {
    throw new Error(`Failed to fetch approval requests: ${error.message}`);
  }

  return (data ?? []).map((row) => {
    const raw = row as Record<string, unknown>;
    const requesterUser = raw.requester_user as
      | { avatar_object_key?: string | null }
      | null
      | undefined;

    const rawMeta =
      typeof raw.metadata === 'object' && raw.metadata !== null && !Array.isArray(raw.metadata)
        ? (raw.metadata as Record<string, unknown>)
        : null;

    const metadataAvatar =
      typeof rawMeta?.avatar_object_key === 'string' && rawMeta.avatar_object_key.trim()
        ? rawMeta.avatar_object_key.trim()
        : null;

    return normalizeRecruitmentApprovalRequest({
      ...raw,
      requester_avatar_object_key: requesterUser?.avatar_object_key ?? metadataAvatar,
    } as unknown as ApprovalRequest);
  });
}

export async function fetchApprovalRequestById(id: string): Promise<ApprovalRequest> {
  const { data, error } = await supabase
    .from('approval_requests')
    .select('*, requester_user:users!requester_user_id(avatar_object_key)')
    .eq('id', id)
    .single();

  if (error) {
    throw new Error(`Failed to fetch approval request: ${error.message}`);
  }

  const raw = data as Record<string, unknown>;
  const requesterUser = raw.requester_user as
    | { avatar_object_key?: string | null }
    | null
    | undefined;

  const rawMeta =
    typeof raw.metadata === 'object' && raw.metadata !== null && !Array.isArray(raw.metadata)
      ? (raw.metadata as Record<string, unknown>)
      : null;

  const metadataAvatar =
    typeof rawMeta?.avatar_object_key === 'string' && rawMeta.avatar_object_key.trim()
      ? rawMeta.avatar_object_key.trim()
      : null;

  return normalizeRecruitmentApprovalRequest({
    ...raw,
    requester_avatar_object_key: requesterUser?.avatar_object_key ?? metadataAvatar,
  } as unknown as ApprovalRequest);
}

export async function fetchApprovalReviewByToken(token: string): Promise<ApprovalReviewData> {
  const response = await callProcessApprovalDecision({
    action: 'get_review_data',
    token,
  });

  if (!response.success || !response.approval) {
    throw new Error(response.error || 'Failed to fetch approval review details');
  }

  const approval = response.approval;
  let entityDetails = response.entity_details ?? null;

  if (approval.entity_type === 'recruitment_endorsement') {
    const normalizedApproval: ApprovalReviewData['approval'] = {
      ...approval,
      requester_name:
        typeof approval.requester_name === 'string'
          ? normalizePersonName(approval.requester_name)
          : approval.requester_name,
    };

    if (entityDetails) {
      const nextDetails: Record<string, unknown> = { ...entityDetails };
      if (typeof nextDetails.full_name === 'string') {
        nextDetails.full_name = normalizePersonName(nextDetails.full_name);
      }
      if (typeof nextDetails.nickname === 'string') {
        nextDetails.nickname = normalizePersonName(nextDetails.nickname);
      }
      if (
        typeof nextDetails.attestation_answers === 'object' &&
        nextDetails.attestation_answers !== null &&
        !Array.isArray(nextDetails.attestation_answers)
      ) {
        nextDetails.attestation_answers = normalizeAttestationAnswerNames(
          nextDetails.attestation_answers as Record<string, unknown>,
        );
      }
      entityDetails = nextDetails;
    }

    return {
      approval: normalizedApproval,
      entity_details: entityDetails,
    };
  }

  return {
    approval,
    entity_details: entityDetails,
  };
}

export async function submitApprovalDecision(
  input: SubmitApprovalDecisionInput,
): Promise<ApprovalDecisionResponse> {
  const validated = submitApprovalDecisionSchema.parse(input);

  const response = await callProcessApprovalDecision({
    action: 'submit_decision',
    token: validated.token,
    approval_id: validated.approval_id,
    application_id: validated.application_id,
    decision: validated.decision,
    notes: validated.notes,
    reviewer_email: validated.reviewer_email,
    attestation_answers: validated.attestation_answers,
  });

  if (!response.success) {
    throw new Error(response.error || 'Failed to submit approval decision');
  }

  return {
    success: true,
    message: response.message || `Decision recorded as ${validated.decision}`,
    status: response.status || validated.decision,
    result: response.result,
  };
}

export async function fetchMyAssignedApprovals(): Promise<ApprovalRequest[]> {
  const { data, error } = await supabase.rpc('get_my_assigned_approvals');
  if (error) {
    throw new Error(`Failed to fetch assigned approvals: ${error.message}`);
  }
  return Array.isArray(data)
    ? (data as ApprovalRequest[]).map(normalizeRecruitmentApprovalRequest)
    : [];
}

export async function fetchSlodUsers(): Promise<SlodUserItem[]> {
  const { data, error } = await supabase.rpc('list_slod_users');
  if (error) {
    throw new Error(`Failed to fetch SLOD users: ${error.message}`);
  }
  return (data as SlodUserItem[]) ?? [];
}

export async function delegateApproval(
  input: DelegateApprovalInput,
): Promise<DelegateApprovalResponse> {
  const response = await callProcessApprovalDecision({
    action: 'delegate_approval',
    approval_id: input.approval_id,
    assigned_to_email: input.assigned_to_email,
    assigned_to_user_id: input.assigned_to_user_id,
  });

  if (!response.success) {
    throw new Error(response.error || 'Failed to delegate approval');
  }

  return {
    success: true,
    message: response.message || `Approval delegated to ${input.assigned_to_email}`,
    approval_id: input.approval_id,
    assigned_to_email: input.assigned_to_email,
  };
}
