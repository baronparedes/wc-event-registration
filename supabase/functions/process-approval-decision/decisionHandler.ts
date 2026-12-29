import { enqueueApprovalOutcomeEmail, enqueueApprovalReviewEmail } from '../_shared/approvals.ts';
import type { SupabaseClient } from '../_shared/handler.ts';
import {
  loadActiveEndorsementQuestions,
  persistEndorsementAnswers,
  validateEndorsementAnswers,
} from './endorsementHelpers.ts';
import {
  type ApprovalRequestRow,
  type DelegateRpcData,
  type ProcessApprovalDecisionRequest,
  jsonResponse,
} from './types.ts';

export interface SubmitDecisionParams {
  supabase: SupabaseClient;
  approval: ApprovalRequestRow;
  isExpired: boolean;
  authenticatedEmail: string | null;
  requestData: ProcessApprovalDecisionRequest;
  corsHeaders: Record<string, string>;
  isEndorsementAdminOverride?: boolean;
}

async function resolvePublicUserIdByEmail(
  supabase: SupabaseClient,
  email: string,
): Promise<string | null> {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail || !normalizedEmail.includes('@')) {
    return null;
  }

  try {
    const { data, error } = await supabase
      .from('users')
      .select('id, email')
      .ilike('email', normalizedEmail)
      .limit(5);

    if (error || !Array.isArray(data)) {
      return null;
    }

    const exactMatch = data.find(
      (row) => typeof row.email === 'string' && row.email.trim().toLowerCase() === normalizedEmail,
    );
    return exactMatch?.id ?? null;
  } catch {
    return null;
  }
}

export async function handleSubmitDecision(params: SubmitDecisionParams): Promise<Response> {
  const {
    supabase,
    approval,
    isExpired,
    authenticatedEmail,
    requestData,
    corsHeaders,
    isEndorsementAdminOverride = false,
  } = params;
  const { token, decision, notes, reviewer_email, attestation_answers } = requestData;

  if (approval.status !== 'pending') {
    return jsonResponse(corsHeaders, 409, {
      success: false,
      error: `This request has already been ${approval.status}`,
      already_decided: true,
      status: approval.status,
      decided_at: approval.decided_at,
      decided_by_email: approval.decided_by_email,
    });
  }

  if (token && isExpired) {
    return jsonResponse(corsHeaders, 410, {
      success: false,
      error: 'This approval token has expired',
      expired: true,
    });
  }

  if (attestation_answers && String(approval.entity_type) !== 'recruitment_endorsement') {
    return jsonResponse(corsHeaders, 400, {
      success: false,
      error: 'Attestation answers are only accepted for recruitment endorsements',
      error_code: 'INVALID_ENTITY_TYPE',
    });
  }

  if (String(approval.entity_type) === 'recruitment_endorsement') {
    if (!attestation_answers) {
      return jsonResponse(corsHeaders, 400, {
        success: false,
        error: 'Endorsement answers are required to decide this request',
        error_code: 'ATTESTATION_REQUIRED',
      });
    }

    const questionsResult = await loadActiveEndorsementQuestions(supabase, corsHeaders);
    if (!questionsResult.ok) {
      return questionsResult.response;
    }

    const validationResult = validateEndorsementAnswers(
      attestation_answers,
      questionsResult.questions,
      corsHeaders,
    );
    if (!validationResult.ok) {
      return validationResult.response;
    }

    const overrideMetadata = isEndorsementAdminOverride
      ? {
          overridden_by_admin: true as const,
          overridden_by_email: authenticatedEmail?.trim().toLowerCase() ?? null,
          overridden_at: new Date().toISOString(),
          override_reason: notes?.trim() ?? '',
        }
      : undefined;

    const persistResult = await persistEndorsementAnswers(
      supabase,
      approval,
      validationResult.visibleAnswers,
      corsHeaders,
      overrideMetadata,
    );
    if (!persistResult.ok) {
      return persistResult.response;
    }
  }

  // Execute apply_approval_decision RPC
  const normalizedAuthEmail = authenticatedEmail?.trim().toLowerCase() || null;
  const normalizedReviewerEmail = reviewer_email?.trim().toLowerCase() || null;
  const normalizedAssignedEmail = approval.assigned_to_email?.trim().toLowerCase() || null;
  const deciderEmail =
    normalizedAuthEmail || normalizedReviewerEmail || normalizedAssignedEmail || 'Approver';
  const decidedByUserId = await resolvePublicUserIdByEmail(supabase, deciderEmail);

  const { data: rpcResult, error: rpcError } = await supabase.rpc('apply_approval_decision', {
    p_approval_id: approval.id,
    p_decision: decision as string,
    p_decision_notes: notes ?? null,
    p_decided_by_user_id: decidedByUserId,
    p_decided_by_email: deciderEmail,
  });

  if (rpcError) {
    console.error('apply_approval_decision RPC error:', rpcError);
    return jsonResponse(corsHeaders, 500, {
      success: false,
      error: rpcError.message || 'Failed to apply approval decision',
      error_code: 'RPC_ERROR',
    });
  }

  // Dispatch outcome notification email to requester if requester_email is known.
  // For form submissions, only dispatch outcome email once the final decision is reached
  // (all approved, or at least one rejected). For other entity types, dispatch immediately.
  const rpcData = (rpcResult as Record<string, unknown>) ?? {};
  const finalDecision = (rpcData.final_decision as 'approved' | 'rejected' | null) ?? null;
  const shouldDispatchOutcomeEmail =
    Boolean(approval.requester_email) &&
    (approval.entity_type !== 'form_submission' || Boolean(finalDecision));

  if (shouldDispatchOutcomeEmail && approval.requester_email) {
    try {
      const outcomeDecision = (finalDecision || decision) as 'approved' | 'rejected';
      await enqueueApprovalOutcomeEmail(supabase, {
        recipientEmail: approval.requester_email,
        requesterName: approval.requester_name,
        title: approval.title,
        decision: outcomeDecision,
        notes,
        approvalId: approval.id,
      });
    } catch (emailErr) {
      console.error('Failed to enqueue approval outcome email:', emailErr);
      // Non-blocking: decision was recorded successfully
    }
  }

  return jsonResponse(corsHeaders, 200, {
    success: true,
    message: `Request successfully ${decision}`,
    status: decision,
    result: rpcResult,
  });
}

