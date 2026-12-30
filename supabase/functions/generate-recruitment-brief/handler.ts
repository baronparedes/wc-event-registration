import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { generateText } from 'ai';

import { getGoogleAiApiKey, getGoogleAiModel } from '@/shared/ai.ts';
import { useEdgeHook } from '@/shared/edge.ts';
import { errorResponse, jsonResponse } from '@/shared/http.ts';
import {
  enforceDistributedRateLimit,
  enforceInMemoryRateLimit,
  shouldUseDistributedRateLimit,
} from '@/shared/security.ts';

import {
  getSystemPrompt,
  getUserPrompt,
  parseBriefResponse,
  sanitizeRecruitmentContext,
} from './prompt.ts';
import { generateRecruitmentBriefPayloadSchema } from './types.ts';

const ALLOWED_RECRUITMENT_PERMISSIONS = new Set<string>([
  'canReviewRecruitment',
  'canManageRecruitment',
  'canDeployRecruitment',
]);

const ACTIVE_REVIEWER_TRANSACTION_STATUSES = new Set<string>([
  'scheduled',
  'in_progress',
  'pending',
]);

const BRIEF_RATE_LIMIT_WINDOW_MS = 60 * 1000;
const BRIEF_RATE_LIMIT_MAX_HITS = 20;

