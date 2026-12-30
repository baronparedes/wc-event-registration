import { RATE_LIMIT_PRESETS } from '@/shared/constants.ts';
import type { Database } from '@/shared/database.types.ts';
import { useEdgeHook } from '@/shared/edge.ts';
import { enqueueEmailNotification, triggerEmailProcessor } from '@/shared/emailQueue.ts';
import { toAbsoluteUrl } from '@/shared/emailTemplate.ts';
import {
  EMAIL_TEMPLATE_SLUGS,
  buildRecruitmentStageUpdateEmail,
} from '@/shared/emailTemplates/index.ts';
import { errorResponse, successResponse } from '@/shared/http.ts';
import { doesAdminRoleHavePermission, logAdminAction } from '@/shared/security/authGuards.ts';

import {
  type BatchCompleteRecruitmentStepPayload,
  batchCompleteRecruitmentStepSchema,
} from './schemas.ts';

type ApplicationRow = Pick<
  Database['public']['Tables']['recruitment_applications']['Row'],
  | 'id'
  | 'auth_user_id'
  | 'email'
  | 'full_name'
  | 'current_step'
  | 'status'
  | 'desired_role'
  | 'confirmed_role'
  | 'dgroup_approval_id'
  | 'application_type'
  | 'source_member_role'
>;

type TransactionRow = Pick<
  Database['public']['Tables']['recruitment_pipeline_transactions']['Row'],
  | 'id'
  | 'application_id'
  | 'step_number'
  | 'attempt_number'
  | 'status'
  | 'scheduled_at'
  | 'assigned_reviewer_id'
  | 'assigned_reviewer_name'
  | 'notes'
>;

type FailedApplicantItem = {
  application_id: string;
  full_name: string | null;
  error: string;
};

function hasUsherOrBackroomRole(sourceMemberRole: string | null | undefined): boolean {
  if (!sourceMemberRole) return false;
  return sourceMemberRole
    .split(/[/,]+/)
    .map((part) => part.trim().toLowerCase())
    .some((part) => part === 'usher' || part === 'backroom support');
}

function isStepSkippedForRole(
  stepNumber: number,
  role: string | null | undefined,
  applicationType?: string | null,
  sourceMemberRole?: string | null,
): boolean {
  if (applicationType === 'reactivation_orientation') {
    return stepNumber !== 3 && stepNumber !== 9;
  }
  if (applicationType === 'role_upgrade') {
    if (stepNumber === 7 || stepNumber === 8) return true;
    if (stepNumber === 6) return hasUsherOrBackroomRole(sourceMemberRole);
    return false;
  }
  if (role === 'IMT Support') {
    return stepNumber === 4 || stepNumber === 5 || stepNumber === 6;
  }
  if (role === 'VMT Support') {
    return stepNumber === 5 || stepNumber === 6;
  }
  if (stepNumber === 6) {
    return role !== 'Prayer Coach';
  }
  return false;
}

function computeNextStep(
  stepNumber: number,
  effectiveRole: string | null,
  currentStep: number,
  orientationAlreadyCompleted: boolean,
  applicationType?: string | null,
  sourceMemberRole?: string | null,
): number {
  if (applicationType === 'role_upgrade') {
    if (stepNumber === 2) {
      return orientationAlreadyCompleted ? 4 : 3;
    }
    if (stepNumber === 3) {
      return currentStep === 2 ? 2 : 4;
    }
    if (stepNumber === 4) return 5;
    if (stepNumber === 5) {
      return hasUsherOrBackroomRole(sourceMemberRole) ? 9 : 6;
    }
    if (stepNumber === 6) return 9;
    return currentStep;
  }
  if (stepNumber === 2) {
    if (!orientationAlreadyCompleted) return 3;
    return effectiveRole === 'IMT Support' ? 7 : 4;
  }
  if (stepNumber === 3) {
    if (applicationType === 'reactivation_orientation') return 9;
    if (currentStep === 2) return 2;
    return effectiveRole === 'IMT Support' ? 7 : 4;
  }
  if (stepNumber === 4) {
    return effectiveRole === 'VMT Support' ? 7 : 5;
  }
  if (stepNumber === 5) return effectiveRole === 'Prayer Coach' ? 6 : 7;
  if (stepNumber === 6) return 7;
  return currentStep;
}

