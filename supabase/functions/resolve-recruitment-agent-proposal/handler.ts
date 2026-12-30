import type { Json } from '@/shared/database.types.ts';
import { useEdgeHook } from '@/shared/edge.ts';
import { errorResponse, jsonResponse } from '@/shared/http.ts';
import type { ProposedPayload } from '@/shared/recruitmentAgent/types.ts';
import { logAdminAction } from '@/shared/security.ts';

import { type ExecutorActor, executeAgentProposal } from './executors.ts';
import { type ProposalResolutionOutcome, resolveRecruitmentAgentProposalSchema } from './types.ts';

const BASE_AGENT_PERMISSIONS = new Set<string>(['canReviewRecruitment', 'canManageRecruitment']);

export async function handleResolveRecruitmentAgentProposal(req: Request): Promise<Response> {
  const hook = await useEdgeHook({
    req,
    functionName: 'resolve-recruitment-agent-proposal',
    method: 'POST',
    requireAdmin: false,
    requireAuth: true,
    schema: resolveRecruitmentAgentProposalSchema,
  });

  if (!hook.valid) {
    return hook.response;
  }

  const { client: supabase, data: payload, corsHeaders, requestId, userId } = hook;
  if (!userId) {
    return errorResponse(corsHeaders, 401, 'Unauthorized');
  }

  // Load caller role & full RBAC permissions
  const { data: adminRecord } = await supabase
    .from('admins')
    .select('role')
    .eq('auth_user_id', userId)
    .maybeSingle();

  const permissionSet = new Set<string>();
  if (adminRecord?.role) {
    const { data: permRows } = await supabase
      .from('admin_role_permissions')
      .select('permission')
      .eq('role', adminRecord.role);

    for (const row of permRows ?? []) {
      permissionSet.add(row.permission);
    }
  }

  const hasBasePermission = [...BASE_AGENT_PERMISSIONS].some((p) => permissionSet.has(p));
  if (!hasBasePermission) {
    return errorResponse(
      corsHeaders,
      403,
      'Forbidden: Recruitment reviewer or manager permission required',
    );
  }

  // Resolve actor display metadata for notes
  const { data: authUserData } = await supabase.auth.admin.getUserById(userId);
  const userEmail = authUserData?.user?.email ?? null;
  const { data: memberUser } = await supabase
    .from('users')
    .select('full_name, avatar_object_key')
    .or(
      userEmail
        ? `auth_user_id.eq.${userId},email.ilike.${userEmail}`
        : `auth_user_id.eq.${userId}`,
    )
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  const actor: ExecutorActor = {
    userId,
    authorName: memberUser?.full_name || userEmail?.split('@')[0] || 'Recruitment Reviewer',
    authorRole: adminRecord?.role ? adminRecord.role.toUpperCase() : null,
    avatarObjectKey: memberUser?.avatar_object_key ?? null,
  };

  // Load target proposals
  const { data: proposals, error: fetchError } = await supabase
    .from('recruitment_agent_proposals')
    .select('*')
    .in('id', payload.proposalIds);

  if (fetchError) {
    return errorResponse(corsHeaders, 500, `Failed to load proposals: ${fetchError.message}`);
  }

  const proposalMap = new Map((proposals ?? []).map((p) => [p.id, p]));
  const outcomes: ProposalResolutionOutcome[] = [];
  const nowIso = new Date().toISOString();

  for (const proposalId of payload.proposalIds) {
    const proposal = proposalMap.get(proposalId);
    if (!proposal) {
      outcomes.push({
        proposalId,
        status: 'failed',
        message: 'Proposal not found',
      });
      continue;
    }

    if (proposal.status !== 'pending') {
      outcomes.push({
        proposalId,
        status: 'failed',
        message: `Proposal is already ${proposal.status}`,
      });
      continue;
    }

    if (payload.decision === 'dismiss') {
      const { error: dismissError } = await supabase
        .from('recruitment_agent_proposals')
        .update({
          status: 'dismissed',
          reviewed_by: userId,
          reviewed_at: nowIso,
          updated_at: nowIso,
        })
        .eq('id', proposal.id)
        .eq('status', 'pending');

      if (dismissError) {
        outcomes.push({
          proposalId,
          status: 'failed',
          message: `Failed to dismiss proposal: ${dismissError.message}`,
        });
        continue;
      }

      await logAdminAction({
        adminClient: supabase,
        adminUserId: userId,
        action: 'recruitment_agent_proposal_dismissed',
        resourceType: 'recruitment_agent_proposal',
        resourceId: proposal.id,
        metadata: {
          action_type: proposal.action_type,
          application_id: proposal.application_id,
        },
        requestId,
        source: 'edge_function',
      });

      outcomes.push({
        proposalId,
        status: 'dismissed',
        message: 'Proposal dismissed',
      });
      continue;
    }

    // Approve & Execute — enforce per-proposal required_permission
    if (
      !permissionSet.has(proposal.required_permission) &&
      !permissionSet.has('canManageRecruitment')
    ) {
      outcomes.push({
        proposalId,
        status: 'failed',
        message: `Insufficient permission (${proposal.required_permission} required)`,
      });
      continue;
    }

    const basePayload =
      proposal.proposed_payload && typeof proposal.proposed_payload === 'object'
        ? (proposal.proposed_payload as ProposedPayload)
        : {};
    const inlineEdits = payload.editedPayloads?.[proposal.id];
    const effectivePayload: ProposedPayload = inlineEdits
      ? { ...basePayload, ...inlineEdits }
      : basePayload;

    try {
      const execResult = await executeAgentProposal({
        supabase,
        proposal,
        effectivePayload,
        actor,
      });

      await supabase
        .from('recruitment_agent_proposals')
        .update({
          status: 'executed',
          edited_payload: inlineEdits ? (inlineEdits as unknown as Json) : null,
          reviewed_by: userId,
          reviewed_at: nowIso,
          execution_result: execResult.details as unknown as Json,
          execution_error: null,
          updated_at: nowIso,
        })
        .eq('id', proposal.id);

      await logAdminAction({
        adminClient: supabase,
        adminUserId: userId,
        action: 'recruitment_agent_proposal_executed',
        resourceType: 'recruitment_agent_proposal',
        resourceId: proposal.id,
        metadata: {
          action_type: proposal.action_type,
          application_id: proposal.application_id,
          edited: Boolean(inlineEdits),
          result: execResult.details as unknown as Json,
        },
        requestId,
        source: 'edge_function',
      });

      outcomes.push({
        proposalId,
        status: 'executed',
        message: execResult.message,
        result: execResult.details,
      });
    } catch (err) {
      const errMessage = err instanceof Error ? err.message : 'Execution failed';
      await supabase
        .from('recruitment_agent_proposals')
        .update({
          status: 'failed',
          edited_payload: inlineEdits ? (inlineEdits as unknown as Json) : null,
          reviewed_by: userId,
          reviewed_at: nowIso,
          execution_error: errMessage,
          updated_at: nowIso,
        })
        .eq('id', proposal.id);

      outcomes.push({
        proposalId,
        status: 'failed',
        message: errMessage,
      });
    }
  }

  const succeededCount = outcomes.filter((o) => o.status !== 'failed').length;
  const failedCount = outcomes.filter((o) => o.status === 'failed').length;

  return jsonResponse(
    corsHeaders,
    {
      success: failedCount === 0,
      succeededCount,
      failedCount,
      outcomes,
    },
    200,
  );
}
