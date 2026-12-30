import { RATE_LIMIT_PRESETS } from '@/shared/constants.ts';
import type { Json } from '@/shared/database.types.ts';
import { useEdgeHook } from '@/shared/edge.ts';
import { errorResponse, successResponse } from '@/shared/http.ts';
import { logAdminAction } from '@/shared/security.ts';

import {
  type OverrideRecruitmentDetailsPayload,
  STEP_KEY_BY_NUMBER,
  type StepOverridePayload,
  overrideRecruitmentDetailsSchema,
} from './schemas.ts';

type ExistingApplicationRow = {
  id: string;
  full_name: string;
  email: string;
  status: string;
  current_step: number;
  desired_role: string;
  confirmed_role: string | null;
};

type ExistingTransactionRow = {
  id: string;
  step_number: number;
  step_key: string;
  attempt_number: number;
  transaction_type: string;
  status: string;
  scheduled_at: string | null;
  completed_at: string | null;
  assigned_reviewer_id: string | null;
  assigned_reviewer_name: string | null;
  notes: string | null;
};

function deriveTransactionType(status: StepOverridePayload['status']): string {
  switch (status) {
    case 'completed':
      return 'completed';
    case 'skipped':
      return 'skipped';
    case 'declined':
      return 'declined';
    default:
      return 'scheduled';
  }
}

