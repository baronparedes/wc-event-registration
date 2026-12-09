import { AUTH, RATE_LIMIT_PRESETS } from '../_shared/constants.ts';
import { useEdgeHook } from '../_shared/edge.ts';
import { requireAdminAccess } from '../_shared/security.ts';
import { parseFunctionEnvironment } from '../_shared/validation.ts';
import { handleDelegateApproval, handleSubmitDecision } from './decisionHandler.ts';
import { handleGetReviewData } from './reviewDataHandler.ts';
import {
  type ProcessApprovalDecisionRequest,
  jsonResponse,
  processApprovalDecisionSchema,
} from './types.ts';

export { type ProcessApprovalDecisionRequest, processApprovalDecisionSchema };

async function resolveOptionalAuthenticatedEmail(
  supabase: Parameters<typeof handleSubmitDecision>[0]['supabase'],
  authHeader: string | null,
): Promise<string | null> {
  if (!authHeader || !authHeader.startsWith(AUTH.bearerPrefix)) {
    return null;
  }

  const bearerToken = authHeader.replace(AUTH.bearerPrefix, '').trim();
  if (!bearerToken) {
    return null;
  }

  try {
    const { data, error } = await supabase.auth.getUser(bearerToken);
    if (error || !data?.user?.email) {
      return null;
    }
    return data.user.email.trim().toLowerCase() || null;
  } catch {
    return null;
  }
}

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
  const authHeader = req.headers.get('authorization');

  // Enforce admin authorization for delegation and approval_id-based actions (no public review token).
  const requiresAdminAuth = action === 'delegate_approval' || !token;
  let authenticatedEmail: string | null = null;
  let authenticatedUserId: string | null = null;
  let authenticatedRole: string | null = null;

  if (requiresAdminAuth) {
    const env = parseFunctionEnvironment();
    if (!env) {
      return jsonResponse(guard.corsHeaders, 500, {
        success: false,
        error: 'Environment not configured',
      });
    }

    const isDelegateAction = action === 'delegate_approval';
    const adminAccess = await requireAdminAccess({
      requestId: guard.requestId,
      logPrefix: 'process-approval-decision',
      supabaseUrl: env.supabaseUrl,
      supabaseServiceKey: env.supabaseServiceKey,
      authHeader,
      corsHeaders: guard.corsHeaders,
      ...(isDelegateAction
        ? { requiredPermission: 'canWriteAdminData' as const }
        : {
            allowedRoles: ['super_admin', 'admin', 'slod'] as const,
            requiredPermission: 'canReadAdminData' as const,
          }),
    });

    if (!adminAccess.ok) {
      return adminAccess.response;
    }

    authenticatedEmail = adminAccess.email;
    authenticatedUserId = adminAccess.userId;
    authenticatedRole = adminAccess.role;
  } else if (action === 'submit_decision') {
    authenticatedEmail = await resolveOptionalAuthenticatedEmail(supabase, authHeader);
  }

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
      // SLOD users can view all approvals, but can only approve/decline requests delegated to them
      if (!token && authenticatedRole === 'slod') {
        const assignedEmail = approval.assigned_to_email?.trim().toLowerCase() ?? null;
        const normalizedAuthEmail = authenticatedEmail?.trim().toLowerCase() ?? null;
        const isAssignedByEmail = Boolean(
          assignedEmail && normalizedAuthEmail && assignedEmail === normalizedAuthEmail,
        );
        const isAssignedByUserId = Boolean(
          approval.assigned_to_user_id &&
          authenticatedUserId &&
          approval.assigned_to_user_id === authenticatedUserId,
        );

        if (!isAssignedByEmail && !isAssignedByUserId) {
          return jsonResponse(guard.corsHeaders, 403, {
            success: false,
            error: 'You can only approve or decline requests delegated to you.',
            error_code: 'FORBIDDEN_NOT_DELEGATED',
          });
        }
      }

      return await handleSubmitDecision({
        supabase,
        approval,
        isExpired,
        authenticatedEmail,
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
