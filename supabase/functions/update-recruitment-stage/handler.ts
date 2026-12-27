import { RATE_LIMIT_PRESETS } from '../_shared/constants.ts';
import { useEdgeHook } from '../_shared/edge.ts';
import { logAdminAction } from '../_shared/security.ts';
import { response } from './actions/helpers.ts';
import { actionRoutes } from './actions/index.ts';
import { updateRecruitmentStageSchema } from './schemas.ts';

export { updateRecruitmentStageSchema };

export async function handleUpdateRecruitmentStage(req: Request): Promise<Response> {
  const hasAuthHeader = Boolean(req.headers.get('authorization'));

  const guard = hasAuthHeader
    ? await useEdgeHook({
        req,
        functionName: 'update-recruitment-stage',
        method: 'POST',
        requireAuth: true,
        schema: updateRecruitmentStageSchema,
        publicRateLimit: {
          scope: 'update-recruitment-stage',
          windowMs: RATE_LIMIT_PRESETS.submitRegistration.windowMs,
          maxHits: RATE_LIMIT_PRESETS.submitRegistration.maxHits,
        },
      })
    : await useEdgeHook({
        req,
        functionName: 'update-recruitment-stage',
        method: 'POST',
        schema: updateRecruitmentStageSchema,
        publicRateLimit: {
          scope: 'update-recruitment-stage',
          windowMs: RATE_LIMIT_PRESETS.submitRegistration.windowMs,
          maxHits: RATE_LIMIT_PRESETS.submitRegistration.maxHits,
        },
      });

  if (!guard.valid) return guard.response;

  const { action, application_id: applicationId, token } = guard.data;
  const supabase = guard.client;
  const userId = guard.userId;

  const isApplicantSelfService =
    action === 'complete_vmt' || action === 'save_commitments' || action === 'resend_endorsement';

  if (!token) {
    if (!userId) {
      return response(401, { success: false, error: 'Unauthorized' }, guard.corsHeaders);
    }
    const { data: authUser, error: authUserError } = await supabase.auth.admin.getUserById(userId);
    if (authUserError || !authUser.user?.email) {
      return response(
        401,
        { success: false, error: 'Unable to verify applicant identity' },
        guard.corsHeaders,
      );
    }
    const normalizedEmail = authUser.user.email.toLowerCase();

    const { data: adminRecord } = await supabase
      .from('admins')
      .select('role')
      .eq('auth_user_id', userId)
      .maybeSingle();
    const adminRole = adminRecord?.role ?? null;
    const adminPermissions = new Set<string>();
    if (adminRole) {
      const { data: permRows } = await supabase
        .from('admin_role_permissions')
        .select('permission')
        .eq('role', adminRole);
      for (const row of permRows ?? []) {
        if (row.permission) adminPermissions.add(row.permission);
      }
    }
    const isReviewer = adminPermissions.has('canManageRecruitment');
    const canOverrideEndorsementGate = adminPermissions.has('canManageRecruitment');

    const { data: application, error: applicationError } = await supabase
      .from('recruitment_applications')
      .select('*')
      .eq('id', applicationId)
      .maybeSingle();

    if (applicationError || !application) {
      return response(
        404,
        { success: false, error: 'Recruitment application not found' },
        guard.corsHeaders,
      );
    }

    if (
      (!isReviewer || isApplicantSelfService) &&
      application.auth_user_id !== userId &&
      application.email.toLowerCase() !== normalizedEmail
    ) {
      return response(
        404,
        { success: false, error: 'Recruitment application not found' },
        guard.corsHeaders,
      );
    }

    if (!isReviewer && application.auth_user_id === null && action !== 'complete_vmt') {
      const { error } = await supabase
        .from('recruitment_applications')
        .update({ auth_user_id: userId })
        .eq('id', application.id);
      if (error) {
        return response(
          500,
          { success: false, error: 'Failed to link applicant account' },
          guard.corsHeaders,
        );
      }
      application.auth_user_id = userId;
    }

    const route = actionRoutes[action];
    if (!route) {
      return response(400, { success: false, error: 'Invalid action' }, guard.corsHeaders);
    }

    if (route.requiresReviewer && !isReviewer) {
      return response(
        403,
        { success: false, error: 'Reviewer access required' },
        guard.corsHeaders,
      );
    }

    const actionResponse = await route.handle({
      supabase,
      request: guard.data,
      application,
      authUser: authUser.user,
      userId,
      normalizedEmail,
      adminRole,
      isReviewer,
      canOverrideEndorsementGate,
      corsHeaders: guard.corsHeaders,
    });

    if (actionResponse.ok && isReviewer && adminRole) {
      let auditAction: string | null = null;
      const auditMeta: Record<string, string | number | boolean | null> = {
        applicant_name: application.full_name,
        email: application.email,
      };

      if (action === 'update_stage' && guard.data.override_endorsement_gate) {
        auditAction = 'override_recruitment_endorsement';
        auditMeta.step_number = guard.data.step_number ?? null;
        auditMeta.status = guard.data.status ?? null;
      } else if (action === 'request_endorsement') {
        auditAction = 'change_recruitment_dgroup_leader';
        auditMeta.leader_name = guard.data.leader_name ?? null;
        auditMeta.leader_email = guard.data.leader_email ?? null;
      } else if (action === 'resend_endorsement') {
        auditAction = 'resend_recruitment_endorsement';
      } else if (
        action === 'repeat_step' ||
        action === 'return_to_observation' ||
        action === 'return_to_interview'
      ) {
        auditAction = 'repeat_recruitment_stage';
        auditMeta.stage_action = action;
        auditMeta.step_number = guard.data.step_number ?? null;
      } else if (action === 'cancel_schedule') {
        auditAction = 'cancel_recruitment_schedule';
        auditMeta.step_number = guard.data.step_number ?? null;
        auditMeta.notes_summary = guard.data.notes ? guard.data.notes.trim().slice(0, 200) : null;
      }

      if (auditAction) {
        await logAdminAction({
          adminClient: supabase,
          adminUserId: userId,
          requestId: guard.requestId,
          action: auditAction,
          resourceType: 'recruitment_application',
          resourceId: application.id,
          metadata: auditMeta,
        });
      }
    }

    return actionResponse;
  }

  // Token-authenticated flow for applicant self-service
  if (!isApplicantSelfService) {
    return response(
      403,
      { success: false, error: 'Token access is restricted to applicant actions' },
      guard.corsHeaders,
    );
  }

  const { data: application, error: applicationError } = await supabase
    .from('recruitment_applications')
    .select('*')
    .eq('id', applicationId)
    .maybeSingle();

  if (
    applicationError ||
    !application ||
    application.access_token !== token ||
    application.status !== 'active'
  ) {
    return response(
      404,
      { success: false, error: 'Recruitment application not found' },
      guard.corsHeaders,
    );
  }

  const route = actionRoutes[action];
  if (!route || route.requiresReviewer) {
    return response(403, { success: false, error: 'Invalid action' }, guard.corsHeaders);
  }

  const resolvedUserId = application.auth_user_id ?? '00000000-0000-0000-0000-000000000000';
  return route.handle({
    supabase,
    request: guard.data,
    application,
    authUser: null,
    userId: resolvedUserId,
    normalizedEmail: application.email.toLowerCase(),
    adminRole: null,
    isReviewer: false,
    canOverrideEndorsementGate: false,
    corsHeaders: guard.corsHeaders,
  });
}
