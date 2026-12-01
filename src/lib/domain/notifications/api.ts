import { createEdgeFunctionCaller, supabase } from '@/lib/infrastructure';

import type {
  AppNotificationRecipient,
  BroadcastAudienceStats,
  BroadcastDashboardStats,
  DispatchSundayRemindersPayload,
  DispatchSundayRemindersResponse,
  GenerateBroadcastDraftPayload,
  GenerateBroadcastDraftResponse,
  ManagePushSubscriptionPayload,
  SendAppNotificationPayload,
  SendAppNotificationResponse,
  SundaySchedulePreview,
} from './types';

const callSendAppNotification = createEdgeFunctionCaller<
  SendAppNotificationPayload,
  SendAppNotificationResponse
>('send-app-notification');

const callGenerateBroadcastDraft = createEdgeFunctionCaller<
  GenerateBroadcastDraftPayload,
  GenerateBroadcastDraftResponse
>('generate-broadcast-draft');

const callManagePushSubscription = createEdgeFunctionCaller<
  ManagePushSubscriptionPayload,
  { success: boolean }
>('manage-push-subscription');

const callTriggerEmailWorker = createEdgeFunctionCaller<
  Record<string, never>,
  { success: boolean; processed: number }
>('cron-process-email-queue');

const callTriggerPushWorker = createEdgeFunctionCaller<
  Record<string, never>,
  { success: boolean; processed: number }
>('cron-process-push-reminders');

export async function sendAppNotification(
  payload: SendAppNotificationPayload,
): Promise<SendAppNotificationResponse> {
  const data = await callSendAppNotification(payload);

  if (!data || !data.success) {
    throw new Error('Failed to send broadcast notification');
  }

  // Trigger background workers immediately to drain the queue without waiting for cron
  if (payload.channels?.includes('email')) {
    callTriggerEmailWorker({}).catch((workerError) => {
      console.warn('[sendAppNotification] Email worker trigger warning:', workerError);
    });
  }

  return data;
}

export async function getBroadcastAudienceStats(params: {
  targetType: 'all' | 'role' | 'user' | 'event';
  targetRoles?: string[] | null;
  targetUserId?: string | null;
  targetEventId?: string | null;
}): Promise<BroadcastAudienceStats> {
  const { data, error } = await supabase.rpc('get_broadcast_audience_stats', {
    p_target_type: params.targetType,
    p_target_roles:
      params.targetRoles && params.targetRoles.length > 0 ? params.targetRoles : undefined,
    p_user_id: params.targetUserId || undefined,
    p_event_id: params.targetEventId || undefined,
  });

  if (error) {
    throw new Error(`Failed to fetch audience statistics: ${error.message}`);
  }

  return (
    (data as unknown as BroadcastAudienceStats) || {
      total_recipients: 0,
      email_recipients_count: 0,
      push_recipients_count: 0,
      registered_members_count: 0,
      public_registrants_count: 0,
    }
  );
}

export async function managePushSubscription(
  payload: ManagePushSubscriptionPayload,
): Promise<{ success: boolean }> {
  const data = await callManagePushSubscription(payload);

  if (!data?.success) {
    throw new Error('Failed to manage push subscription');
  }

  return data;
}

export async function fetchUserNotifications(): Promise<AppNotificationRecipient[]> {
  const { data: session } = await supabase.auth.getSession();
  if (!session?.session?.user) return [];

  const { data, error } = await supabase
    .from('app_notification_recipients')
    .select(
      `
      id,
      notification_id,
      is_read,
      read_at,
      created_at,
      notification:app_notifications (
        id,
        title,
        message,
        created_at,
        target_url
      )
    `,
    )
    .eq('user_id', session.session.user.id)
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) throw error;
  return ((data || []) as unknown as AppNotificationRecipient[]).filter((n) => n && n.notification);
}

export async function markNotificationAsRead(
  recipientId: string,
): Promise<AppNotificationRecipient> {
  const { data, error } = await supabase
    .from('app_notification_recipients')
    .update({ is_read: true, read_at: new Date().toISOString() })
    .eq('id', recipientId)
    .select()
    .single();

  if (error) throw error;
  return data as unknown as AppNotificationRecipient;
}

export async function markAllNotificationsAsRead(): Promise<void> {
  const { data: session } = await supabase.auth.getSession();
  if (!session?.session?.user) return;

  const { error } = await supabase
    .from('app_notification_recipients')
    .update({ is_read: true, read_at: new Date().toISOString() })
    .eq('user_id', session.session.user.id)
    .eq('is_read', false);

  if (error) throw error;
}

export async function getSundaySchedulePreview(
  targetSundayDate?: string,
): Promise<SundaySchedulePreview> {
  const { data, error } = await supabase.rpc('get_sunday_schedule_reminders_preview', {
    p_sunday_date: targetSundayDate || undefined,
  });

  if (error) {
    throw new Error(`Failed to fetch Sunday schedule preview: ${error.message}`);
  }

  const preview = data as unknown as SundaySchedulePreview;

  // If there are still items queued (e.g. from an asynchronous dispatch or page reload), trigger workers to drain the queue
  if (preview.email_delivery?.status === 'queued' || preview.push_delivery?.status === 'queued') {
    const drainPromises: Promise<unknown>[] = [];
    if (preview.email_delivery?.status === 'queued') {
      drainPromises.push(callTriggerEmailWorker({}));
    }
    if (preview.push_delivery?.status === 'queued') {
      drainPromises.push(callTriggerPushWorker({}));
    }
    Promise.allSettled(drainPromises).catch(() => {});
  }

  return preview;
}

export async function dispatchSundayReminders(
  payload: DispatchSundayRemindersPayload,
): Promise<DispatchSundayRemindersResponse> {
  const { data, error } = await supabase.rpc('dispatch_sunday_schedule_reminders', {
    p_target_date: payload.targetSundayDate || undefined,
    p_channels: payload.channels,
    p_force: payload.force ?? false,
  });

  if (error) {
    throw new Error(`Failed to dispatch Sunday schedule reminders: ${error.message}`);
  }

  // Trigger background workers immediately to drain the queue without waiting for cron
  try {
    const workerPromises: Promise<unknown>[] = [];
    if (payload.channels.includes('email')) {
      workerPromises.push(callTriggerEmailWorker({}));
    }
    if (payload.channels.includes('push')) {
      workerPromises.push(callTriggerPushWorker({}));
    }
    await Promise.allSettled(workerPromises);
  } catch (workerError) {
    console.warn('[dispatchSundayReminders] Worker trigger warning:', workerError);
  }

  return data as unknown as DispatchSundayRemindersResponse;
}

export async function fetchBroadcastDashboardStats(): Promise<BroadcastDashboardStats> {
  const { data, error } = await supabase.rpc('get_broadcast_dashboard_stats');
  if (error) throw error;
  return data as unknown as BroadcastDashboardStats;
}

export async function generateBroadcastDraft(
  payload: GenerateBroadcastDraftPayload,
): Promise<GenerateBroadcastDraftResponse> {
  const data = await callGenerateBroadcastDraft(payload);

  if (!data || !data.success) {
    throw new Error('Failed to generate broadcast draft');
  }

  return data;
}
