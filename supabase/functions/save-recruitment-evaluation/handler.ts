import { RATE_LIMIT_PRESETS } from '../_shared/constants.ts';
import type { Json } from '../_shared/database.types.ts';
import { useEdgeHook } from '../_shared/edge.ts';
import { logAdminAction } from '../_shared/security.ts';
import { z } from '../_shared/validation.ts';

const evaluationRecommendationSchema = z.enum([
  'passed',
  're_evaluate',
  're_train',
  'trial_assignment',
  'fail',
]);

const criterionRatingValueSchema = z
  .union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal('NA')])
  .nullable();

const metadataValueSchema = z
  .union([z.string().max(1000), z.number(), z.boolean(), z.array(z.string().max(200)).max(20)])
  .nullable();

export const saveRecruitmentEvaluationSchema = z
  .object({
    application_id: z.string().uuid(),
    attempt_number: z.number().int().min(1).max(20).default(1),
    role: z.string().trim().min(1).max(80).optional(),
    mode: z.enum(['draft', 'submit']),
    evaluator_name: z.string().trim().max(200).optional().default(''),
    evaluation_date: z.string().trim().nullable().optional(),
    metadata_responses: z.record(z.string().min(1).max(100), metadataValueSchema).default({}),
    criterion_ratings: z.record(z.string().min(1).max(100), criterionRatingValueSchema).default({}),
    recommendation: evaluationRecommendationSchema.nullable().optional(),
    comments: z.string().max(5000).nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.mode === 'submit') {
      if (!data.evaluator_name.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['evaluator_name'],
          message: 'Evaluator name is required to submit the evaluation form.',
        });
      }
      if (!data.evaluation_date || !data.evaluation_date.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['evaluation_date'],
          message: 'Evaluation date is required to submit the evaluation form.',
        });
      }
      if (!data.recommendation) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['recommendation'],
          message: 'Recommendation is required to submit the evaluation form.',
        });
      }
    }
  });

type RecommendationCode = z.infer<typeof evaluationRecommendationSchema>;

interface TemplateSectionItem {
  item_key?: string;
  is_active?: boolean;
}

interface TemplateSection {
  section_key?: string;
  allow_na?: boolean;
  is_active?: boolean;
  visible_when_metadata?: {
    field_key?: string;
    includes_any?: string[];
  } | null;
  items?: TemplateSectionItem[];
}

function isSectionVisibleForMetadata(
  section: TemplateSection,
  metadataResponses: Record<string, unknown>,
): boolean {
  const rule = section.visible_when_metadata;
  if (
    !rule ||
    !rule.field_key ||
    !Array.isArray(rule.includes_any) ||
    rule.includes_any.length === 0
  ) {
    return true;
  }
  const value = metadataResponses[rule.field_key];
  if (Array.isArray(value)) {
    return value.some((entry) => typeof entry === 'string' && rule.includes_any!.includes(entry));
  }
  if (typeof value === 'string') {
    return rule.includes_any.includes(value);
  }
  return false;
}

interface TemplateBand {
  code?: string;
  min_score?: number;
  max_score?: number;
}

interface LiveEvaluationTemplate {
  sections?: TemplateSection[];
  recommendation_bands?: TemplateBand[];
}

const DEFAULT_BANDS: Array<{ code: RecommendationCode; min_score: number; max_score: number }> = [
  { code: 'passed', min_score: 3.0, max_score: 4.0 },
  { code: 're_evaluate', min_score: 2.5, max_score: 2.99 },
  { code: 're_train', min_score: 2.0, max_score: 2.49 },
  { code: 'trial_assignment', min_score: 1.0, max_score: 1.99 },
];

