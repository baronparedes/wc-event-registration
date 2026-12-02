import { RATE_LIMIT_PRESETS } from '../_shared/constants.ts';
import { useEdgeHook } from '../_shared/edge.ts';
import { handleDelegateApproval, handleSubmitDecision } from './decisionHandler.ts';
import { handleGetReviewData } from './reviewDataHandler.ts';
import {
  type ProcessApprovalDecisionRequest,
  jsonResponse,
  processApprovalDecisionSchema,
} from './types.ts';

export { type ProcessApprovalDecisionRequest, processApprovalDecisionSchema };

export async function handleProcessApprovalDecision(req: Request): Promise<Response> {
  const guard = await useEdgeHook({
    req,
    functionName: 'process-approval-decision',
    method: 'POST',
    schema: processApprovalDecisionSchema,
    publicRateLimit: {
      scope: 'process-approval-decision',
      windowMs: RATE_LIMIT_PRESETS.submitRegistration.windowMs,
      maxHits: RATE_LIMIT_PRESETS.submitRegistration.maxHits,
    },
  });

  if (!guard.valid) {
    return guard.response;
  }

  const { action, token, approval_id } = guard.data;
  const supabase = guard.client;

  try {
    // 1. Fetch approval request
    let query = supabase.from('approval_requests').select('*');
    if (token) {
      query = query.eq('access_token', token);
    } else if (approval_id) {
      query = query.eq('id', approval_id);
    }

    const { data: approval, error: fetchError } = await query.maybeSingle();

    if (fetchError) {
      console.error('Error fetching approval request:', fetchError);
      return jsonResponse(guard.corsHeaders, 500, {
        success: false,
        error: 'Database error fetching approval request',
        error_code: 'DB_ERROR',
      });
    }

    if (!approval) {
      return jsonResponse(guard.corsHeaders, 404, {
        success: false,
        error: 'Approval request not found or invalid token',
        error_code: 'NOT_FOUND',
      });
    }

    const isExpired = approval.token_expires_at
      ? new Date(approval.token_expires_at) < new Date()
      : false;

    // 2. Dispatch action
    if (action === 'get_review_data') {
      return await handleGetReviewData(supabase, approval, isExpired, guard.corsHeaders);
    }

    if (action === 'submit_decision') {
      return await handleSubmitDecision({
        supabase,
        approval,
        isExpired,
        userId: guard.userId,
        requestData: guard.data,
        corsHeaders: guard.corsHeaders,
      });
    }

    if (action === 'delegate_approval') {
      return await handleDelegateApproval({
        supabase,
        requestData: guard.data,
        corsHeaders: guard.corsHeaders,
      });
    }

    return jsonResponse(guard.corsHeaders, 400, {
      success: false,
      error: 'Unsupported action',
    });
  } catch (error) {
    console.error('Unexpected error in handleProcessApprovalDecision:', error);
    return jsonResponse(guard.corsHeaders, 500, {
      success: false,
      error: 'Internal server error processing approval decision',
    });
  }
}
