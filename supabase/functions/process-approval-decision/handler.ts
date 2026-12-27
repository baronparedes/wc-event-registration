import { AUTH, RATE_LIMIT_PRESETS } from '../_shared/constants.ts';
import { useEdgeHook } from '../_shared/edge.ts';
import { hasMatchingRoleToken, resolveRoleEmails } from '../_shared/roleEmails.ts';
import { logAdminAction, requireAdminAccess } from '../_shared/security.ts';
import { parseFunctionEnvironment } from '../_shared/validation.ts';
import { handleDelegateApproval, handleSubmitDecision } from './decisionHandler.ts';
import { handleGetReviewData } from './reviewDataHandler.ts';
import {
  type ProcessApprovalDecisionRequest,
  jsonResponse,
  processApprovalDecisionSchema,
} from './types.ts';

export { type ProcessApprovalDecisionRequest, processApprovalDecisionSchema };

async function resolveAuthenticatedUser(
  supabase: Parameters<typeof handleSubmitDecision>[0]['supabase'],
  authHeader: string | null,
): Promise<{ userId: string; email: string | null } | null> {
  if (!authHeader || !authHeader.startsWith(AUTH.bearerPrefix)) {
    return null;
  }

  const bearerToken = authHeader.replace(AUTH.bearerPrefix, '').trim();
  if (!bearerToken) {
    return null;
  }

  try {
    const { data, error } = await supabase.auth.getUser(bearerToken);
    if (error || !data?.user?.id) {
      return null;
    }
    return {
      userId: data.user.id,
      email: data.user.email?.trim().toLowerCase() || null,
    };
  } catch {
    return null;
  }
}

