import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database } from '../_shared/database.types.ts';
import {
  type EnqueueEmailInput,
  enqueueEmailNotificationsBatch,
  triggerEmailProcessor,
} from '../_shared/emailQueue.ts';
import {
  EMAIL_TEMPLATE_SLUGS,
  buildLongLeaveNotificationEmail,
} from '../_shared/emailTemplates/index.ts';
import { sendWebPushNotification } from '../_shared/push.ts';
import { resolveRoleEmails } from '../_shared/roleEmails.ts';

export { buildLongLeaveNotificationEmail };
export const LONG_LEAVE_APPROVALS_PATH = '/admin/approvals';

export interface NotifyLongLeaveSubmissionParams {
  recipientRoles: string[];
  requesterName: string;
  memberId: string;
  startDate: string;
  endDate: string;
  services: string[];
  reason?: string | null;
  excuseId: string;
  approvalId?: string | null;
  createdBy?: string | null;
  excludeEmails?: string[];
}

export interface NotifyLongLeaveSubmissionResult {
  notificationId: string | null;
  pushCount: number;
  emailCount: number;
}

function buildApprovalsAbsoluteUrl(): string {
  const appUrl = (
    Deno.env.get('APP_URL') ||
    Deno.env.get('PUBLIC_APP_URL') ||
    'https://welcomehub.app'
  ).replace(/\/+$/, '');
  return `${appUrl}${LONG_LEAVE_APPROVALS_PATH}`;
}

/**
 * Dispatches In-App, Web Push, and Email notifications to configured roles (default: OIC)
 * whenever a volunteer submits a Long Leave request.
 * Errors are logged and isolated so they never fail the submission itself.
 */
