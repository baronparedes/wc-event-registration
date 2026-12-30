import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { generateText } from 'ai';

import { getGoogleAiApiKey, getGoogleAiModel } from '@/shared/ai.ts';
import { useEdgeHook } from '@/shared/edge.ts';
import { errorResponse, jsonResponse } from '@/shared/http.ts';

import {
  getRecruitmentStepTitle,
  getSystemPrompt,
  getUserPrompt,
  parseDraftResponse,
} from './prompt.ts';
import {
  type AnonymizedRecruitmentContext,
  generateRecruitmentDraftPayloadSchema,
} from './types.ts';

const MS_PER_DAY = 1000 * 60 * 60 * 24;

const ACTIVE_REVIEWER_TRANSACTION_STATUSES = new Set(['scheduled', 'in_progress', 'pending']);

function computeWholeDaysSince(isoTimestamp: string | null | undefined, nowMs: number): number {
  if (!isoTimestamp) return 0;
  const parsed = Date.parse(isoTimestamp);
  if (Number.isNaN(parsed)) return 0;
  return Math.max(0, Math.floor((nowMs - parsed) / MS_PER_DAY));
}

export async function handleGenerateRecruitmentDraft(req: Request): Promise<Response> {
  const startTime = performance.now();

  const hook = await useEdgeHook({
    req,
    functionName: 'generate-recruitment-draft',
    method: 'POST',
    requireAuth: true,
    publicRateLimit: {
      scope: 'generate-recruitment-draft',
      windowMs: 60 * 1000,
      maxHits: 20,
    },
    schema: generateRecruitmentDraftPayloadSchema,
  });

  if (!hook.valid) {
    if (hook.response.status === 429) {
      return errorResponse(
        hook.corsHeaders,
        429,
        'Too many draft requests. Please wait a moment before trying again.',
        undefined,
        { error_code: 'RATE_LIMITED' },
      );
    }
    return hook.response;
  }

  const { client: supabase, data: payload, corsHeaders, requestId, userId } = hook;
  if (!userId) {
    return errorResponse(corsHeaders, 401, 'Unauthorized');
  }

  // 1. Check RBAC permissions (canManageRecruitment or canReviewRecruitment)
  const { data: adminRecord } = await supabase
    .from('admins')
    .select('role')
    .eq('auth_user_id', userId)
    .maybeSingle();

  let hasRecruitmentPermission = false;
  if (adminRecord?.role) {
    const { data: permRows } = await supabase
      .from('admin_role_permissions')
      .select('permission')
      .eq('role', adminRecord.role);
    hasRecruitmentPermission = (permRows ?? []).some(
      (row) =>
        row.permission === 'canManageRecruitment' || row.permission === 'canReviewRecruitment',
    );
  }

  // 2. Fetch anonymized application record (strictly excluding PII columns)
  const { data: application, error: appError } = await supabase
    .from('recruitment_applications')
    .select(
      'id, current_step, status, confirmed_role, desired_role, application_type, dgroup_approval_id, survey_score, survey_total, created_at, updated_at',
    )
    .eq('id', payload.applicationId)
    .maybeSingle();

  if (appError || !application) {
    return errorResponse(corsHeaders, 404, 'Recruitment application not found');
  }

  // 3. Fetch pipeline transactions for authorization & anonymized step context
  const { data: transactions } = await supabase
    .from('recruitment_pipeline_transactions')
    .select(
      'step_number, step_key, status, attempt_number, assigned_reviewer_id, scheduled_at, completed_at, created_at',
    )
    .eq('application_id', payload.applicationId)
    .order('created_at', { ascending: false });

  const txList = transactions ?? [];

  // 4. If caller lacks recruitment RBAC permission, allow only assigned reviewers in coaching_feedback mode
  if (!hasRecruitmentPermission) {
    if (payload.mode !== 'coaching_feedback') {
      return errorResponse(
        corsHeaders,
        403,
        'You do not have permission to generate recruitment outreach drafts.',
      );
    }

    const reviewerIds = new Set<string>([userId]);
    const { data: authUser } = await supabase.auth.admin.getUserById(userId);
    const normalizedEmail = authUser?.user?.email?.toLowerCase();

    if (normalizedEmail) {
      const { data: memberRows } = await supabase
        .from('users')
        .select('id')
        .or(`auth_user_id.eq.${userId},email.ilike.${normalizedEmail}`);
      for (const row of memberRows ?? []) {
        if (row?.id) reviewerIds.add(row.id);
      }
    } else {
      const { data: memberRows } = await supabase
        .from('users')
        .select('id')
        .eq('auth_user_id', userId);
      for (const row of memberRows ?? []) {
        if (row?.id) reviewerIds.add(row.id);
      }
    }

    const isAssignedReviewer = txList.some(
      (tx) =>
        Boolean(tx.assigned_reviewer_id) &&
        reviewerIds.has(tx.assigned_reviewer_id as string) &&
        ACTIVE_REVIEWER_TRANSACTION_STATUSES.has(tx.status),
    );

    if (!isAssignedReviewer) {
      return errorResponse(
        corsHeaders,
        403,
        'Only recruitment reviewers or assigned evaluators can generate coaching feedback drafts.',
      );
    }
  }

  // 5. Verify Gemini API configuration before extra DB queries
  const apiKey = getGoogleAiApiKey();
  const model = getGoogleAiModel();
  if (!apiKey) {
    console.error('[generate-recruitment-draft] GOOGLE_API_KEY is not configured', { requestId });
    return errorResponse(corsHeaders, 500, 'AI drafting service is not configured');
  }

  // 6. Fetch anonymized evaluation, interview, and endorsement context in parallel
  const [evalResult, interviewResult, approvalResult] = await Promise.all([
    supabase
      .from('recruitment_evaluation_sheets')
      .select(
        'computed_rating, computed_recommendation, recommendation, rated_items_count, total_score, attempt_number, status',
      )
      .eq('application_id', payload.applicationId)
      .order('attempt_number', { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from('recruitment_interview_sheets')
      .select('recommendation, status, attempt_number')
      .eq('application_id', payload.applicationId)
      .order('attempt_number', { ascending: false })
      .limit(1)
      .maybeSingle(),
    application.dgroup_approval_id
      ? supabase
          .from('approval_requests')
          .select('status, created_at, decided_at')
          .eq('id', application.dgroup_approval_id)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);

  const nowMs = Date.now();
  const targetStepNumber = payload.stepNumber ?? application.current_step;
  const focusTx = txList.find((tx) => tx.step_number === targetStepNumber) ?? txList[0] ?? null;
  const latestActivityAt =
    txList[0]?.created_at ?? application.updated_at ?? application.created_at;

  const approval = approvalResult.data;
  const endorsementPendingDays =
    approval && approval.status === 'pending'
      ? computeWholeDaysSince(approval.created_at, nowMs)
      : null;

  const evalSheet = evalResult.data;
  const interviewSheet = interviewResult.data;

  const context: AnonymizedRecruitmentContext = {
    role: application.confirmed_role || application.desired_role,
    applicationType: application.application_type,
    applicationStatus: application.status,
    currentStepNumber: application.current_step,
    currentStepTitle: getRecruitmentStepTitle(application.current_step),
    targetStepNumber,
    targetStepTitle: getRecruitmentStepTitle(targetStepNumber),
    daysStalled: computeWholeDaysSince(latestActivityAt, nowMs),
    latestStepStatus: focusTx?.status ?? null,
    scheduledAt: focusTx?.scheduled_at ?? null,
    attemptNumber: focusTx?.attempt_number ?? 1,
    endorsementStatus: approval?.status ?? null,
    endorsementPendingDays,
    surveyScoreSummary:
      application.survey_total > 0
        ? `${application.survey_score}/${application.survey_total}`
        : null,
    evaluationSummary: evalSheet
      ? {
          computedRating: evalSheet.computed_rating,
          computedRecommendation: evalSheet.computed_recommendation,
          recommendation: evalSheet.recommendation,
          ratedItemsCount: evalSheet.rated_items_count,
          totalScore: evalSheet.total_score,
          attemptNumber: evalSheet.attempt_number,
          status: evalSheet.status,
        }
      : null,
    interviewSummary: interviewSheet
      ? {
          recommendation: interviewSheet.recommendation,
          status: interviewSheet.status,
          attemptNumber: interviewSheet.attempt_number,
        }
      : null,
    rawNotes: payload.rawNotes,
    outcomeIntent: payload.outcomeIntent,
  };

  try {
    const google = createGoogleGenerativeAI({ apiKey });
    const systemPrompt = getSystemPrompt(payload.mode);
    const userPrompt = getUserPrompt({
      mode: payload.mode,
      tone: payload.tone,
      context,
    });

    console.log('[generate-recruitment-draft] Requesting Gemini draft', {
      requestId,
      model,
      mode: payload.mode,
      tone: payload.tone,
      targetStepNumber,
      daysStalled: context.daysStalled,
    });

    const result = await generateText({
      model: google(model),
      system: systemPrompt,
      prompt: userPrompt,
    });

    const durationMs = Math.round(performance.now() - startTime);
    console.log('[generate-recruitment-draft] Draft generated successfully', {
      requestId,
      durationMs,
      finishReason: result.finishReason,
      usage: result.usage,
    });

    const draft = parseDraftResponse(result.text, payload.mode);

    return jsonResponse(corsHeaders, {
      success: true,
      draft,
    });
  } catch (error) {
    console.error('[generate-recruitment-draft] Failed to generate recruitment draft', {
      requestId,
      error: error instanceof Error ? error.message : String(error),
    });
    return errorResponse(
      corsHeaders,
      500,
      'Failed to generate draft. Please try again or refine your input.',
    );
  }
}