export { batchCompleteRecruitmentStepSchema };

export async function handleBatchCompleteRecruitmentStep(req: Request): Promise<Response> {
  const guard = await useEdgeHook({
    req,
    functionName: 'batch-complete-recruitment-step',
    method: 'POST',
    requireAdmin: true,
    requiredPermission: 'canManageRecruitment',
    rateLimit: {
      scope: 'batch-complete-recruitment-step',
      windowMs: RATE_LIMIT_PRESETS.defaultAdmin.windowMs,
      maxHits: RATE_LIMIT_PRESETS.defaultAdmin.maxHits,
    },
    schema: batchCompleteRecruitmentStepSchema,
  });

  if (!guard.valid) {
    return guard.response;
  }

  try {
    const payload: BatchCompleteRecruitmentStepPayload = guard.data;
    const supabase = guard.client;
    const corsHeaders = guard.corsHeaders;
    const actorUserId = guard.userId;

    if (!actorUserId) {
      return errorResponse(corsHeaders, 401, 'Unauthorized');
    }

    const { data: adminRecord } = await supabase
      .from('admins')
      .select('role')
      .eq('auth_user_id', actorUserId)
      .maybeSingle();

    const adminRole = adminRecord?.role ?? null;

    if (payload.override_endorsement_gate) {
      const canOverrideGate = await doesAdminRoleHavePermission(
        supabase,
        adminRole,
        'canManageRecruitment',
      );
      if (!canOverrideGate) {
        return errorResponse(
          corsHeaders,
          403,
          'Only recruitment managers can override the endorsement gate',
        );
      }
    }

    const uniqueApplicationIds = Array.from(new Set(payload.application_ids));
    const stepNumber = payload.step_number;
    const stepNumbersToFetch = stepNumber === 2 ? [2, 3, 6] : [stepNumber];

    const [applicationsResult, transactionsResult] = await Promise.all([
      supabase
        .from('recruitment_applications')
        .select(
          'id, auth_user_id, email, full_name, current_step, status, desired_role, confirmed_role, dgroup_approval_id, application_type, source_member_role',
        )
        .in('id', uniqueApplicationIds),
      supabase
        .from('recruitment_pipeline_transactions')
        .select(
          'id, application_id, step_number, attempt_number, status, scheduled_at, assigned_reviewer_id, assigned_reviewer_name, notes',
        )
        .in('application_id', uniqueApplicationIds)
        .in('step_number', stepNumbersToFetch)
        .order('attempt_number', { ascending: false })
        .order('created_at', { ascending: false }),
    ]);

    if (applicationsResult.error) {
      console.error(
        '[batch-complete-recruitment-step] failed to load applications',
        applicationsResult.error,
      );
      return errorResponse(corsHeaders, 500, 'Failed to load recruitment applications');
    }

    if (transactionsResult.error) {
      console.error(
        '[batch-complete-recruitment-step] failed to load transactions',
        transactionsResult.error,
      );
      return errorResponse(corsHeaders, 500, 'Failed to load recruitment sessions');
    }

    const applicationsMap = new Map<string, ApplicationRow>();
    for (const app of (applicationsResult.data ?? []) as ApplicationRow[]) {
      applicationsMap.set(app.id, app);
    }

    // Key: `${application_id}:${step_number}` -> latest attempt
    const latestTxMap = new Map<string, TransactionRow>();
    for (const tx of (transactionsResult.data ?? []) as TransactionRow[]) {
      const key = `${tx.application_id}:${tx.step_number}`;
      if (!latestTxMap.has(key)) {
        latestTxMap.set(key, tx);
      }
    }

    // Load DGroup approvals for Step 4
    const approvalStatusMap = new Map<string, string>();
    if (stepNumber === 4) {
      const approvalIds = Array.from(
        new Set(
          Array.from(applicationsMap.values())
            .map((a) => a.dgroup_approval_id)
            .filter((id): id is string => Boolean(id)),
        ),
      );
      if (approvalIds.length > 0) {
        const { data: approvals } = await supabase
          .from('approval_requests')
          .select('id, status')
          .in('id', approvalIds);
        for (const appr of approvals ?? []) {
          approvalStatusMap.set(appr.id, appr.status);
        }
      }
    }

    // Resolve note author once if a shared note was provided
    const trimmedNote = payload.notes?.trim() || null;
    let noteAuthorName = 'Recruitment Reviewer';
    let noteAvatarObjectKey: string | null = null;
    if (trimmedNote) {
      const { data: memberUser } = await supabase
        .from('users')
        .select('full_name, avatar_object_key')
        .eq('auth_user_id', actorUserId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (memberUser?.full_name) {
        noteAuthorName = memberUser.full_name;
      }
      noteAvatarObjectKey = memberUser?.avatar_object_key ?? null;
    }

    const reviewerAssignments = payload.reviewer_assignments ?? {};
    const trackingUrl = toAbsoluteUrl('/recruitment');
    const nowIso = new Date().toISOString();

    const completedApplicationIds: string[] = [];
    const failed: FailedApplicantItem[] = [];
    let hasQueuedEmails = false;

    for (const applicationId of uniqueApplicationIds) {
      const application = applicationsMap.get(applicationId);
      if (!application) {
        failed.push({
          application_id: applicationId,
          full_name: null,
          error: 'Application not found',
        });
        continue;
      }

      if (application.status !== 'active') {
        failed.push({
          application_id: applicationId,
          full_name: application.full_name,
          error: 'Applicant is not active',
        });
        continue;
      }

      const allowedCurrentSteps = stepNumber === 3 ? [2, 3] : [stepNumber];
      if (!allowedCurrentSteps.includes(application.current_step)) {
        failed.push({
          application_id: applicationId,
          full_name: application.full_name,
          error: `Applicant is not eligible to complete Step ${stepNumber}`,
        });
        continue;
      }

      const latestTx = latestTxMap.get(`${applicationId}:${stepNumber}`);
      if (!latestTx || latestTx.status !== 'scheduled') {
        failed.push({
          application_id: applicationId,
          full_name: application.full_name,
          error: `Step ${stepNumber} must be scheduled before it can be completed`,
        });
        continue;
      }

      if (
        stepNumber === 4 &&
        !payload.override_endorsement_gate &&
        application.application_type !== 'reactivation_orientation'
      ) {
        const approvalStatus = application.dgroup_approval_id
          ? approvalStatusMap.get(application.dgroup_approval_id)
          : null;
        if (approvalStatus !== 'approved') {
          failed.push({
            application_id: applicationId,
            full_name: application.full_name,
            error: 'DGroup leader endorsement is required before completing Observation',
          });
          continue;
        }
      }

      const hasSessionReviewer = Boolean(
        latestTx.assigned_reviewer_id || latestTx.assigned_reviewer_name?.trim(),
      );
      const individualAssignment = reviewerAssignments[applicationId];
      const effectiveReviewerId = hasSessionReviewer
        ? latestTx.assigned_reviewer_id
        : (individualAssignment?.reviewer_id ?? null);
      const effectiveReviewerName = hasSessionReviewer
        ? latestTx.assigned_reviewer_name
        : individualAssignment?.reviewer_name?.trim() || null;

      if (stepNumber >= 2 && stepNumber <= 5 && !effectiveReviewerId && !effectiveReviewerName) {
        failed.push({
          application_id: applicationId,
          full_name: application.full_name,
          error: `An assigned reviewer / coach is required to complete Step ${stepNumber}`,
        });
        continue;
      }

      const effectiveRole = application.confirmed_role ?? application.desired_role ?? null;
      if (stepNumber === 5 && !effectiveRole) {
        failed.push({
          application_id: applicationId,
          full_name: application.full_name,
          error: 'A confirmed role is required to complete Evaluation',
        });
        continue;
      }

      const orientationAlreadyCompleted =
        stepNumber === 2 && latestTxMap.get(`${applicationId}:3`)?.status === 'completed';

      const nextStep = computeNextStep(
        stepNumber,
        effectiveRole,
        application.current_step,
        orientationAlreadyCompleted,
        application.application_type,
        application.source_member_role,
      );

      const { error: txUpdateError } = await supabase
        .from('recruitment_pipeline_transactions')
        .update({
          transaction_type: 'completed',
          status: 'completed',
          from_step: application.current_step,
          to_step: nextStep,
          assigned_reviewer_id: effectiveReviewerId,
          assigned_reviewer_name: effectiveReviewerName,
          completed_at: nowIso,
          notes: trimmedNote ?? latestTx.notes ?? null,
        })
        .eq('id', latestTx.id);

      if (txUpdateError) {
        console.error(
          `[batch-complete-recruitment-step] failed to complete tx for ${applicationId}`,
          txUpdateError,
        );
        failed.push({
          application_id: applicationId,
          full_name: application.full_name,
          error: `Failed to complete Step ${stepNumber}`,
        });
        continue;
      }

      const appUpdate: Database['public']['Tables']['recruitment_applications']['Update'] = {
        current_step: Math.max(application.current_step, nextStep),
      };
      if (stepNumber === 2 && effectiveRole && !application.confirmed_role) {
        appUpdate.confirmed_role = effectiveRole;
      }

      const { error: appUpdateError } = await supabase
        .from('recruitment_applications')
        .update(appUpdate)
        .eq('id', applicationId);

      if (appUpdateError) {
        console.error(
          `[batch-complete-recruitment-step] failed to update application ${applicationId}`,
          appUpdateError,
        );
        failed.push({
          application_id: applicationId,
          full_name: application.full_name,
          error: 'Failed to update application progress',
        });
        continue;
      }

      // Sync role-conditional skipped steps (Steps 4, 5, 6) when Step 2 confirms role for the first time
      if (stepNumber === 2 && effectiveRole && effectiveRole !== application.confirmed_role) {
        const conditionalSteps: Array<{
          stepNumber: 4 | 5 | 6;
          stepKey: 'observation' | 'evaluation' | 'onboarding';
          fromStep: number;
          skipNote: string;
          requireNote: string;
          createWhenPending: boolean;
        }> = [
          {
            stepNumber: 4,
            stepKey: 'observation',
            fromStep: 3,
            skipNote: `Observation skipped (${effectiveRole} does not require observation)`,
            requireNote: `Observation required for confirmed ${effectiveRole} role`,
            createWhenPending: false,
          },
          {
            stepNumber: 5,
            stepKey: 'evaluation',
            fromStep: 4,
            skipNote: `Evaluation skipped (${effectiveRole} does not require evaluation)`,
            requireNote: `Evaluation required for confirmed ${effectiveRole} role`,
            createWhenPending: false,
          },
          {
            stepNumber: 6,
            stepKey: 'onboarding',
            fromStep: 5,
            skipNote: 'Onboarding skipped (role does not require Prayer Coach onboarding)',
            requireNote: 'Onboarding required for confirmed Prayer Coach role',
            createWhenPending: true,
          },
        ];

        for (const cfg of conditionalSteps) {
          const shouldSkip = isStepSkippedForRole(
            cfg.stepNumber,
            effectiveRole,
            application.application_type,
            application.source_member_role,
          );
          const targetStatus = shouldSkip ? 'skipped' : 'pending';
          const targetType = shouldSkip ? 'skipped' : 'scheduled';
          const latestStepTx = latestTxMap.get(`${applicationId}:${cfg.stepNumber}`);

          if (latestStepTx?.status === targetStatus) continue;
          if (!shouldSkip && !latestStepTx?.id && !cfg.createWhenPending) continue;

          if (latestStepTx?.id) {
            await supabase
              .from('recruitment_pipeline_transactions')
              .update({
                status: targetStatus,
                transaction_type: targetType,
                to_step: shouldSkip ? 7 : cfg.stepNumber,
                from_step: cfg.fromStep,
                notes: shouldSkip ? cfg.skipNote : cfg.requireNote,
              })
              .eq('id', latestStepTx.id);
          } else {
            await supabase.from('recruitment_pipeline_transactions').insert({
              application_id: applicationId,
              step_number: cfg.stepNumber,
              step_key: cfg.stepKey,
              attempt_number: 1,
              transaction_type: targetType,
              from_step: cfg.fromStep,
              to_step: shouldSkip ? 7 : cfg.stepNumber,
              status: targetStatus,
              rubric_data: {},
              created_by_user_id: actorUserId,
            });
          }
        }
      }

      if (trimmedNote) {
        await supabase.from('recruitment_step_notes').insert({
          application_id: applicationId,
          step_number: stepNumber,
          attempt_number: latestTx.attempt_number,
          transaction_id: latestTx.id,
          author_id: actorUserId,
          author_name: noteAuthorName,
          author_role: adminRole ? adminRole.toUpperCase() : null,
          avatar_object_key: noteAvatarObjectKey,
          content: trimmedNote,
        });
      }

      completedApplicationIds.push(applicationId);

      // Send in-app + queued email notification matching single-applicant completion
      const notificationTitle = `Recruitment Step ${stepNumber} updated`;
      const notificationMessage = `Your recruitment progress has advanced to Step ${nextStep}.`;

      if (application.auth_user_id) {
        const { data: notification, error: notificationError } = await supabase
          .from('app_notifications')
          .insert({
            title: notificationTitle,
            message: notificationMessage,
            target_type: 'user',
            created_by: actorUserId,
          })
          .select('id')
          .single();

        if (!notificationError && notification) {
          await supabase.from('app_notification_recipients').insert({
            notification_id: notification.id,
            user_id: application.auth_user_id,
          });
        }
      }

      const emailData = buildRecruitmentStageUpdateEmail({
        applicantName: application.full_name,
        title: notificationTitle,
        message: notificationMessage,
        trackingUrl,
      });

      const { error: emailError } = await enqueueEmailNotification(supabase, {
        recipient: application.email,
        category: 'approval',
        event_type: 'email_notification',
        template_slug: EMAIL_TEMPLATE_SLUGS.RECRUITMENT_STAGE_UPDATE,
        subject: emailData.subject,
        html: emailData.html,
        text: emailData.text,
        metadata: {
          application_id: application.id,
          target_type: 'recruitment-application',
          applicant_name: application.full_name,
          title: notificationTitle,
          message: notificationMessage,
          action_url: trackingUrl,
          action_text: 'Track My Application',
        },
      });

      if (emailError) {
        console.error(
          `[batch-complete-recruitment-step] failed to queue email for ${applicationId}`,
          emailError,
        );
      } else {
        hasQueuedEmails = true;
      }
    }

    if (hasQueuedEmails) {
      await triggerEmailProcessor(supabase);
    }

    if (completedApplicationIds.length === 0) {
      return new Response(
        JSON.stringify({
          success: false,
          error: failed[0]?.error || 'No eligible applicants could be marked complete',
          completed_count: 0,
          completed_application_ids: [],
          failed,
        }),
        {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
      );
    }

    await logAdminAction({
      adminClient: supabase,
      adminUserId: actorUserId,
      requestId: guard.requestId,
      action: 'batch_complete_recruitment_step',
      resourceType: 'recruitment',
      resourceId: `step_${stepNumber}`,
      metadata: {
        step_number: stepNumber,
        applicant_count: uniqueApplicationIds.length,
        completed_count: completedApplicationIds.length,
        failed_count: failed.length,
        override_endorsement_gate: Boolean(payload.override_endorsement_gate),
      },
    });

    return successResponse(corsHeaders, {
      success: true,
      completed_count: completedApplicationIds.length,
      completed_application_ids: completedApplicationIds,
      failed,
    });
  } catch (error) {
    console.error('[batch-complete-recruitment-step] unhandled error', error);
    return errorResponse(guard.corsHeaders, 500, 'Unexpected server error');
  }
}
