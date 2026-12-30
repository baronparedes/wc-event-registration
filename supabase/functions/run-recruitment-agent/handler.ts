import { useEdgeHook } from '@/shared/edge.ts';
import { errorResponse, jsonResponse } from '@/shared/http.ts';
import {
  AgentNotConfiguredError,
  executeRecruitmentAgentScan,
} from '@/shared/recruitmentAgent/service.ts';
import { runRecruitmentAgentPayloadSchema } from '@/shared/recruitmentAgent/types.ts';
import {
  enforceDistributedRateLimit,
  enforceInMemoryRateLimit,
  logAdminAction,
  shouldUseDistributedRateLimit,
} from '@/shared/security.ts';

const ALLOWED_SCAN_PERMISSIONS = new Set<string>(['canReviewRecruitment', 'canManageRecruitment']);

const SCAN_RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000;
const SCAN_RATE_LIMIT_MAX_HITS = 6;

export async function handleRunRecruitmentAgent(req: Request): Promise<Response> {
  const hook = await useEdgeHook({
    req,
    functionName: 'run-recruitment-agent',
    method: 'POST',
    requireAdmin: false,
    requireAuth: true,
    schema: runRecruitmentAgentPayloadSchema,
  });

  if (!hook.valid) {
    return hook.response;
  }

  const { client: supabase, data: payload, corsHeaders, requestId, userId } = hook;
  if (!userId) {
    return errorResponse(corsHeaders, 401, 'Unauthorized');
  }

  // Check caller RBAC permissions
  const { data: adminRecord } = await supabase
    .from('admins')
    .select('role')
    .eq('auth_user_id', userId)
    .maybeSingle();

  let hasPermission = false;
  if (adminRecord?.role) {
    const { data: permRows } = await supabase
      .from('admin_role_permissions')
      .select('permission')
      .eq('role', adminRecord.role);

    hasPermission = (permRows ?? []).some((row) => ALLOWED_SCAN_PERMISSIONS.has(row.permission));
  }

  if (!hasPermission) {
    return errorResponse(
      corsHeaders,
      403,
      'Forbidden: Recruitment reviewer or manager permission required',
    );
  }

  // Rate limit per user (6 scans per 5 minutes)
  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const rateLimitOptions = {
    key: `run-recruitment-agent:${userId}`,
    windowMs: SCAN_RATE_LIMIT_WINDOW_MS,
    maxHits: SCAN_RATE_LIMIT_MAX_HITS,
  };
  const rateLimitResult = shouldUseDistributedRateLimit(supabaseUrl)
    ? await enforceDistributedRateLimit(supabase, rateLimitOptions)
    : enforceInMemoryRateLimit(rateLimitOptions);

  if (!rateLimitResult.allowed) {
    return errorResponse(
      corsHeaders,
      429,
      'Too many pipeline scans. Please wait a moment before scanning again.',
      undefined,
      {
        error_code: 'RATE_LIMITED',
        retry_after_seconds: rateLimitResult.retryAfterSeconds,
      },
    );
  }

  try {
    const result = await executeRecruitmentAgentScan({
      supabase,
      triggeredBy: userId,
      payload,
    });

    await logAdminAction({
      adminClient: supabase,
      adminUserId: userId,
      action: 'run_recruitment_agent_scan',
      resourceType: 'recruitment_agent_run',
      resourceId: result.run.id,
      metadata: {
        trigger_source: payload.triggerSource,
        applicants_scanned: result.run.applicants_scanned,
        proposals_created: result.run.proposals_created,
      },
      requestId,
      source: 'edge_function',
    });

    return jsonResponse(
      corsHeaders,
      {
        success: true,
        run: result.run,
        proposals: result.proposals,
      },
      200,
    );
  } catch (err) {
    if (err instanceof AgentNotConfiguredError) {
      return errorResponse(corsHeaders, 503, err.message);
    }
    const message = err instanceof Error ? err.message : 'Failed to run recruitment agent scan';
    console.error('[run-recruitment-agent] Error:', message, { requestId });
    return errorResponse(corsHeaders, 500, message);
  }
}
