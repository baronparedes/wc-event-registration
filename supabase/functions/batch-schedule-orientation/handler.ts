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
import { logAdminAction } from '@/shared/security.ts';

import { type BatchScheduleOrientationPayload, batchScheduleOrientationSchema } from './schemas.ts';

type ApplicationRow = Pick<
  Database['public']['Tables']['recruitment_applications']['Row'],
  'id' | 'auth_user_id' | 'email' | 'full_name' | 'current_step' | 'status'
>;

type Step3TransactionRow = Pick<
  Database['public']['Tables']['recruitment_pipeline_transactions']['Row'],
  'id' | 'application_id' | 'attempt_number' | 'status'
>;

type FailedApplicantItem = {
  application_id: string;
  full_name: string | null;
  error: string;
};

export { batchScheduleOrientationSchema };

export async function handleBatchScheduleOrientation(req: Request): Promise<Response> {
  const guard = await useEdgeHook({
    req,
    functionName: 'batch-schedule-orientation',
    method: 'POST',
    requireAdmin: true,
    requiredPermission: 'canManageRecruitment',
    rateLimit: {
      scope: 'batch-schedule-orientation',
      windowMs: RATE_LIMIT_PRESETS.defaultAdmin.windowMs,
      maxHits: RATE_LIMIT_PRESETS.defaultAdmin.maxHits,
    },
    schema: batchScheduleOrientationSchema,
  });

  if (!guard.valid) {
    return guard.response;
  }

  try {
    const payload: BatchScheduleOrientationPayload = guard.data;
    const supabase = guard.client;
    const corsHeaders = guard.corsHeaders;
    const reviewerAuthId = guard.userId;

    if (!reviewerAuthId) {
      return errorResponse(corsHeaders, 401, 'Unauthorized');
    }

    const uniqueApplicationIds = Array.from(new Set(payload.application_ids));

    const [applicationsResult, transactionsResult] = await Promise.all([
      supabase
        .from('recruitment_applications')
        .select('id, auth_user_id, email, full_name, current_step, status')
        .in('id', uniqueApplicationIds),
      supabase
        .from('recruitment_pipeline_transactions')
        .select('id, application_id, attempt_number, status')
        .in('application_id', uniqueApplicationIds)
        .eq('step_number', 3)
        .order('attempt_number', { ascending: false }),
    ]);

    if (applicationsResult.error) {
      console.error(
        '[batch-schedule-orientation] failed to fetch applications',
        applicationsResult.error,
      );
      return errorResponse(corsHeaders, 500, 'Failed to load recruitment applications');
    }

    if (transactionsResult.error) {
      console.error(
        '[batch-schedule-orientation] failed to fetch orientation transactions',
        transactionsResult.error,
      );
      return errorResponse(corsHeaders, 500, 'Failed to load orientation schedules');
    }

    const applicationsMap = new Map<string, ApplicationRow>();
    for (const app of (applicationsResult.data ?? []) as ApplicationRow[]) {
      applicationsMap.set(app.id, app);
    }

    const latestStep3Map = new Map<string, Step3TransactionRow>();
    for (const tx of (transactionsResult.data ?? []) as Step3TransactionRow[]) {
      if (!latestStep3Map.has(tx.application_id)) {
        latestStep3Map.set(tx.application_id, tx);
      }
    }

    let scheduledCount = 0;
    let rescheduledCount = 0;
    const scheduledApplicationIds: string[] = [];
    const failed: FailedApplicantItem[] = [];
    let hasQueuedEmails = false;

    const assignedReviewerId = payload.assigned_reviewer_id ?? null;
    const assignedReviewerName = payload.assigned_reviewer_name?.trim() || null;
    const trackingUrl = toAbsoluteUrl('/recruitment');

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

      if (application.current_step !== 2 && application.current_step !== 3) {
        failed.push({
          application_id: applicationId,
          full_name: application.full_name,
          error: 'Applicant is not eligible for orientation scheduling',
        });
        continue;
      }

      const latestTx = latestStep3Map.get(applicationId);
      if (latestTx?.status === 'completed') {
        failed.push({
          application_id: applicationId,
          full_name: application.full_name,
          error: 'Orientation is already completed',
        });
        continue;
      }

      const wasScheduled = latestTx?.status === 'scheduled';
      const isOpenAttempt = Boolean(
        latestTx && !['completed', 'skipped', 'declined'].includes(latestTx.status),
      );
      const attemptNumber = latestTx ? latestTx.attempt_number + (isOpenAttempt ? 0 : 1) : 1;
      const transactionType = wasScheduled ? 'rescheduled' : 'scheduled';

      const txFields = {
        attempt_number: attemptNumber,
        transaction_type: transactionType,
        from_step: application.current_step,
        to_step: application.current_step,
        status: 'scheduled' as const,
        assigned_reviewer_id: assignedReviewerId,
        assigned_reviewer_name: assignedReviewerName,
        scheduled_at: payload.scheduled_at,
        completed_at: null,
        rubric_data: {},
        notes: null,
        applicant_visible_notes: null,
      };

      const saveResult =
        latestTx && isOpenAttempt
          ? await supabase
              .from('recruitment_pipeline_transactions')
              .update(txFields)
              .eq('id', latestTx.id)
              .select('id')
              .single()
          : await supabase
              .from('recruitment_pipeline_transactions')
              .insert({
                application_id: application.id,
                step_number: 3,
                step_key: 'orientation',
                created_by_user_id: reviewerAuthId,
                ...txFields,
              })
              .select('id')
              .single();

      if (saveResult.error || !saveResult.data?.id) {
        console.error(
          `[batch-schedule-orientation] failed to save orientation for ${applicationId}`,
          saveResult.error,
        );
        failed.push({
          application_id: applicationId,
          full_name: application.full_name,
          error: 'Failed to save orientation schedule',
        });
        continue;
      }

      if (wasScheduled) {
        rescheduledCount += 1;
      } else {
        scheduledCount += 1;
      }
      scheduledApplicationIds.push(applicationId);

      // Send in-app notification + queue email notification matching single-applicant scheduling
      const notificationTitle = 'Recruitment Step 3 updated';
      const notificationMessage = `Your recruitment progress has advanced to Step ${application.current_step}.`;

      if (application.auth_user_id) {
        const { data: notification, error: notificationError } = await supabase
          .from('app_notifications')
          .insert({
            title: notificationTitle,
            message: notificationMessage,
            target_type: 'user',
            created_by: reviewerAuthId,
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
          `[batch-schedule-orientation] failed to queue email for ${applicationId}`,
          emailError,
        );
      } else {
        hasQueuedEmails = true;
      }
    }

    if (hasQueuedEmails) {
      await triggerEmailProcessor(supabase);
    }

    if (scheduledApplicationIds.length === 0) {
      return new Response(
        JSON.stringify({
          success: false,
          error: failed[0]?.error || 'No eligible applicants could be scheduled',
          scheduled_count: 0,
          rescheduled_count: 0,
          scheduled_application_ids: [],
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
      adminUserId: reviewerAuthId,
      requestId: guard.requestId,
      action: 'batch_schedule_orientation',
      resourceType: 'recruitment',
      resourceId: 'step_3',
      metadata: {
        scheduled_at: payload.scheduled_at,
        applicant_count: uniqueApplicationIds.length,
        scheduled_count: scheduledCount,
        rescheduled_count: rescheduledCount,
        failed_count: failed.length,
      },
    });

    return successResponse(corsHeaders, {
      success: true,
      scheduled_count: scheduledCount,
      rescheduled_count: rescheduledCount,
      scheduled_application_ids: scheduledApplicationIds,
      failed,
    });
  } catch (error) {
    console.error('[batch-schedule-orientation] unhandled error', error);
    return errorResponse(guard.corsHeaders, 500, 'Unexpected server error');
  }
}