export async function handleGenerateRecruitmentBrief(req: Request): Promise<Response> {
  const startTime = performance.now();

  const hook = await useEdgeHook({
    req,
    functionName: 'generate-recruitment-brief',
    method: 'POST',
    requireAdmin: false,
    requireAuth: true,
    schema: generateRecruitmentBriefPayloadSchema,
  });

  if (!hook.valid) {
    return hook.response;
  }

  const { client: supabase, data: payload, corsHeaders, requestId, userId } = hook;

  if (!userId) {
    return errorResponse(corsHeaders, 401, 'Unauthorized');
  }

  // Enforce per-user rate limit (20 requests / minute)
  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const rateLimitOptions = {
    key: `generate-recruitment-brief:${userId}`,
    windowMs: BRIEF_RATE_LIMIT_WINDOW_MS,
    maxHits: BRIEF_RATE_LIMIT_MAX_HITS,
  };
  const rateLimitResult = shouldUseDistributedRateLimit(supabaseUrl)
    ? await enforceDistributedRateLimit(supabase, rateLimitOptions)
    : enforceInMemoryRateLimit(rateLimitOptions);

  if (!rateLimitResult.allowed) {
    return errorResponse(
      corsHeaders,
      429,
      'Too many brief requests. Please wait a moment before trying again.',
      undefined,
      {
        error_code: 'RATE_LIMITED',
        retry_after_seconds: rateLimitResult.retryAfterSeconds,
      },
    );
  }

  // Check RBAC permissions for caller
  let hasRecruitmentPermission = false;
  const { data: adminRecord } = await supabase
    .from('admins')
    .select('role')
    .eq('auth_user_id', userId)
    .maybeSingle();

  if (adminRecord?.role) {
    const { data: permRows } = await supabase
      .from('admin_role_permissions')
      .select('permission')
      .eq('role', adminRecord.role);

    hasRecruitmentPermission = (permRows ?? []).some((row) =>
      ALLOWED_RECRUITMENT_PERMISSIONS.has(row.permission),
    );
  }

  // Fetch application and transactions first so we can verify existence & assigned reviewer access
  const [applicationResult, transactionsResult] = await Promise.all([
    supabase
      .from('recruitment_applications')
      .select(
        'id, application_type, status, current_step, desired_role, confirmed_role, source_member_role, life_stage, gender, vmt_registered, full_name, first_name, last_name, middle_name, nickname, email, phone, dgroup_approval_id, service_commitments, spiritual_background, dgroup_info, survey_answers, survey_score, survey_total',
      )
      .eq('id', payload.applicationId)
      .maybeSingle(),
    supabase
      .from('recruitment_pipeline_transactions')
      .select(
        'step_number, step_key, attempt_number, status, notes, assigned_reviewer_id, created_at',
      )
      .eq('application_id', payload.applicationId)
      .order('created_at', { ascending: false }),
  ]);

  if (applicationResult.error || !applicationResult.data) {
    return errorResponse(corsHeaders, 404, 'Recruitment application not found');
  }

  const application = applicationResult.data;
  const transactions = transactionsResult.data ?? [];

  if (!hasRecruitmentPermission) {
    const reviewerIds = new Set<string>([userId]);

    const { data: authUserData } = await supabase.auth.admin.getUserById(userId);
    const normalizedEmail = authUserData?.user?.email?.toLowerCase();

    if (normalizedEmail) {
      const { data: memberRows } = await supabase
        .from('users')
        .select('id')
        .or(`auth_user_id.eq.${userId},email.ilike.${normalizedEmail}`);

      for (const memberRow of memberRows ?? []) {
        if (memberRow?.id) reviewerIds.add(memberRow.id);
      }
    } else {
      const { data: memberRows } = await supabase
        .from('users')
        .select('id')
        .eq('auth_user_id', userId);

      for (const memberRow of memberRows ?? []) {
        if (memberRow?.id) reviewerIds.add(memberRow.id);
      }
    }

    const isAssignedReviewer = transactions.some(
      (tx) =>
        Boolean(tx.assigned_reviewer_id) &&
        reviewerIds.has(tx.assigned_reviewer_id!) &&
        ACTIVE_REVIEWER_TRANSACTION_STATUSES.has(tx.status),
    );

    if (!isAssignedReviewer) {
      return errorResponse(
        corsHeaders,
        403,
        'You do not have permission to generate a brief for this application.',
      );
    }
  }

  const apiKey = getGoogleAiApiKey();
  const model = getGoogleAiModel();

  if (!apiKey) {
    console.error('[generate-recruitment-brief] GOOGLE_API_KEY is not configured', { requestId });
    return errorResponse(corsHeaders, 500, 'AI brief service is not configured');
  }

  // Fetch supporting recruitment context in parallel
  const [
    stepNotesResult,
    interviewSheetsResult,
    evaluationSheetsResult,
    settingsResult,
    endorsementResult,
  ] = await Promise.all([
    supabase
      .from('recruitment_step_notes')
      .select('step_number, author_role, content, created_at')
      .eq('application_id', payload.applicationId)
      .order('created_at', { ascending: true }),
    supabase
      .from('recruitment_interview_sheets')
      .select(
        'attempt_number, status, recommendation, overall_remarks, checklist_responses, question_responses',
      )
      .eq('application_id', payload.applicationId)
      .order('attempt_number', { ascending: false }),
    supabase
      .from('recruitment_evaluation_sheets')
      .select(
        'attempt_number, role, status, computed_rating, computed_recommendation, recommendation, comments, rated_items_count',
      )
      .eq('application_id', payload.applicationId)
      .order('attempt_number', { ascending: false }),
    supabase.from('app_settings').select('value').eq('key', 'recruitment').maybeSingle(),
    application.dgroup_approval_id
      ? supabase
          .from('approval_requests')
          .select('status, decision_notes, metadata')
          .eq('id', application.dgroup_approval_id)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);

  const sanitizedContext = sanitizeRecruitmentContext({
    application,
    transactions,
    stepNotes: stepNotesResult.data ?? [],
    interviewSheets: interviewSheetsResult.data ?? [],
    evaluationSheets: evaluationSheetsResult.data ?? [],
    endorsement: endorsementResult.data ?? null,
    recruitmentSettings: settingsResult.data?.value ?? null,
  });

  try {
    const google = createGoogleGenerativeAI({ apiKey });
    const systemPrompt = getSystemPrompt(payload.mode);
    const userPrompt = getUserPrompt(payload.mode, sanitizedContext);

    console.log('[generate-recruitment-brief] Requesting Gemini brief', {
      requestId,
      model,
      mode: payload.mode,
      applicationId: payload.applicationId,
    });

    const result = await generateText({
      model: google(model),
      system: systemPrompt,
      prompt: userPrompt,
    });

    const durationMs = Math.round(performance.now() - startTime);
    console.log('[generate-recruitment-brief] Brief generated successfully', {
      requestId,
      durationMs,
      mode: payload.mode,
      finishReason: result.finishReason,
      usage: result.usage,
    });

    const brief = parseBriefResponse(payload.mode, result.text);

    return jsonResponse(corsHeaders, {
      success: true,
      brief,
    });
  } catch (error) {
    console.error('[generate-recruitment-brief] Failed to generate recruitment brief', {
      requestId,
      mode: payload.mode,
      error: error instanceof Error ? error.message : String(error),
    });
    return errorResponse(
      corsHeaders,
      500,
      'Failed to generate recruitment brief. Please try again.',
    );
  }
}