export async function notifyLongLeaveSubmission(
  supabase: SupabaseClient<Database>,
  params: NotifyLongLeaveSubmissionParams,
): Promise<NotifyLongLeaveSubmissionResult> {
  const recipientRoles = params.recipientRoles.map((role) => role.trim()).filter(Boolean);
  if (recipientRoles.length === 0) {
    return { notificationId: null, pushCount: 0, emailCount: 0 };
  }

  const {
    requesterName,
    memberId,
    startDate,
    endDate,
    services,
    reason,
    excuseId,
    approvalId,
    createdBy,
    excludeEmails = [],
  } = params;

  const title = `Long Leave Request — ${requesterName}`;
  const reasonSnippet = reason?.trim()
    ? ` Reason: ${reason.trim().slice(0, 120)}${reason.trim().length > 120 ? '…' : ''}`
    : '';
  const message = `${requesterName} requested long leave from ${startDate} to ${endDate} (${services.join(', ')}).${reasonSnippet}`;

  let notificationId: string | null = null;
  let pushCount = 0;
  let emailCount = 0;

  // 1. In-App & Web Push Notifications
  try {
    const { data: createdNotificationId, error: broadcastError } = await supabase.rpc(
      'broadcast_app_notification',
      {
        p_title: title,
        p_message: message,
        p_target_type: 'role',
        p_target_role: recipientRoles[0],
        p_target_roles: recipientRoles,
        p_created_by: createdBy ?? undefined,
        p_target_url: LONG_LEAVE_APPROVALS_PATH,
      },
    );

    if (broadcastError) {
      console.error('[submit-service-excuse] Failed to broadcast long leave notification:', {
        excuseId,
        error: broadcastError.message,
      });
    } else if (createdNotificationId) {
      notificationId = createdNotificationId;

      const { data: recipients, error: recipientError } = await supabase
        .from('app_notification_recipients')
        .select('user_id')
        .eq('notification_id', createdNotificationId);

      if (recipientError) {
        console.error('[submit-service-excuse] Failed to fetch long leave push recipients:', {
          excuseId,
          error: recipientError.message,
        });
      }

      const recipientUserIds = recipients?.map((r) => r.user_id) ?? [];

      if (recipientUserIds.length > 0) {
        const { data: subscriptions } = await supabase
          .from('user_push_subscriptions')
          .select('id, user_id, endpoint, auth_key, p256dh_key')
          .in('user_id', recipientUserIds);

        if (subscriptions && subscriptions.length > 0) {
          const subscribedUserIds = Array.from(new Set(subscriptions.map((s) => s.user_id)));

          const { data: unreadRows } = await supabase
            .from('app_notification_recipients')
            .select('user_id')
            .in('user_id', subscribedUserIds)
            .eq('is_read', false);

          const unreadCountByUser = new Map<string, number>();
          unreadRows?.forEach((row) => {
            unreadCountByUser.set(row.user_id, (unreadCountByUser.get(row.user_id) ?? 0) + 1);
          });

          const subscriptionsToDelete = new Set<string>();

          const pushResults = await Promise.allSettled(
            subscriptions.map(async (sub) => {
              const unreadCount = unreadCountByUser.get(sub.user_id) ?? 1;
              const result = await sendWebPushNotification({
                subscription: {
                  id: sub.id,
                  endpoint: sub.endpoint,
                  keys: {
                    auth: sub.auth_key,
                    p256dh: sub.p256dh_key,
                  },
                },
                payload: {
                  title,
                  body: message,
                  url: LONG_LEAVE_APPROVALS_PATH,
                  unreadCount,
                },
                recipientId: sub.user_id,
                targetType: 'role',
              });

              if (!result.ok) {
                if (result.isExpiredSubscription) {
                  subscriptionsToDelete.add(sub.id);
                } else {
                  console.error(
                    `[submit-service-excuse] Failed to send web push to ${sub.user_id}:`,
                    result.error,
                  );
                }
              }
              return result.ok;
            }),
          );

          pushCount = pushResults.filter((r) => r.status === 'fulfilled' && r.value).length;

          if (subscriptionsToDelete.size > 0) {
            const { error: deleteError } = await supabase
              .from('user_push_subscriptions')
              .delete()
              .in('id', Array.from(subscriptionsToDelete));

            if (deleteError) {
              console.error(
                '[submit-service-excuse] Failed to remove expired push subscriptions:',
                deleteError,
              );
            }
          }
        }
      }
    }
  } catch (pushErr) {
    console.error('[submit-service-excuse] Unexpected error sending long leave push/in-app:', {
      excuseId,
      error: pushErr instanceof Error ? pushErr.message : String(pushErr),
    });
  }

  // 2. Email Notifications
  try {
    const excludedSet = new Set(
      excludeEmails.map((email) => email.trim().toLowerCase()).filter(Boolean),
    );
    const resolvedEmails = await resolveRoleEmails(supabase, recipientRoles);
    const targetEmails = resolvedEmails.filter((email) => !excludedSet.has(email.toLowerCase()));

    if (targetEmails.length > 0) {
      const approvalsUrl = buildApprovalsAbsoluteUrl();
      const emailTemplate = buildLongLeaveNotificationEmail({
        requesterName,
        memberId,
        startDate,
        endDate,
        services,
        reason,
        approvalsUrl,
      });

      const queueInputs: EnqueueEmailInput[] = targetEmails.map((recipient) => ({
        recipient,
        category: 'approval',
        event_type: 'email_notification',
        template_slug: EMAIL_TEMPLATE_SLUGS.LONG_LEAVE_REQUEST_NOTIFICATION,
        subject: emailTemplate.subject,
        html: emailTemplate.html,
        text: emailTemplate.text,
        metadata: {
          target_type: 'long-leave-request',
          excuse_id: excuseId,
          approval_id: approvalId ?? undefined,
          requester_name: requesterName,
          member_id: memberId,
          start_date: startDate,
          end_date: endDate,
          services,
          services_text: services.join(', '),
          reason: reason?.trim() || 'Not specified',
          action_url: approvalsUrl,
          action_text: 'Review in Approvals',
        },
      }));

      const batchResult = await enqueueEmailNotificationsBatch(supabase, queueInputs, {
        concurrency: 10,
      });
      emailCount = batchResult.successfulCount;

      if (batchResult.successfulCount > 0) {
        await triggerEmailProcessor(supabase);
      }
    }
  } catch (emailErr) {
    console.error('[submit-service-excuse] Unexpected error sending long leave emails:', {
      excuseId,
      error: emailErr instanceof Error ? emailErr.message : String(emailErr),
    });
  }

  return { notificationId, pushCount, emailCount };
}
