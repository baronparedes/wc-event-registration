import { RATE_LIMIT_PRESETS } from '../_shared/constants.ts';
import type { Json } from '../_shared/database.types.ts';
import { useEdgeHook } from '../_shared/edge.ts';
import { logAdminAction } from '../_shared/security.ts';
import { z } from '../_shared/validation.ts';

const checklistAnswerSchema = z.object({
  answer: z.enum(['yes', 'no']).nullable().optional().default(null),
  remarks: z.string().max(2000).optional().default(''),
});

const questionResponseSchema = z.object({
  notes: z.string().max(4000).optional().default(''),
  selected_methods: z.array(z.string().trim().min(1).max(120)).max(20).optional(),
});

export const saveRecruitmentInterviewSchema = z
  .object({
    application_id: z.string().uuid(),
    attempt_number: z.number().int().min(1).max(20).default(1),
    mode: z.enum(['draft', 'submit']),
    interviewer_name: z.string().trim().max(200).optional().default(''),
    interview_date: z.string().trim().nullable().optional(),
    checklist_responses: z.record(z.string().min(1).max(100), checklistAnswerSchema).default({}),
    question_responses: z.record(z.string().min(1).max(100), questionResponseSchema).default({}),
    show_role_specific_sections: z.boolean().optional().default(false),
    recommendation: z
      .enum(['recommended', 'needs_follow_up', 'not_recommended'])
      .nullable()
      .optional(),
    overall_remarks: z.string().max(5000).nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.mode === 'submit') {
      if (!data.interviewer_name.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['interviewer_name'],
          message: 'Interviewer name is required to submit the interview form.',
        });
      }
      if (!data.interview_date || !data.interview_date.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['interview_date'],
          message: 'Interview date is required to submit the interview form.',
        });
      }
      if (!data.recommendation) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['recommendation'],
          message: 'Recommendation is required to submit the interview form.',
        });
      }
      if (data.recommendation === 'not_recommended' && !data.overall_remarks?.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['overall_remarks'],
          message: 'Please elaborate details in Remarks when the applicant is not recommended.',
        });
      }
    }
  });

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

export async function handleSaveRecruitmentInterview(req: Request): Promise<Response> {
  const guard = await useEdgeHook({
    req,
    functionName: 'save-recruitment-interview',
    method: 'POST',
    requireAuth: true,
    schema: saveRecruitmentInterviewSchema,
    publicRateLimit: {
      scope: 'save-recruitment-interview',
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
    .select('id, full_name, current_step, status')
    .eq('id', payload.application_id)
    .maybeSingle();

  if (appError || !application) {
    return response(404, { success: false, error: 'Application not found' }, guard.corsHeaders);
  }

  // If not a Recruitment Manager, verify caller is an assigned Step 2 interviewer
  let isAssignedInterviewer = false;
  let isTargetAttemptCompleted = false;

  const { data: step2Txs } = await supabase
    .from('recruitment_pipeline_transactions')
    .select('attempt_number, status, assigned_reviewer_id, created_at')
    .eq('application_id', payload.application_id)
    .eq('step_number', 2)
    .order('attempt_number', { ascending: false })
    .order('created_at', { ascending: false });

  const latestByAttempt = new Map<
    number,
    { status: string; assigned_reviewer_id: string | null }
  >();
  for (const tx of step2Txs ?? []) {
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
        isAssignedInterviewer = true;
        break;
      }
    }

    if (!isAssignedInterviewer) {
      return response(
        403,
        {
          success: false,
          error: 'Only assigned interviewers or Recruitment Managers can save interview forms.',
        },
        guard.corsHeaders,
      );
    }

    if (isTargetAttemptCompleted || application.current_step > 2) {
      return response(
        409,
        {
          success: false,
          error:
            'Step 2 has already been completed. Contact a Recruitment Manager to update this interview form.',
        },
        guard.corsHeaders,
      );
    }
  }

  // Fetch existing sheet (to preserve submitted_at/template_snapshot if editing an existing sheet)
  const { data: existingSheet } = await supabase
    .from('recruitment_interview_sheets')
    .select('*')
    .eq('application_id', payload.application_id)
    .eq('attempt_number', payload.attempt_number)
    .maybeSingle();

  let templateSnapshot: Json | null = existingSheet?.template_snapshot ?? null;
  if (payload.mode === 'submit') {
    const { data: settingsRow } = await supabase
      .from('app_settings')
      .select('value')
      .eq('key', 'recruitment')
      .maybeSingle();

    const settingsValue =
      settingsRow?.value &&
      typeof settingsRow.value === 'object' &&
      !Array.isArray(settingsRow.value)
        ? (settingsRow.value as Record<string, unknown>)
        : null;

    const liveTemplate =
      settingsValue?.interview_template &&
      typeof settingsValue.interview_template === 'object' &&
      !Array.isArray(settingsValue.interview_template)
        ? (settingsValue.interview_template as Record<string, unknown>)
        : null;

    const activeChecklistItems = Array.isArray(liveTemplate?.checklist_items)
      ? (liveTemplate.checklist_items as Array<{ item_key?: string; is_active?: boolean }>).filter(
          (item) => item.is_active !== false && typeof item.item_key === 'string',
        )
      : [];

    const unansweredCount = activeChecklistItems.filter((item) => {
      const answer = payload.checklist_responses[item.item_key!]?.answer;
      return answer !== 'yes' && answer !== 'no';
    }).length;

    if (unansweredCount > 0) {
      return response(
        400,
        {
          success: false,
          error: `Please answer all ${activeChecklistItems.length} required checklist items (${unansweredCount} unanswered).`,
        },
        guard.corsHeaders,
      );
    }

    if (!templateSnapshot && liveTemplate) {
      templateSnapshot = asJson(liveTemplate);
    }
  }

  const nowIso = new Date().toISOString();
  const nextStatus = payload.mode === 'submit' ? 'submitted' : 'draft';

  const upsertPayload = {
    application_id: payload.application_id,
    attempt_number: payload.attempt_number,
    status: nextStatus,
    interviewer_user_id: existingSheet?.interviewer_user_id ?? userId,
    interviewer_name: payload.interviewer_name.trim(),
    interview_date: payload.interview_date?.trim() ? payload.interview_date.trim() : null,
    checklist_responses: asJson(payload.checklist_responses),
    question_responses: asJson(payload.question_responses),
    show_role_specific_sections: payload.show_role_specific_sections,
    recommendation: payload.recommendation ?? null,
    overall_remarks: payload.overall_remarks?.trim() ? payload.overall_remarks.trim() : null,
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
    .from('recruitment_interview_sheets')
    .upsert(upsertPayload, { onConflict: 'application_id,attempt_number' })
    .select('*')
    .single();

  if (saveError || !savedSheet) {
    console.error('Failed to save recruitment interview sheet:', saveError);
    return response(
      500,
      { success: false, error: 'Failed to save interview form' },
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
          ? 'recruitment.interview_submitted'
          : 'recruitment.interview_draft_saved',
      resourceType: 'recruitment_application',
      resourceId: application.id,
      metadata: {
        interview_sheet_id: savedSheet.id,
        application_id: payload.application_id,
        attempt_number: payload.attempt_number,
        recommendation: savedSheet.recommendation,
        status: savedSheet.status,
      },
    });
  }

  return response(
    200,
    {
      success: true,
      interview_sheet: savedSheet,
    },
    guard.corsHeaders,
  );
}