export async function handleOverrideRecruitmentDetails(req: Request): Promise<Response> {
  const guard = await useEdgeHook({
    req,
    functionName: 'override-recruitment-details',
    method: 'POST',
    requireAdmin: true,
    requiredPermission: 'canOverrideRecruitmentDetails',
    rateLimit: {
      scope: 'override-recruitment-details',
      windowMs: RATE_LIMIT_PRESETS.defaultAdmin.windowMs,
      maxHits: RATE_LIMIT_PRESETS.defaultAdmin.maxHits,
    },
    schema: overrideRecruitmentDetailsSchema,
  });

  if (!guard.valid) {
    return guard.response;
  }

  try {
    const payload: OverrideRecruitmentDetailsPayload = guard.data;
    const adminClient = guard.client;
    const corsHeaders = guard.corsHeaders;
    const nowIso = new Date().toISOString();

    const { data: existingApp, error: appFetchError } = await adminClient
      .from('recruitment_applications')
      .select('id, full_name, email, status, current_step, desired_role, confirmed_role')
      .eq('id', payload.application_id)
      .maybeSingle();

    if (appFetchError) {
      console.error('[override-recruitment-details] application fetch error', appFetchError);
      return errorResponse(corsHeaders, 500, 'Failed to load recruitment application');
    }

    if (!existingApp) {
      return errorResponse(corsHeaders, 404, 'Recruitment application not found');
    }

    const appRow = existingApp as ExistingApplicationRow;

    const { data: existingTxRows, error: txFetchError } = await adminClient
      .from('recruitment_pipeline_transactions')
      .select(
        'id, step_number, step_key, attempt_number, transaction_type, status, scheduled_at, completed_at, assigned_reviewer_id, assigned_reviewer_name, notes',
      )
      .eq('application_id', payload.application_id)
      .order('step_number', { ascending: true })
      .order('attempt_number', { ascending: false });

    if (txFetchError) {
      console.error('[override-recruitment-details] transactions fetch error', txFetchError);
      return errorResponse(corsHeaders, 500, 'Failed to load recruitment pipeline steps');
    }

    const latestTxByStep = new Map<number, ExistingTransactionRow>();
    for (const row of (existingTxRows ?? []) as ExistingTransactionRow[]) {
      if (!latestTxByStep.has(row.step_number)) {
        latestTxByStep.set(row.step_number, row);
      }
    }

    const beforeAudit: Record<string, unknown> = {};
    const afterAudit: Record<string, unknown> = {};
    let updatedApplication = false;

    if (payload.application_updates) {
      const appPatch: {
        status?: string;
        current_step?: number;
        desired_role?: string;
        confirmed_role?: string | null;
        updated_at?: string;
      } = {};
      const { status, current_step, desired_role, confirmed_role } = payload.application_updates;

      if (status !== undefined && status !== appRow.status) {
        beforeAudit.status = appRow.status;
        afterAudit.status = status;
        appPatch.status = status;
      }
      if (current_step !== undefined && current_step !== appRow.current_step) {
        beforeAudit.current_step = appRow.current_step;
        afterAudit.current_step = current_step;
        appPatch.current_step = current_step;
      }
      if (desired_role !== undefined && desired_role !== appRow.desired_role) {
        beforeAudit.desired_role = appRow.desired_role;
        afterAudit.desired_role = desired_role;
        appPatch.desired_role = desired_role;
      }
      if (confirmed_role !== undefined && confirmed_role !== appRow.confirmed_role) {
        beforeAudit.confirmed_role = appRow.confirmed_role;
        afterAudit.confirmed_role = confirmed_role;
        appPatch.confirmed_role = confirmed_role;
      }

      if (Object.keys(appPatch).length > 0) {
        appPatch.updated_at = nowIso;
        const { error: appUpdateError } = await adminClient
          .from('recruitment_applications')
          .update(appPatch)
          .eq('id', payload.application_id);

        if (appUpdateError) {
          console.error('[override-recruitment-details] application update error', appUpdateError);
          return errorResponse(corsHeaders, 500, 'Failed to update recruitment application');
        }
        updatedApplication = true;
      }
    }

    const overriddenSteps: number[] = [];
    const stepDiffs: Array<Record<string, unknown>> = [];

    for (const stepOverride of payload.step_overrides ?? []) {
      const stepNumber = stepOverride.step_number;
      const stepKey = STEP_KEY_BY_NUMBER[stepNumber as keyof typeof STEP_KEY_BY_NUMBER];
      const existingTx = latestTxByStep.get(stepNumber);
      const nextTransactionType = deriveTransactionType(stepOverride.status);

      const nextScheduledAt =
        stepOverride.scheduled_at !== undefined
          ? stepOverride.scheduled_at
          : (existingTx?.scheduled_at ?? null);
      const nextCompletedAt =
        stepOverride.completed_at !== undefined
          ? stepOverride.completed_at
          : (existingTx?.completed_at ?? null);
      const nextReviewerId =
        stepOverride.assigned_reviewer_id !== undefined
          ? stepOverride.assigned_reviewer_id
          : (existingTx?.assigned_reviewer_id ?? null);
      const nextReviewerName =
        stepOverride.assigned_reviewer_name !== undefined
          ? stepOverride.assigned_reviewer_name
          : (existingTx?.assigned_reviewer_name ?? null);
      const nextNotes =
        stepOverride.notes !== undefined ? stepOverride.notes : (existingTx?.notes ?? null);

      if (existingTx) {
        const { error: txUpdateError } = await adminClient
          .from('recruitment_pipeline_transactions')
          .update({
            status: stepOverride.status,
            transaction_type: nextTransactionType,
            scheduled_at: nextScheduledAt,
            completed_at: nextCompletedAt,
            assigned_reviewer_id: nextReviewerId,
            assigned_reviewer_name: nextReviewerName,
            notes: nextNotes,
          })
          .eq('id', existingTx.id);

        if (txUpdateError) {
          console.error('[override-recruitment-details] step update error', {
            stepNumber,
            txUpdateError,
          });
          return errorResponse(corsHeaders, 500, `Failed to update step ${stepNumber}`);
        }
      } else {
        const { error: txInsertError } = await adminClient
          .from('recruitment_pipeline_transactions')
          .insert({
            application_id: payload.application_id,
            step_number: stepNumber,
            step_key: stepKey,
            attempt_number: 1,
            transaction_type: nextTransactionType,
            status: stepOverride.status,
            scheduled_at: nextScheduledAt,
            completed_at: nextCompletedAt,
            assigned_reviewer_id: nextReviewerId,
            assigned_reviewer_name: nextReviewerName,
            notes: nextNotes,
            created_by_user_id: guard.userId,
          });

        if (txInsertError) {
          console.error('[override-recruitment-details] step insert error', {
            stepNumber,
            txInsertError,
          });
          return errorResponse(corsHeaders, 500, `Failed to create step ${stepNumber} record`);
        }
      }

      overriddenSteps.push(stepNumber);
      stepDiffs.push({
        step_number: stepNumber,
        step_key: stepKey,
        created: !existingTx,
        before: existingTx
          ? {
              status: existingTx.status,
              scheduled_at: existingTx.scheduled_at,
              completed_at: existingTx.completed_at,
              assigned_reviewer_id: existingTx.assigned_reviewer_id,
              assigned_reviewer_name: existingTx.assigned_reviewer_name,
              notes: existingTx.notes,
            }
          : null,
        after: {
          status: stepOverride.status,
          scheduled_at: nextScheduledAt,
          completed_at: nextCompletedAt,
          assigned_reviewer_id: nextReviewerId,
          assigned_reviewer_name: nextReviewerName,
          notes: nextNotes,
        },
      });
    }

    await logAdminAction({
      adminClient,
      adminUserId: guard.userId,
      requestId: guard.requestId,
      action: 'override_recruitment_details',
      resourceType: 'recruitment',
      resourceId: payload.application_id,
      metadata: {
        applicant_name: appRow.full_name,
        applicant_email: appRow.email,
        reason: payload.override_reason,
        silent: true,
        before: beforeAudit,
        after: afterAudit,
        overridden_steps: overriddenSteps,
        step_diffs: stepDiffs,
      } as unknown as NonNullable<Json>,
    });

    return successResponse(corsHeaders, {
      success: true,
      application_id: payload.application_id,
      updated_application: updatedApplication,
      overridden_steps: overriddenSteps,
    });
  } catch (error) {
    console.error('[override-recruitment-details] unhandled error', error);
    return errorResponse(guard.corsHeaders, 500, 'Unexpected server error');
  }
}
