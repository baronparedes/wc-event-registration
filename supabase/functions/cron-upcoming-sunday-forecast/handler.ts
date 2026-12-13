import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { generateText } from 'ai';

import { getGoogleAiApiKey, getGoogleAiModel } from '@/shared/ai.ts';
import {
  DEFAULT_UPCOMING_SUNDAY_FORECAST_CONFIG,
  getAppSettingValue,
  upcomingSundayForecastConfigSchema,
} from '@/shared/appSettings.ts';
import { RATE_LIMIT_PRESETS } from '@/shared/constants.ts';
import { useEdgeHook } from '@/shared/edge.ts';
import {
  type EnqueueEmailInput,
  enqueueEmailNotificationsBatch,
  triggerEmailProcessor,
} from '@/shared/emailQueue.ts';
import { formatKeyHighlightsHtml, toAbsoluteUrl } from '@/shared/emailTemplate.ts';
import {
  EMAIL_TEMPLATE_SLUGS,
  buildUpcomingSundayForecastEmail,
  formatUpcomingDeficitSummaryHtml,
  formatUpcomingSlotBreakdownHtml,
  formatUpcomingVolunteerRosterHtml,
} from '@/shared/emailTemplates/index.ts';
import { errorResponse, jsonResponse } from '@/shared/http.ts';
import { sendWebPushNotification } from '@/shared/push.ts';
import { resolveRoleEmails } from '@/shared/roleEmails.ts';

import {
  computeUpcomingSundayForecast,
  resolveUpcomingSundayDate,
  sortRoleDeficitsBySeverity,
} from './forecast.ts';
import {
  buildDeterministicFallbackBrief,
  getForecastSystemPrompt,
  getForecastUserPrompt,
  parseForecastBriefResponse,
} from './prompt.ts';
import {
  type CronUpcomingSundayForecastPayload,
  type ForecastPrepBrief,
  cronUpcomingSundayForecastPayloadSchema,
} from './types.ts';