export interface DelegateApprovalParams {
  supabase: SupabaseClient;
  requestData: ProcessApprovalDecisionRequest;
  corsHeaders: Record<string, string>;
}

export async function handleDelegateApproval(params: DelegateApprovalParams): Promise<Response> {
  const { supabase, requestData, corsHeaders } = params;
  const { approval_id, assigned_to_email, assigned_to_user_id } = requestData;

  if (!approval_id) {
    return jsonResponse(corsHeaders, 400, {
      success: false,
      error: 'approval_id is required to delegate approval',
    });
  }

  const { data: rawDelegateResult, error: delegateError } = await supabase.rpc(
    'delegate_approval_request',
    {
      p_approval_id: approval_id,
      p_assigned_to_email: assigned_to_email!,
      p_assigned_to_user_id: assigned_to_user_id ?? null,
    },
  );

  if (delegateError) {
    console.error('delegate_approval_request RPC error:', delegateError);
    return jsonResponse(corsHeaders, 500, {
      success: false,
      error: delegateError?.message || 'Failed to delegate approval request',
      error_code: 'RPC_ERROR',
    });
  }

  const delegateResult = (rawDelegateResult as unknown as DelegateRpcData) ?? null;

  if (!delegateResult || delegateResult.success === false) {
    return jsonResponse(corsHeaders, 400, {
      success: false,
      error: delegateResult?.error || 'Failed to delegate request',
    });
  }

  // Enqueue review email to newly assigned reviewer
  if (delegateResult.assigned_to_email && delegateResult.access_token) {
    try {
      const detailList: Array<{ label: string; value: string }> = [
        { label: 'Requester', value: delegateResult.requester_name || 'Requester' },
      ];
      if (delegateResult.summary) {
        detailList.push({ label: 'Summary', value: delegateResult.summary });
      }

      await enqueueApprovalReviewEmail(supabase, {
        assignedToEmail: delegateResult.assigned_to_email,
        subjectTitle: `${delegateResult.title || 'Approval Request'} - ${delegateResult.requester_name || 'Requester'}`,
        heading: 'Approval Review Required',
        description: 'An approval request has been delegated to you for sign-off:',
        details: detailList,
        accessToken: delegateResult.access_token,
        approvalId: delegateResult.approval_id,
      });
    } catch (emailErr) {
      console.error('Failed to enqueue review email during delegation:', emailErr);
    }
  }

  return jsonResponse(corsHeaders, 200, {
    success: true,
    message: `Approval delegated to ${delegateResult.assigned_to_email}`,
    approval_id: delegateResult.approval_id,
    assigned_to_email: delegateResult.assigned_to_email,
  });
}
