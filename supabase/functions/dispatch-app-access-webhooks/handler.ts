import { z } from 'zod';

import {
  type ConnectedAppDbClient,
  type ConnectedAppRow,
  MAX_WEBHOOK_DELIVERY_ATTEMPTS,
  buildWebhookSignatureHeader,
  noStoreErrorResponse,
  noStoreJsonResponse,
  recordAppAccessEvent,
} from '../_shared/connectedApps.ts';
import { HTTP_STATUS, RATE_LIMIT_PRESETS } from '../_shared/constants.ts';
import type { Json } from '../_shared/database.types.ts';
import { useEdgeHook } from '../_shared/edge.ts';

const WEBHOOK_BATCH_SIZE = 10;
const WEBHOOK_TIMEOUT_MS = 10_000;

const webhookMessageSchema = z.object({
  event_id: z.string().min(1),
  event: z.literal('access.revoked'),
  app: z.string().min(1),
  auth_user_id: z.string().uuid(),
  user_id: z.string().uuid().nullable().optional(),
  reason: z.string().min(1),
  occurred_at: z.string().min(1),
});

interface QueueRow {
  msg_id: number;
  read_ct: number;
  message: unknown;
}

async function deliverSingleWebhook(
  db: ConnectedAppDbClient,
  row: QueueRow,
  requestId: string,
): Promise<'delivered' | 'retried' | 'dlq' | 'skipped'> {
  const parsed = webhookMessageSchema.safeParse(row.message);
  if (!parsed.success) {
    await db.rpc('move_app_access_webhook_to_dlq', {
      message_id: row.msg_id,
      payload: (row.message ?? {}) as Json,
      failure_reason: 'Malformed webhook message payload',
    });
    return 'dlq';
  }

  const msg = parsed.data;

  const { data: appData, error: appError } = await db
    .from('connected_apps')
    .select('slug, webhook_url, webhook_secret_vault_name')
    .eq('slug', msg.app)
    .maybeSingle();

  if (appError || !appData) {
    await db.rpc('archive_app_access_webhook', { message_id: row.msg_id });
    return 'skipped';
  }

  const app = appData as Pick<
    ConnectedAppRow,
    'slug' | 'webhook_url' | 'webhook_secret_vault_name'
  >;
  const webhookUrl = app.webhook_url?.trim();
  if (!webhookUrl) {
    await db.rpc('archive_app_access_webhook', { message_id: row.msg_id });
    return 'skipped';
  }

  const { data: secretData } = await db.rpc('get_connected_app_webhook_secret', {
    p_app_slug: msg.app,
  });
  const envFallbackKey = `CONNECTED_APP_WEBHOOK_SECRET_${msg.app.toUpperCase().replace(/-/g, '_')}`;
  const signingSecret =
    (typeof secretData === 'string' && secretData.trim()) ||
    Deno.env.get(envFallbackKey)?.trim() ||
    null;

  const outboundBody = JSON.stringify({
    event: msg.event,
    app: msg.app,
    auth_user_id: msg.auth_user_id,
    reason: msg.reason,
    occurred_at: msg.occurred_at,
  });

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'x-welcome-hub-event-id': msg.event_id,
  };

  if (signingSecret) {
    const timestampSeconds = Math.floor(Date.now() / 1000);
    headers['x-welcome-hub-signature'] = await buildWebhookSignatureHeader(
      signingSecret,
      timestampSeconds,
      outboundBody,
    );
  }

  let deliveryError: string | null = null;
  let statusCode: number | null = null;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), WEBHOOK_TIMEOUT_MS);

  try {
    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers,
      body: outboundBody,
      signal: controller.signal,
    });
    statusCode = response.status;
    if (!response.ok) {
      deliveryError = `HTTP ${response.status}`;
    }
  } catch (err) {
    deliveryError = err instanceof Error ? err.message : 'Network error';
  } finally {
    clearTimeout(timeoutId);
  }

  if (!deliveryError) {
    await db.rpc('archive_app_access_webhook', { message_id: row.msg_id });
    await recordAppAccessEvent(db, {
      appSlug: msg.app,
      authUserId: msg.auth_user_id,
      userId: msg.user_id ?? null,
      event: 'webhook_sent',
      result: 'delivered',
      reason: msg.reason,
      requestId,
      metadata: {
        event_id: msg.event_id,
        status_code: statusCode,
        attempt: row.read_ct,
      },
    });
    return 'delivered';
  }

  await recordAppAccessEvent(db, {
    appSlug: msg.app,
    authUserId: msg.auth_user_id,
    userId: msg.user_id ?? null,
    event: 'webhook_failed',
    result: 'failed',
    reason: msg.reason,
    requestId,
    metadata: {
      event_id: msg.event_id,
      status_code: statusCode,
      error: deliveryError,
      attempt: row.read_ct,
    },
  });

  if (row.read_ct >= MAX_WEBHOOK_DELIVERY_ATTEMPTS) {
    await db.rpc('move_app_access_webhook_to_dlq', {
      message_id: row.msg_id,
      payload: (row.message ?? {}) as Json,
      failure_reason: deliveryError,
    });
    return 'dlq';
  }

  return 'retried';
}

export async function handleDispatchAppAccessWebhooks(req: Request): Promise<Response> {
  const hook = await useEdgeHook({
    req,
    functionName: 'dispatch-app-access-webhooks',
    method: 'POST',
    allowMissingOrigin: true,
    requireAdmin: true,
    allowServiceRole: true,
    allowCronRole: true,
    requiredPermission: 'canManageAppAccess',
    rateLimit: {
      scope: 'dispatch-app-access-webhooks',
      windowMs: RATE_LIMIT_PRESETS.cron.dispatchAppAccessWebhooks.windowMs,
      maxHits: RATE_LIMIT_PRESETS.cron.dispatchAppAccessWebhooks.maxHits,
    },
  });

  if (!hook.valid) {
    return hook.response;
  }

  const { client, corsHeaders, requestId } = hook;
  const db = client;

  const summary = {
    delivered: 0,
    retried: 0,
    dlq: 0,
    skipped: 0,
  };

  try {
    const { data, error } = await db.rpc('pop_app_access_webhooks', {
      batch_size: WEBHOOK_BATCH_SIZE,
    });

    if (error) {
      console.error('[dispatch-app-access-webhooks] Failed to pop queue:', error);
      return noStoreErrorResponse(
        corsHeaders,
        HTTP_STATUS.internalServerError,
        'Failed to read webhook queue',
      );
    }

    const messages = Array.isArray(data) ? (data as QueueRow[]) : [];
    for (const msg of messages) {
      const outcome = await deliverSingleWebhook(db, msg, requestId);
      summary[outcome] += 1;
    }

    return noStoreJsonResponse(corsHeaders, {
      processed: messages.length,
      ...summary,
    });
  } catch (error) {
    console.error('[dispatch-app-access-webhooks] Unexpected error:', error);
    return noStoreErrorResponse(
      corsHeaders,
      HTTP_STATUS.internalServerError,
      'Internal server error',
    );
  }
}