function resolveRecommendationFromScore(
  score: number | null,
  bands?: TemplateBand[],
): RecommendationCode | null {
  if (score === null) return null;
  const candidateBands =
    Array.isArray(bands) && bands.length > 0
      ? bands
          .filter(
            (b): b is { code: RecommendationCode; min_score: number; max_score: number } =>
              (b.code === 'passed' ||
                b.code === 're_evaluate' ||
                b.code === 're_train' ||
                b.code === 'trial_assignment' ||
                b.code === 'fail') &&
              typeof b.min_score === 'number' &&
              typeof b.max_score === 'number',
          )
          .sort((a, b) => b.min_score - a.min_score)
      : DEFAULT_BANDS;

  for (const band of candidateBands) {
    if (score >= band.min_score && score <= band.max_score) {
      return band.code;
    }
  }
  // Fallback if score falls cleanly between rounded boundaries
  for (const band of candidateBands) {
    if (score >= band.min_score) {
      return band.code;
    }
  }
  return candidateBands[candidateBands.length - 1]?.code ?? null;
}

function response(
  status: number,
  body: Record<string, unknown>,
  corsHeaders: Record<string, string>,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function asJson(value: unknown): Json {
  return JSON.parse(JSON.stringify(value)) as Json;
}

export async function handleSaveRecruitmentEvaluation(req: Request): Promise<Response> {
  const guard = await useEdgeHook({
    req,
    functionName: 'save-recruitment-evaluation',
    method: 'POST',
    requireAuth: true,
    schema: saveRecruitmentEvaluationSchema,
    publicRateLimit: {
      scope: 'save-recruitment-evaluation',
      windowMs: RATE_LIMIT_PRESETS.submitRegistration.windowMs,
      maxHits: RATE_LIMIT_PRESETS.submitRegistration.maxHits,
    },
  });

  if (!guard.valid) return guard.response;

  const supabase = guard.client;
  const userId = guard.userId;
  if (!userId) {
    return response(401, { success: false, error: 'Unauthorized' }, guard.corsHeaders);
  }

  const { data: authUser, error: authUserError } = await supabase.auth.admin.getUserById(userId);
  if (authUserError || !authUser.user?.email) {
    return response(
      401,
      { success: false, error: 'Unable to verify user identity' },
      guard.corsHeaders,
    );
  }
  const normalizedEmail = authUser.user.email.toLowerCase();

  // Check if caller has canManageRecruitment permission
  const { data: adminRecord } = await supabase
    .from('admins')
    .select('role')
    .eq('auth_user_id', userId)
    .maybeSingle();

  let isRecruitmentManager = false;
  if (adminRecord?.role) {
    const { data: permRows } = await supabase
      .from('admin_role_permissions')
      .select('permission')
      .eq('role', adminRecord.role);
    isRecruitmentManager = (permRows ?? []).some(
      (row) => row.permission === 'canManageRecruitment',
    );
  }

  const payload = guard.data;

  // Verify application exists
  const { data: application, error: appError } = await supabase
    .from('recruitment_applications')
    .select('id, full_name, current_step, status, confirmed_role, desired_role')
    .eq('id', payload.application_id)
    .maybeSingle();

  if (appError || !application) {
    return response(404, { success: false, error: 'Application not found' }, guard.corsHeaders);
  }

  // If not a Recruitment Manager, verify caller is an assigned Step 5 evaluator
  let isAssignedEvaluator = false;
  let isTargetAttemptCompleted = false;

  const { data: step5Txs } = await supabase
    .from('recruitment_pipeline_transactions')
    .select('attempt_number, status, assigned_reviewer_id, created_at')
    .eq('application_id', payload.application_id)
    .eq('step_number', 5)
    .order('attempt_number', { ascending: false })
    .order('created_at', { ascending: false });

  const latestByAttempt = new Map<
    number,
    { status: string; assigned_reviewer_id: string | null }
  >();
  for (const tx of step5Txs ?? []) {
    if (!latestByAttempt.has(tx.attempt_number)) {
      latestByAttempt.set(tx.attempt_number, {
        status: tx.status,
        assigned_reviewer_id: tx.assigned_reviewer_id,
      });
    }
  }

  const targetAttemptTx = latestByAttempt.get(payload.attempt_number);
  if (targetAttemptTx?.status === 'completed') {
    isTargetAttemptCompleted = true;
  }

  if (!isRecruitmentManager) {
    const reviewerIds = new Set<string>([userId]);
    const { data: memberRows } = await supabase
      .from('users')
      .select('id')
      .or(`auth_user_id.eq.${userId},email.ilike.${normalizedEmail}`);
    for (const memberRow of memberRows ?? []) {
      if (memberRow?.id) reviewerIds.add(memberRow.id);
    }

    for (const [, tx] of latestByAttempt) {
      if (
        tx.assigned_reviewer_id &&
        reviewerIds.has(tx.assigned_reviewer_id) &&
        (tx.status === 'scheduled' ||
          tx.status === 'in_progress' ||
          tx.status === 'pending' ||
          tx.status === 'completed')
      ) {
        isAssignedEvaluator = true;
        break;
      }
    }

    if (!isAssignedEvaluator) {
      return response(
        403,
        {
          success: false,
          error: 'Only assigned evaluators or Recruitment Managers can save evaluation forms.',
        },
        guard.corsHeaders,
      );
    }

    if (isTargetAttemptCompleted || application.current_step > 5) {
      return response(
        409,
        {
          success: false,
          error:
            'Step 5 has already been completed. Contact a Recruitment Manager to update this evaluation form.',
        },
        guard.corsHeaders,
      );
    }
  }

  // Fetch existing sheet (to preserve role, submitted_at, template_snapshot)
  const { data: existingSheet } = await supabase
    .from('recruitment_evaluation_sheets')
    .select('*')
    .eq('application_id', payload.application_id)
    .eq('attempt_number', payload.attempt_number)
    .maybeSingle();

  const evaluatedRole =
    payload.role?.trim() ||
    existingSheet?.role ||
    application.confirmed_role ||
    application.desired_role;

  // Fetch live evaluation template for role
  const { data: settingsRow } = await supabase
    .from('app_settings')
    .select('value')
    .eq('key', 'recruitment')
    .maybeSingle();

  const settingsValue =
    settingsRow?.value && typeof settingsRow.value === 'object' && !Array.isArray(settingsRow.value)
      ? (settingsRow.value as Record<string, unknown>)
      : null;

  const evaluationTemplatesMap =
    settingsValue?.evaluation_templates &&
    typeof settingsValue.evaluation_templates === 'object' &&
    !Array.isArray(settingsValue.evaluation_templates)
      ? (settingsValue.evaluation_templates as Record<string, unknown>)
      : null;

  const liveTemplateRaw = evaluationTemplatesMap?.[evaluatedRole];
  const liveTemplate: LiveEvaluationTemplate | null =
    liveTemplateRaw && typeof liveTemplateRaw === 'object' && !Array.isArray(liveTemplateRaw)
      ? (liveTemplateRaw as LiveEvaluationTemplate)
      : null;

  const activeTemplate: LiveEvaluationTemplate | null =
    existingSheet?.template_snapshot &&
    typeof existingSheet.template_snapshot === 'object' &&
    !Array.isArray(existingSheet.template_snapshot)
      ? (existingSheet.template_snapshot as LiveEvaluationTemplate)
      : liveTemplate;

  // Compute score server-side from criterion_ratings (excluding NA items and hidden conditional sections)
  const activeSections = Array.isArray(activeTemplate?.sections)
    ? activeTemplate.sections.filter(
        (s) => s.is_active !== false && isSectionVisibleForMetadata(s, payload.metadata_responses),
      )
    : [];

  const activeItems: Array<{ item_key: string; allow_na: boolean }> = [];
  for (const section of activeSections) {
    const allowNa = Boolean(section.allow_na);
    for (const item of section.items ?? []) {
      if (item.is_active !== false && typeof item.item_key === 'string' && item.item_key) {
        activeItems.push({ item_key: item.item_key, allow_na: allowNa });
      }
    }
  }

  let totalScore = 0;
  let ratedItemsCount = 0;
  let unansweredCount = 0;
  let invalidNaCount = 0;

  if (activeItems.length > 0) {
    for (const item of activeItems) {
      const value = payload.criterion_ratings[item.item_key];
      if (value === 1 || value === 2 || value === 3 || value === 4) {
        totalScore += value;
        ratedItemsCount += 1;
      } else if (value === 'NA') {
        if (!item.allow_na) {
          invalidNaCount += 1;
        }
      } else {
        unansweredCount += 1;
      }
    }
  } else {
    // Fallback if template is not configured in app_settings yet: compute over numeric entries
    for (const value of Object.values(payload.criterion_ratings)) {
      if (value === 1 || value === 2 || value === 3 || value === 4) {
        totalScore += value;
        ratedItemsCount += 1;
      }
    }
  }

  let templateSnapshot: Json | null = existingSheet?.template_snapshot ?? null;
  if (payload.mode === 'submit') {
    if (invalidNaCount > 0) {
      return response(
        400,
        {
          success: false,
          error: `NA is not allowed for ${invalidNaCount} item(s) outside NA-enabled sections.`,
        },
        guard.corsHeaders,
      );
    }

    if (activeItems.length > 0 && unansweredCount > 0) {
      return response(
        400,
        {
          success: false,
          error: `Please rate all ${activeItems.length} evaluation criteria (${unansweredCount} remaining).`,
        },
        guard.corsHeaders,
      );
    }

    if (!templateSnapshot && liveTemplate) {
      templateSnapshot = asJson(liveTemplate);
    }
  }

  const computedRating =
    ratedItemsCount > 0 ? Math.round((totalScore / ratedItemsCount) * 100) / 100 : null;
  const computedRecommendation = resolveRecommendationFromScore(
    computedRating,
    activeTemplate?.recommendation_bands,
  );

  const nowIso = new Date().toISOString();
  const nextStatus = payload.mode === 'submit' ? 'submitted' : 'draft';

  const upsertPayload = {
    application_id: payload.application_id,
    attempt_number: payload.attempt_number,
    role: evaluatedRole,
    status: nextStatus,
    evaluator_user_id: existingSheet?.evaluator_user_id ?? userId,
    evaluator_name: payload.evaluator_name.trim(),
    evaluation_date: payload.evaluation_date?.trim() ? payload.evaluation_date.trim() : null,
    metadata_responses: asJson(payload.metadata_responses),
    criterion_ratings: asJson(payload.criterion_ratings),
    total_score: ratedItemsCount > 0 ? totalScore : null,
    rated_items_count: ratedItemsCount,
    computed_rating: computedRating,
    computed_recommendation: computedRecommendation,
    recommendation: payload.recommendation ?? null,
    comments: payload.comments?.trim() ? payload.comments.trim() : null,
    template_snapshot: templateSnapshot,
    submitted_at:
      nextStatus === 'submitted'
        ? (existingSheet?.submitted_at ?? nowIso)
        : (existingSheet?.submitted_at ?? null),
    submitted_by:
      nextStatus === 'submitted'
        ? (existingSheet?.submitted_by ?? userId)
        : (existingSheet?.submitted_by ?? null),
    updated_by: userId,
  };

  const { data: savedSheet, error: saveError } = await supabase
    .from('recruitment_evaluation_sheets')
    .upsert(upsertPayload, { onConflict: 'application_id,attempt_number' })
    .select('*')
    .single();

  if (saveError || !savedSheet) {
    console.error('Failed to save recruitment evaluation sheet:', saveError);
    return response(
      500,
      { success: false, error: 'Failed to save evaluation form' },
      guard.corsHeaders,
    );
  }

  if (isRecruitmentManager) {
    await logAdminAction({
      adminClient: supabase,
      adminUserId: userId,
      requestId: guard.requestId,
      action:
        nextStatus === 'submitted'
          ? 'recruitment.evaluation_submitted'
          : 'recruitment.evaluation_draft_saved',
      resourceType: 'recruitment_application',
      resourceId: application.id,
      metadata: {
        evaluation_sheet_id: savedSheet.id,
        application_id: payload.application_id,
        attempt_number: payload.attempt_number,
        role: savedSheet.role,
        computed_rating: savedSheet.computed_rating,
        recommendation: savedSheet.recommendation,
        status: savedSheet.status,
      },
    });
  }

  return response(
    200,
    {
      success: true,
      evaluation_sheet: savedSheet,
    },
    guard.corsHeaders,
  );
}
