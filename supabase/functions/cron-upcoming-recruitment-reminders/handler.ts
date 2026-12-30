import type { SupabaseClient } from '@supabase/supabase-js';

import { getGoogleAiApiKey, getGoogleAiModel } from '@/shared/ai.ts';
import {
  DEFAULT_UPCOMING_RECRUITMENT_REMINDERS_CONFIG,
  getAppSettingValue,
  upcomingRecruitmentRemindersConfigSchema,
} from '@/shared/appSettings.ts';
import { RATE_LIMIT_PRESETS } from '@/shared/constants.ts';
import type { Database } from '@/shared/database.types.ts';
import { useEdgeHook } from '@/shared/edge.ts';
import {
  type EnqueueEmailInput,
  enqueueEmailNotificationsBatch,
  triggerEmailProcessor,
} from '@/shared/emailQueue.ts';
import { toAbsoluteUrl } from '@/shared/emailTemplate.ts';
import {
  type CoachReminderSessionAiBrief,
  EMAIL_TEMPLATE_SLUGS,
  buildRecruitmentActivityReminderEmail,
  buildRecruitmentCoachReminderEmail,
  buildRecruitmentUpcomingDigestEmail,
  formatCoachReminderSessionsHtml,
  formatRecruitmentDigestTableHtml,
  formatRecruitmentStepSummaryHtml,
  formatRecruitmentUnassignedNoticeHtml,
} from '@/shared/emailTemplates/index.ts';
import { errorResponse, jsonResponse } from '@/shared/http.ts';
import { sendWebPushNotification } from '@/shared/push.ts';
import { resolveRoleEmails } from '@/shared/roleEmails.ts';

import { getOrGenerateRecruitmentBrief } from '../generate-recruitment-brief/service.ts';
import type {
  RecruitmentBrief,
  RecruitmentBriefMode,
} from '../generate-recruitment-brief/types.ts';
import {
  computeStepCounts,
  fetchUpcomingRecruitmentActivities,
  formatManilaDateLabel,
  groupActivitiesByCoach,
  resolveCoachEmails,
  resolveUpcomingSundayDate,
} from './queries.ts';
import {
  type CronUpcomingRecruitmentRemindersPayload,
  cronUpcomingRecruitmentRemindersPayloadSchema,
} from './types.ts';

const UNASSIGNED_COACH_LABEL = 'To be assigned on service day';

function getCoachBriefModeForStep(stepNumber: number): RecruitmentBriefMode | null {
  if (stepNumber === 2) return 'interview_prep';
  if (stepNumber === 5) return 'evaluation_prep';
  return null;
}

function toCoachReminderAiBrief(brief: RecruitmentBrief): CoachReminderSessionAiBrief | null {
  if (brief.mode === 'interview_prep') {
    const highlights: string[] = [];
    for (const gap of brief.surveyGapsToClarify) {
      highlights.push(`Clarify ${gap.topic} (${gap.questionRef}): ${gap.guidance}`);
    }
    highlights.push(...brief.highlights, ...brief.watchouts);
    return {
      label: 'Hub AI Interview Prep Brief',
      summary: brief.summary,
      highlights: highlights.slice(0, 3),
    };
  }

  if (brief.mode === 'evaluation_prep') {
    const highlights = [...brief.suggestedFocusPoints, ...brief.areasToObserve, ...brief.strengths];
    return {
      label: 'Hub AI Evaluation Prep Brief',
      summary: brief.summary,
      highlights: highlights.slice(0, 3),
    };
  }

  return null;
}

async function sendWebPushToUserIds(
  supabase: SupabaseClient<Database>,
  userIds: string[],
  payload: { title: string; body: string; url: string },
): Promise<number> {
  const uniqueIds = Array.from(new Set(userIds.filter((id) => id.trim().length > 0)));
  if (uniqueIds.length === 0) return 0;

  const { data: subscriptions } = await supabase
    .from('user_push_subscriptions')
    .select('endpoint, p256dh_key, auth_key, id')
    .in('user_id', uniqueIds);

  if (!subscriptions || subscriptions.length === 0) return 0;

  const results = await Promise.allSettled(
    subscriptions.map((sub) =>
      sendWebPushNotification({
        subscription: {
          endpoint: sub.endpoint,
          keys: {
            p256dh: sub.p256dh_key,
            auth: sub.auth_key,
          },
        },
        payload,
      }),
    ),
  );

  return results.filter((r) => r.status === 'fulfilled').length;
}