async function resolveOptionalAuthenticatedEmail(
  supabase: Parameters<typeof handleSubmitDecision>[0]['supabase'],
  authHeader: string | null,
): Promise<string | null> {
  const user = await resolveAuthenticatedUser(supabase, authHeader);
  return user?.email ?? null;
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

  // Enforce admin authorization for delegation; allow any authenticated assigned approver (or admin) for approval_id actions.
  const isDelegateAction = action === 'delegate_approval';
  let authenticatedEmail: string | null = null;
  let authenticatedUserId: string | null = null;
  let authenticatedRole: string | null = null;
  let canWriteAdminData = false;
  let canManageAdminRoles = false;
  let memberUserId: string | null = null;
  let memberRole: string | null = null;

  if (isDelegateAction) {
    const env = parseFunctionEnvironment();
    if (!env) {
      return jsonResponse(guard.corsHeaders, 500, {
        success: false,
        error: 'Environment not configured',
      });
    }

    const adminAccess = await requireAdminAccess({
      requestId: guard.requestId,
      logPrefix: 'process-approval-decision',
      supabaseUrl: env.supabaseUrl,
      supabaseServiceKey: env.supabaseServiceKey,
      authHeader,
      corsHeaders: guard.corsHeaders,
      requiredPermission: 'canWriteAdminData' as const,
    });

    if (!adminAccess.ok) {
      return adminAccess.response;
    }

    authenticatedEmail = adminAccess.email;
    authenticatedUserId = adminAccess.userId;
    authenticatedRole = adminAccess.role;
    canWriteAdminData = true;
  } else if (!token) {
    const authUser = await resolveAuthenticatedUser(supabase, authHeader);
    if (!authUser) {
      return jsonResponse(guard.corsHeaders, 401, {
        success: false,
        error: 'Authentication required',
        error_code: 'UNAUTHORIZED',
      });
    }

    authenticatedUserId = authUser.userId;
    authenticatedEmail = authUser.email;

    const { data: adminRow } = await supabase
      .from('admins')
      .select('role')
      .eq('auth_user_id', authUser.userId)
      .maybeSingle();
    authenticatedRole = typeof adminRow?.role === 'string' ? adminRow.role : null;

    if (authenticatedEmail) {
      const { data: userRows } = await supabase
        .from('users')
        .select('id, email, role')
        .ilike('email', authenticatedEmail)
        .limit(5);
      const exactMember = Array.isArray(userRows)
        ? userRows.find(
            (u) =>
              typeof u.email === 'string' && u.email.trim().toLowerCase() === authenticatedEmail,
          )
        : null;
      if (exactMember) {
        memberUserId = exactMember.id;
        memberRole = typeof exactMember.role === 'string' ? exactMember.role : null;
      }
    }
  } else if (action === 'submit_decision') {
    const authUser = await resolveAuthenticatedUser(supabase, authHeader);
    if (authUser) {
      authenticatedUserId = authUser.userId;
      authenticatedEmail = authUser.email;
      const { data: adminRow } = await supabase
        .from('admins')
        .select('role')
        .eq('auth_user_id', authUser.userId)
        .maybeSingle();
      authenticatedRole = typeof adminRow?.role === 'string' ? adminRow.role : null;
    } else {
      authenticatedEmail = await resolveOptionalAuthenticatedEmail(supabase, authHeader);
    }
  }

  if (authenticatedRole) {
    const { data: rolePermRows } = await supabase
      .from('admin_role_permissions')
      .select('permission')
      .eq('role', authenticatedRole)
      .in('permission', ['canWriteAdminData', 'canManageAdminRoles']);

    const grantedSet = new Set((rolePermRows ?? []).map((row) => row.permission));
    canWriteAdminData = canWriteAdminData || grantedSet.has('canWriteAdminData');
    canManageAdminRoles =
      grantedSet.has('canManageAdminRoles') ||
      authenticatedRole.trim().toLowerCase() === 'super_admin';
  }

  const isSuperAdminCaller = canManageAdminRoles;
  const isFullAdmin = isSuperAdminCaller || canWriteAdminData;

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
      const normalizedAssignedRole = approval.assigned_to_role?.trim().toLowerCase() ?? null;
      const normalizedAssignedEmail = approval.assigned_to_email?.trim().toLowerCase() ?? null;

      // Non-super-admin write roles (built-in 'admin' and custom roles with canWriteAdminData)
      // cannot override approvals assigned to a Super Admin (by role or specific user)
      if (!token && isFullAdmin && !isSuperAdminCaller) {
        let targetsSuperAdmin = normalizedAssignedRole === 'super_admin';
        if (!targetsSuperAdmin && normalizedAssignedEmail) {
          try {
            const superAdminEmails = await resolveRoleEmails(supabase, ['super_admin']);
            targetsSuperAdmin = superAdminEmails.includes(normalizedAssignedEmail);
          } catch {
            // Fall back to role check if email resolution fails
          }
        }

        if (targetsSuperAdmin) {
          return jsonResponse(guard.corsHeaders, 403, {
            success: false,
            error: 'Admins cannot override approvals assigned to a Super Admin.',
            error_code: 'FORBIDDEN_SUPER_ADMIN_APPROVAL',
          });
        }
      }

      // Non-write roles and members can only approve/decline requests assigned to them directly or to their role
      if (!token && !isFullAdmin) {
        const assignedEmail = normalizedAssignedEmail;
        const normalizedAuthEmail = authenticatedEmail?.trim().toLowerCase() ?? null;
        const assignedRole = normalizedAssignedRole;
        const normalizedAuthRole = authenticatedRole?.trim().toLowerCase() ?? null;

        const isAssignedByEmail = Boolean(
          assignedEmail && normalizedAuthEmail && assignedEmail === normalizedAuthEmail,
        );
        const isAssignedByUserId = Boolean(
          approval.assigned_to_user_id &&
          ((authenticatedUserId && approval.assigned_to_user_id === authenticatedUserId) ||
            (memberUserId && approval.assigned_to_user_id === memberUserId)),
        );
        const isAssignedByAdminRole = Boolean(
          assignedRole && normalizedAuthRole && assignedRole === normalizedAuthRole,
        );
        const isAssignedByMemberRole = Boolean(
          assignedRole && hasMatchingRoleToken(memberRole, [assignedRole]),
        );

        if (
          !isAssignedByEmail &&
          !isAssignedByUserId &&
          !isAssignedByAdminRole &&
          !isAssignedByMemberRole
        ) {
          return jsonResponse(guard.corsHeaders, 403, {
            success: false,
            error: 'You can only approve or decline requests delegated to you or your role.',
            error_code: 'FORBIDDEN_NOT_DELEGATED',
          });
        }
      }

      const decisionResponse = await handleSubmitDecision({
        supabase,
        approval,
        isExpired,
        authenticatedEmail,
        requestData: guard.data,
        corsHeaders: guard.corsHeaders,
      });

      if (decisionResponse.ok && authenticatedUserId && authenticatedRole) {
        const auditAction =
          guard.data.decision === 'approved' ? 'approve_request' : 'decline_request';
        const notesSummary =
          typeof guard.data.notes === 'string' && guard.data.notes.trim().length > 0
            ? guard.data.notes.trim().slice(0, 200)
            : null;
        await logAdminAction({
          adminClient: supabase,
          adminUserId: authenticatedUserId,
          requestId: guard.requestId,
          action: auditAction,
          resourceType: 'approval_request',
          resourceId: approval.id,
          metadata: {
            request_type: approval.entity_type,
            target_id: approval.entity_id,
            title: approval.title,
            requester_name: approval.requester_name,
            decision: guard.data.decision ?? null,
            notes_summary: notesSummary,
          },
        });
      }

      return decisionResponse;
    }

    if (action === 'delegate_approval') {
      if (!isSuperAdminCaller) {
        const normalizedAssignedRole = approval.assigned_to_role?.trim().toLowerCase() ?? null;
        const normalizedAssignedEmail = approval.assigned_to_email?.trim().toLowerCase() ?? null;
        let targetsSuperAdmin = normalizedAssignedRole === 'super_admin';
        if (!targetsSuperAdmin && normalizedAssignedEmail) {
          try {
            const superAdminEmails = await resolveRoleEmails(supabase, ['super_admin']);
            targetsSuperAdmin = superAdminEmails.includes(normalizedAssignedEmail);
          } catch {
            // Fall back to role check
          }
        }
        if (targetsSuperAdmin) {
          return jsonResponse(guard.corsHeaders, 403, {
            success: false,
            error: 'Admins cannot reassign approvals assigned to a Super Admin.',
            error_code: 'FORBIDDEN_SUPER_ADMIN_APPROVAL',
          });
        }
      }

      const delegateResponse = await handleDelegateApproval({
        supabase,
        requestData: guard.data,
        corsHeaders: guard.corsHeaders,
      });

      if (delegateResponse.ok && authenticatedUserId) {
        await logAdminAction({
          adminClient: supabase,
          adminUserId: authenticatedUserId,
          requestId: guard.requestId,
          action: 'delegate_approval_request',
          resourceType: 'approval_request',
          resourceId: approval.id,
          metadata: {
            request_type: approval.entity_type,
            target_id: approval.entity_id,
            title: approval.title,
            previous_assignee_email: approval.assigned_to_email ?? null,
            assignee_email: guard.data.assigned_to_email ?? null,
          },
        });
      }

      return delegateResponse;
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
