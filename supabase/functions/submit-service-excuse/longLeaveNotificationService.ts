import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database } from '../_shared/database.types.ts';
import {
  type EnqueueEmailInput,
  enqueueEmailNotificationsBatch,
  triggerEmailProcessor,
} from '../_shared/emailQueue.ts';
import { escapeHtml } from '../_shared/emailTemplate.ts';
import { renderBaseEmailLayout } from '../_shared/emailTemplates/base.ts';
import { sendWebPushNotification } from '../_shared/push.ts';
import { resolveRoleEmails } from '../_shared/roleEmails.ts';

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

export function buildLongLeaveNotificationEmail(params: {
  requesterName: string;
  memberId: string;
  startDate: string;
  endDate: string;
  services: string[];
  reason?: string | null;
  approvalsUrl: string;
}): { subject: string; html: string; text: string } {
  const { requesterName, memberId, startDate, endDate, services, reason, approvalsUrl } = params;

  const subject = `Long Leave Request - ${requesterName}`;
  const heading = 'New Long Leave Request';
  const description = 'A volunteer has submitted a long leave request that is now pending review:';

  const details: Array<{ label: string; value: string }> = [
    { label: 'Volunteer', value: `${requesterName} (${memberId})` },
    { label: 'Duration', value: `${startDate} to ${endDate}` },
    { label: 'Services', value: services.join(', ') },
  ];
  if (reason?.trim()) {
    details.push({ label: 'Reason', value: reason.trim() });
  }

  const detailsHtml = details
    .map(
      (item) => `
      <div style="margin: 0 0 8px 0; font-size: 0.95em;">
        <span style="color: #71717a; font-weight: 600;">${escapeHtml(item.label)}:</span>
        <strong style="color: #0f172a; margin-left: 6px;">${escapeHtml(item.value)}</strong>
      </div>
    `,
    )
    .join('');

  const bodyHtml = `
    <table width="100%" border="0" cellPadding="0" cellSpacing="0" role="presentation" style="margin-top:0;margin-right:0;margin-bottom:12px;margin-left:0;padding-top:0;padding-right:24px;padding-bottom:0;padding-left:24px;box-sizing:border-box">
      <tbody>
        <tr style="margin:0;padding:0">
          <td data-id="__react-email-column" style="margin:0;padding:16px 20px;background-color:#f4f4f5;border-radius:6px">
            <div style="margin:0;padding:0;font-size:0.85em;color:#71717a;text-transform:uppercase;letter-spacing:0.05em;font-weight:700;margin-bottom:8px">
              <p style="margin:0;padding:0">Leave Notice</p>
            </div>
            <p style="margin:0;padding:0;font-size:0.95em;line-height:160%;color:#18181b">${escapeHtml(description)}</p>
          </td>
        </tr>
      </tbody>
    </table>
    <table width="100%" border="0" cellPadding="0" cellSpacing="0" role="presentation" style="margin-top:0;margin-right:0;margin-bottom:12px;margin-left:0;padding-top:0;padding-right:24px;padding-bottom:0;padding-left:24px;box-sizing:border-box">
      <tbody>
        <tr style="margin:0;padding:0">
          <td data-id="__react-email-column" style="margin:0;padding:16px 20px;background-color:#f4f4f5;border-radius:6px">
            <div style="margin:0;padding:0;font-size:0.85em;color:#71717a;text-transform:uppercase;letter-spacing:0.05em;font-weight:700;margin-bottom:8px">
              <p style="margin:0;padding:0">Request Details</p>
            </div>
            <div style="margin:0;padding:0;line-height:160%;">
              ${detailsHtml}
            </div>
          </td>
        </tr>
      </tbody>
    </table>
  `;

  const html = renderBaseEmailLayout({
    title: subject,
    preheader: `${requesterName} requested long leave (${startDate} to ${endDate})`,
    heading,
    subtitle: `${requesterName} (${memberId})`,
    headingColor: '#0f172a',
    bodyHtml,
    ctaButton: {
      label: 'Review in Approvals',
      url: approvalsUrl,
    },
    footerNotice:
      "You're receiving this message because your role is subscribed to long leave alerts.",
  });

  const detailsText = details.map((d) => `${d.label}: ${d.value}`).join('\n');
  const text = `${heading}\n\n${description}\n\n${detailsText}\n\nReview in Approvals: ${approvalsUrl}\n\n---\nWelcome Hub`;

  return { subject, html, text };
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
        template_slug: 'long-leave-request-notification',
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
          reason: reason ?? undefined,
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