export async function handleCronUpcomingRecruitmentReminders(req: Request): Promise<Response> {
  const startTime = performance.now();

  const hook = await useEdgeHook({
    req,
    functionName: 'cron-upcoming-recruitment-reminders',
    allowMissingOrigin: true,
    method: 'POST',
    requireAdmin: true,
    allowCronRole: true,
    allowServiceRole: true,
    requiredPermission: 'canManageRecruitment',
    rateLimit: {
      scope: 'cron-upcoming-recruitment-reminders',
      windowMs: RATE_LIMIT_PRESETS.cron.upcomingRecruitmentReminders.windowMs,
      maxHits: RATE_LIMIT_PRESETS.cron.upcomingRecruitmentReminders.maxHits,
    },
    schema: cronUpcomingRecruitmentRemindersPayloadSchema,
  });

  if (!hook.valid) {
    if (hook.response.status === 429) {
      return errorResponse(
        hook.corsHeaders,
        429,
        'Too many recruitment reminder requests. Please wait a moment before trying again.',
        undefined,
        { error_code: 'RATE_LIMITED' },
      );
    }
    return hook.response;
  }

  const { client: supabase, data: rawPayload, corsHeaders, requestId, userId } = hook;
  const payload: CronUpcomingRecruitmentRemindersPayload = rawPayload ?? {};

  const sundayDate = resolveUpcomingSundayDate(payload.sunday_date);
  const sundayLabel = formatManilaDateLabel(sundayDate);

  try {
    const config = await getAppSettingValue(
      supabase,
      'upcoming_recruitment_reminders_config',
      upcomingRecruitmentRemindersConfigSchema,
      DEFAULT_UPCOMING_RECRUITMENT_REMINDERS_CONFIG,
    );

    if (!config.enabled && !payload.force) {
      return jsonResponse(corsHeaders, {
        success: true,
        skipped: true,
        reason: 'disabled',
        sundayDate,
        sundayLabel,
        totalActivities: 0,
        unassignedCount: 0,
        recipientRoles: config.recipient_roles,
        applicantEmails: 0,
        coachEmails: 0,
        digestEmails: 0,
        emailDeliveries: 0,
        pushDeliveries: 0,
        digestBroadcastId: null,
      });
    }

    const activities = await fetchUpcomingRecruitmentActivities(supabase, sundayDate);
    if (activities.length === 0) {
      return jsonResponse(corsHeaders, {
        success: true,
        skipped: true,
        reason: 'no_upcoming_activities',
        sundayDate,
        sundayLabel,
        totalActivities: 0,
        unassignedCount: 0,
        recipientRoles: config.recipient_roles,
        applicantEmails: 0,
        coachEmails: 0,
        digestEmails: 0,
        emailDeliveries: 0,
        pushDeliveries: 0,
        digestBroadcastId: null,
      });
    }

    const recipientRoles =
      config.recipient_roles.length > 0
        ? config.recipient_roles
        : DEFAULT_UPCOMING_RECRUITMENT_REMINDERS_CONFIG.recipient_roles;

    const coachGroups = groupActivitiesByCoach(activities);
    const stepCounts = computeStepCounts(activities);
    const unassignedCount = activities.filter((a) => !a.assignedReviewerId).length;

    const [coachEmailMap, digestRecipientEmails] = await Promise.all([
      resolveCoachEmails(
        supabase,
        coachGroups.map((g) => g.coachId),
      ),
      resolveRoleEmails(supabase, recipientRoles),
    ]);

    const coachHomePath = '/';
    const coachHomeUrl = toAbsoluteUrl(coachHomePath);
    const calendarPath = `/admin/hub-calendar?date=${sundayDate}`;
    const calendarUrl = toAbsoluteUrl(calendarPath);

    const applicantQueueInputs: EnqueueEmailInput[] = [];
    const coachQueueInputs: EnqueueEmailInput[] = [];
    const digestQueueInputs: EnqueueEmailInput[] = [];

    let pushDeliveries = 0;
    let digestBroadcastId: string | null = null;

    // 1. Applicants: Individual Reminder (Email + In-App + Web Push)
    for (const activity of activities) {
      const coachLabel = activity.assignedReviewerName ?? UNASSIGNED_COACH_LABEL;
      const applicantTrackingPath = activity.accessToken
        ? `/recruitment?token=${encodeURIComponent(activity.accessToken)}`
        : '/recruitment';
      const applicantTrackingUrl = toAbsoluteUrl(applicantTrackingPath);

      const built = buildRecruitmentActivityReminderEmail({
        applicantName: activity.applicantName,
        stepLabel: activity.stepLabel,
        activityDate: sundayLabel,
        activityTime: activity.timeLabel,
        role: activity.role,
        coachName: coachLabel,
        trackingUrl: applicantTrackingUrl,
      });

      const shortMessage = `Your ${activity.stepLabel} is scheduled on ${sundayLabel} at ${activity.timeLabel} (${activity.role}).`;

      if (activity.applicantEmail) {
        applicantQueueInputs.push({
          recipient: activity.applicantEmail,
          category: 'transactional',
          event_type: 'email_notification',
          template_slug: EMAIL_TEMPLATE_SLUGS.RECRUITMENT_ACTIVITY_REMINDER,
          subject: built.subject,
          html: built.html,
          text: built.text,
          metadata: {
            target_type: 'user',
            application_id: activity.applicationId,
            title: built.subject,
            applicant_name: activity.applicantName,
            step_label: activity.stepLabel,
            activity_date: sundayLabel,
            activity_time: activity.timeLabel,
            role: activity.role,
            coach_name: coachLabel,
            message: shortMessage,
            action_url: applicantTrackingUrl,
            action_text: 'Track My Application',
          },
        });
      }

      if (activity.authUserId) {
        const { error: notifyError } = await supabase.rpc('broadcast_app_notification', {
          p_title: built.subject,
          p_message: shortMessage,
          p_target_type: 'user',
          p_user_ids: [activity.authUserId],
          p_created_by: userId ?? undefined,
          p_target_url: applicantTrackingPath,
        });

        if (notifyError) {
          console.error('[cron-upcoming-recruitment-reminders] Applicant in-app notify failed', {
            requestId,
            applicationId: activity.applicationId,
            error: notifyError.message,
          });
        } else {
          pushDeliveries += await sendWebPushToUserIds(supabase, [activity.authUserId], {
            title: built.subject,
            body: shortMessage,
            url: applicantTrackingPath,
          });
        }
      }
    }

    // 2. Assigned Coaches: Consolidated Reminder (Email + In-App + Web Push)
    const briefCache = new Map<string, CoachReminderSessionAiBrief | null>();
    const googleApiKey = getGoogleAiApiKey();
    const googleModel = getGoogleAiModel();

    for (const group of coachGroups) {
      for (const activity of group.activities) {
        const mode = getCoachBriefModeForStep(activity.stepNumber);
        if (!mode) continue;

        const cacheKey = `${activity.applicationId}:${mode}`;
        if (briefCache.has(cacheKey)) continue;

        try {
          const result = await getOrGenerateRecruitmentBrief({
            supabase,
            applicationId: activity.applicationId,
            mode,
            requestId,
            apiKey: googleApiKey,
            model: googleModel,
          });
          briefCache.set(cacheKey, result.brief ? toCoachReminderAiBrief(result.brief) : null);
        } catch (briefError) {
          console.warn(
            '[cron-upcoming-recruitment-reminders] Failed to resolve Hub AI brief for coach reminder',
            {
              requestId,
              applicationId: activity.applicationId,
              mode,
              error: briefError instanceof Error ? briefError.message : String(briefError),
            },
          );
          briefCache.set(cacheKey, null);
        }
      }
    }

    for (const group of coachGroups) {
      const resolvedCoach = coachEmailMap.get(group.coachId);
      const coachName = resolvedCoach?.name || group.coachName;
      const sessions = group.activities.map((a) => {
        const mode = getCoachBriefModeForStep(a.stepNumber);
        const aiBrief = mode ? (briefCache.get(`${a.applicationId}:${mode}`) ?? null) : null;
        return {
          stepLabel: a.stepLabel,
          timeLabel: a.timeLabel,
          applicantName: a.applicantName,
          role: a.role,
          ...(aiBrief ? { aiBrief } : {}),
        };
      });

      const built = buildRecruitmentCoachReminderEmail({
        coachName,
        sundayDate,
        sundayLabel,
        sessions,
        actionUrl: coachHomeUrl,
      });

      const sessionWord = sessions.length === 1 ? 'session' : 'sessions';
      const coachMessage = `You have ${sessions.length} assigned recruitment ${sessionWord} on ${sundayLabel}.`;

      if (resolvedCoach?.email) {
        coachQueueInputs.push({
          recipient: resolvedCoach.email,
          category: 'transactional',
          event_type: 'email_notification',
          template_slug: EMAIL_TEMPLATE_SLUGS.RECRUITMENT_COACH_REMINDER,
          subject: built.subject,
          html: built.html,
          text: built.text,
          metadata: {
            target_type: 'user',
            title: built.subject,
            coach_name: coachName,
            sunday_date: sundayDate,
            sunday_label: sundayLabel,
            session_count: sessions.length,
            sessions_html: formatCoachReminderSessionsHtml(sessions),
            action_url: coachHomeUrl,
            action_text: 'Open Welcome Hub',
          },
        });
      }

      if (resolvedCoach?.authUserId) {
        const { error: coachNotifyError } = await supabase.rpc('broadcast_app_notification', {
          p_title: built.subject,
          p_message: coachMessage,
          p_target_type: 'user',
          p_user_ids: [resolvedCoach.authUserId],
          p_created_by: userId ?? undefined,
          p_target_url: coachHomePath,
        });

        if (coachNotifyError) {
          console.error('[cron-upcoming-recruitment-reminders] Coach in-app notify failed', {
            requestId,
            coachId: group.coachId,
            error: coachNotifyError.message,
          });
        } else {
          pushDeliveries += await sendWebPushToUserIds(supabase, [resolvedCoach.authUserId], {
            title: built.subject,
            body: coachMessage,
            url: coachHomePath,
          });
        }
      }
    }

    // 3. Recruitment Admins / Configured Roles: Summary Digest (Email + In-App + Web Push)
    const digestSessions = activities.map((a) => ({
      stepNumber: a.stepNumber,
      stepLabel: a.stepLabel,
      timeLabel: a.timeLabel,
      applicantName: a.applicantName,
      role: a.role,
      coachName: a.assignedReviewerName,
    }));

    const digestBuilt = buildRecruitmentUpcomingDigestEmail({
      sundayDate,
      sundayLabel,
      sessions: digestSessions,
      stepCounts,
      unassignedCount,
      actionUrl: calendarUrl,
    });

    const stepSummaryText = stepCounts.map((s) => `${s.stepLabel}: ${s.count}`).join(', ');
    const unassignedSuffix = unassignedCount > 0 ? ` (${unassignedCount} unassigned)` : '';
    const digestPushBody = `${activities.length} scheduled recruitment session${activities.length === 1 ? '' : 's'} for ${sundayLabel} (${stepSummaryText})${unassignedSuffix}.`;

    const { data: createdBroadcastId, error: broadcastError } = await supabase.rpc(
      'broadcast_app_notification',
      {
        p_title: digestBuilt.subject,
        p_message: digestPushBody,
        p_target_type: 'role',
        p_target_role: recipientRoles[0],
        p_target_roles: recipientRoles,
        p_created_by: userId ?? undefined,
        p_target_url: calendarPath,
      },
    );

    if (broadcastError) {
      console.error('[cron-upcoming-recruitment-reminders] Digest broadcast failed', {
        requestId,
        error: broadcastError.message,
      });
    } else if (createdBroadcastId) {
      digestBroadcastId = createdBroadcastId;

      const { data: recipients } = await supabase
        .from('app_notification_recipients')
        .select('user_id')
        .eq('notification_id', createdBroadcastId);

      const recipientUserIds = (recipients ?? []).map((r) => r.user_id);
      if (recipientUserIds.length > 0) {
        pushDeliveries += await sendWebPushToUserIds(supabase, recipientUserIds, {
          title: digestBuilt.subject,
          body: digestPushBody,
          url: calendarPath,
        });
      }
    }

    if (digestRecipientEmails.length > 0) {
      const stepSummaryHtml = formatRecruitmentStepSummaryHtml(stepCounts);
      const unassignedNoticeHtml = formatRecruitmentUnassignedNoticeHtml(unassignedCount);
      const sessionsTableHtml = formatRecruitmentDigestTableHtml(digestSessions);

      for (const email of digestRecipientEmails) {
        digestQueueInputs.push({
          recipient: email,
          category: 'broadcast',
          event_type: 'email_notification',
          template_slug: EMAIL_TEMPLATE_SLUGS.RECRUITMENT_UPCOMING_DIGEST,
          subject: digestBuilt.subject,
          html: digestBuilt.html,
          text: digestBuilt.text,
          metadata: {
            target_type: 'role',
            title: digestBuilt.subject,
            broadcast_title: digestBuilt.subject,
            sunday_date: sundayDate,
            sunday_label: sundayLabel,
            total_sessions: activities.length,
            unassigned_count: unassignedCount,
            step_summary_html: stepSummaryHtml,
            unassigned_notice_html: unassignedNoticeHtml,
            sessions_table_html: sessionsTableHtml,
            url: calendarUrl,
            action_url: calendarUrl,
            action_text: 'Open Hub Calendar',
          },
        });
      }
    }

    const [applicantResult, coachResult, digestResult] = await Promise.all([
      applicantQueueInputs.length > 0
        ? enqueueEmailNotificationsBatch(supabase, applicantQueueInputs, { concurrency: 10 })
        : Promise.resolve({ successfulCount: 0, failedCount: 0 }),
      coachQueueInputs.length > 0
        ? enqueueEmailNotificationsBatch(supabase, coachQueueInputs, { concurrency: 10 })
        : Promise.resolve({ successfulCount: 0, failedCount: 0 }),
      digestQueueInputs.length > 0
        ? enqueueEmailNotificationsBatch(supabase, digestQueueInputs, { concurrency: 10 })
        : Promise.resolve({ successfulCount: 0, failedCount: 0 }),
    ]);

    const applicantEmails = applicantResult.successfulCount;
    const coachEmails = coachResult.successfulCount;
    const digestEmails = digestResult.successfulCount;
    const emailDeliveries = applicantEmails + coachEmails + digestEmails;

    if (emailDeliveries > 0) {
      await triggerEmailProcessor(supabase);
    }

    const durationMs = Math.round(performance.now() - startTime);
    console.log('[cron-upcoming-recruitment-reminders] Completed successfully', {
      requestId,
      durationMs,
      sundayDate,
      totalActivities: activities.length,
      unassignedCount,
      applicantEmails,
      coachEmails,
      digestEmails,
      pushDeliveries,
      digestBroadcastId,
    });

    return jsonResponse(corsHeaders, {
      success: true,
      skipped: false,
      sundayDate,
      sundayLabel,
      totalActivities: activities.length,
      unassignedCount,
      recipientRoles,
      applicantEmails,
      coachEmails,
      digestEmails,
      emailDeliveries,
      pushDeliveries,
      digestBroadcastId,
    });
  } catch (err) {
    console.error('[cron-upcoming-recruitment-reminders] Execution error', {
      requestId,
      error: err instanceof Error ? err.message : String(err),
    });
    return errorResponse(
      corsHeaders,
      500,
      'Failed to send upcoming recruitment activity reminders. Please try again.',
    );
  }
}