export async function handleCronUpcomingSundayForecast(req: Request): Promise<Response> {
  const startTime = performance.now();

  const hook = await useEdgeHook({
    req,
    functionName: 'cron-upcoming-sunday-forecast',
    allowMissingOrigin: true,
    method: 'POST',
    requireAdmin: true,
    allowCronRole: true,
    allowServiceRole: true,
    requiredPermission: 'canWriteAdminData',
    rateLimit: {
      scope: 'cron-upcoming-sunday-forecast',
      windowMs: RATE_LIMIT_PRESETS.cron.upcomingSundayForecast.windowMs,
      maxHits: RATE_LIMIT_PRESETS.cron.upcomingSundayForecast.maxHits,
    },
    schema: cronUpcomingSundayForecastPayloadSchema,
  });

  if (!hook.valid) {
    if (hook.response.status === 429) {
      return errorResponse(
        hook.corsHeaders,
        429,
        'Too many forecast notification requests. Please wait a moment before trying again.',
        undefined,
        { error_code: 'RATE_LIMITED' },
      );
    }
    return hook.response;
  }

  const { client: supabase, data: rawPayload, corsHeaders, requestId, userId } = hook;
  const payload: CronUpcomingSundayForecastPayload = rawPayload ?? {};

  const sundayDate = resolveUpcomingSundayDate(payload.sunday_date);

  console.log('[cron-upcoming-sunday-forecast] Computing upcoming Sunday forecast', {
    requestId,
    sundayDate,
    callerId: userId,
  });

  try {
    const forecast = await computeUpcomingSundayForecast(supabase, sundayDate);

    // Generate AI prep summary with deterministic fallback if AI is unconfigured or errors
    let brief: ForecastPrepBrief = buildDeterministicFallbackBrief(forecast);
    const apiKey = getGoogleAiApiKey();
    const model = getGoogleAiModel();

    if (apiKey) {
      try {
        const google = createGoogleGenerativeAI({ apiKey });
        const result = await generateText({
          model: google(model),
          system: getForecastSystemPrompt(),
          prompt: getForecastUserPrompt(forecast),
        });
        brief = parseForecastBriefResponse(result.text, forecast);
      } catch (aiErr) {
        console.warn(
          '[cron-upcoming-sunday-forecast] AI brief generation failed; using deterministic fallback',
          {
            requestId,
            error: aiErr instanceof Error ? aiErr.message : String(aiErr),
          },
        );
      }
    }

    let broadcastId: string | null = null;
    let pushDeliveries = 0;
    let emailDeliveries = 0;
    let recipientRoles: string[] = DEFAULT_UPCOMING_SUNDAY_FORECAST_CONFIG.recipient_roles;

    if (payload.notify !== false) {
      try {
        const config = await getAppSettingValue(
          supabase,
          'upcoming_sunday_forecast_config',
          upcomingSundayForecastConfigSchema,
          DEFAULT_UPCOMING_SUNDAY_FORECAST_CONFIG,
        );
        recipientRoles = config.recipient_roles.length > 0 ? config.recipient_roles : ['OIC'];

        const title = `Upcoming Sunday Schedule & Forecast (${forecast.sundayDate})`;
        const topDeficit = sortRoleDeficitsBySeverity(forecast.roleDeficits)[0];
        const deficitNote = topDeficit
          ? ` Top gap: ${topDeficit.slotLabel} ${topDeficit.role} (-${topDeficit.deficit}).`
          : '';
        const message = `~${Math.round(forecast.totalExpected)} of ${forecast.totalActivePool} active expected (${forecast.overallTurnupRate}%), ${forecast.totalExcused} excused.${deficitNote}`;
        const targetUrl = `/admin/hub-calendar?date=${forecast.sundayDate}`;

        // 1. In-App Notification
        const { data: createdNotificationId, error: broadcastError } = await supabase.rpc(
          'broadcast_app_notification',
          {
            p_title: title,
            p_message: message,
            p_target_type: 'role',
            p_target_role: recipientRoles[0],
            p_target_roles: recipientRoles,
            p_created_by: userId ?? undefined,
            p_target_url: targetUrl,
          },
        );

        if (broadcastError) {
          console.error('[cron-upcoming-sunday-forecast] Failed to broadcast notification', {
            requestId,
            error: broadcastError.message,
          });
        } else if (createdNotificationId) {
          broadcastId = createdNotificationId;

          // 2. Web Push Notification to recipients with active subscriptions
          const { data: recipients } = await supabase
            .from('app_notification_recipients')
            .select('user_id')
            .eq('notification_id', createdNotificationId);

          const recipientUserIds = recipients?.map((r) => r.user_id) ?? [];

          if (recipientUserIds.length > 0) {
            const { data: subscriptions } = await supabase
              .from('user_push_subscriptions')
              .select('endpoint, p256dh_key, auth_key, id')
              .in('user_id', recipientUserIds);

            if (subscriptions && subscriptions.length > 0) {
              const pushResults = await Promise.allSettled(
                subscriptions.map((sub) =>
                  sendWebPushNotification({
                    subscription: {
                      endpoint: sub.endpoint,
                      keys: {
                        p256dh: sub.p256dh_key,
                        auth: sub.auth_key,
                      },
                    },
                    payload: {
                      title,
                      body: message,
                      url: targetUrl,
                    },
                  }),
                ),
              );

              pushDeliveries = pushResults.filter((r) => r.status === 'fulfilled').length;
            }
          }
        }

        // 3. Email Notification via PGMQ + Resend template
        const recipientEmails = await resolveRoleEmails(supabase, recipientRoles);
        if (recipientEmails.length > 0) {
          const absoluteUrl = toAbsoluteUrl(targetUrl);
          const builtEmail = buildUpcomingSundayForecastEmail({
            sundayDate: forecast.sundayDate,
            ordinalLabel: forecast.ordinalLabel,
            overallTurnupRate: forecast.overallTurnupRate,
            totalScheduled: forecast.totalScheduled,
            totalExcused: forecast.totalExcused,
            totalExpected: forecast.totalExpected,
            slots: forecast.slots,
            roleDeficits: forecast.roleDeficits,
            summary: brief.summary,
            keyHighlights: brief.keyHighlights,
            actionUrl: absoluteUrl,
          });

          const slotBreakdownHtml = formatUpcomingSlotBreakdownHtml(forecast.slots);
          const deficitSummaryHtml = formatUpcomingDeficitSummaryHtml(
            forecast.roleDeficits,
            forecast.slots,
          );
          const keyHighlightsHtml = formatKeyHighlightsHtml(brief.keyHighlights);
          const volunteerRosterHtml = formatUpcomingVolunteerRosterHtml(forecast.slots);

          const queueInputs: EnqueueEmailInput[] = recipientEmails.map((email) => ({
            recipient: email,
            category: 'broadcast',
            event_type: 'email_notification',
            template_slug: EMAIL_TEMPLATE_SLUGS.UPCOMING_SUNDAY_FORECAST,
            subject: builtEmail.subject,
            html: builtEmail.html,
            text: builtEmail.text,
            metadata: {
              broadcast_title: builtEmail.subject,
              title: builtEmail.subject,
              target_type: 'role',
              sunday_date: forecast.sundayDate,
              ordinal_label: forecast.ordinalLabel,
              overall_turnup_rate: `${forecast.overallTurnupRate}%`,
              total_scheduled: forecast.totalScheduled,
              total_excused: forecast.totalExcused,
              total_expected: Math.round(forecast.totalExpected),
              summary: brief.summary,
              key_highlights: brief.keyHighlights,
              key_highlights_html: keyHighlightsHtml,
              slot_breakdown_html: slotBreakdownHtml,
              deficit_summary_html: deficitSummaryHtml,
              volunteer_roster_html: volunteerRosterHtml,
              url: absoluteUrl,
              action_url: absoluteUrl,
              action_text: 'Open Hub Calendar',
            },
          }));

          const batchResult = await enqueueEmailNotificationsBatch(supabase, queueInputs, {
            concurrency: 10,
          });
          emailDeliveries = batchResult.successfulCount;

          if (emailDeliveries > 0) {
            await triggerEmailProcessor(supabase);
          }
        }
      } catch (notifyErr) {
        console.error('[cron-upcoming-sunday-forecast] Notification dispatch encountered error', {
          requestId,
          error: notifyErr instanceof Error ? notifyErr.message : String(notifyErr),
        });
      }
    }

    const durationMs = Math.round(performance.now() - startTime);
    console.log('[cron-upcoming-sunday-forecast] Completed successfully', {
      requestId,
      durationMs,
      sundayDate: forecast.sundayDate,
      broadcastId,
      pushDeliveries,
      emailDeliveries,
      usedAi: brief.usedAi,
    });

    return jsonResponse(corsHeaders, {
      success: true,
      forecast,
      brief,
      recipientRoles,
      broadcastId,
      pushDeliveries,
      emailDeliveries,
    });
  } catch (err) {
    console.error('[cron-upcoming-sunday-forecast] Execution error', {
      requestId,
      error: err instanceof Error ? err.message : String(err),
    });
    return errorResponse(
      corsHeaders,
      500,
      'Failed to compute upcoming Sunday forecast. Please try again.',
    );
  }
}
