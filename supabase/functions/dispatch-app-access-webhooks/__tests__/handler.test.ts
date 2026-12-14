import { assertEquals, assertMatch } from '@std/assert';

import { handleDispatchAppAccessWebhooks } from '../handler.ts';

const TEST_CRON_KEY = 'test-cron-secret-key';
const WEBHOOK_URL = 'https://partner.example.test/webhooks/welcome-hub';

async function withFunctionEnv(run: () => Promise<void>) {
  const envNames = [
    'SUPABASE_URL',
    'SUPABASE_SERVICE_ROLE_KEY',
    'ALLOWED_ORIGINS',
    'CRON_ROLE_KEY',
  ];
  const previousValues = new Map(envNames.map((name) => [name, Deno.env.get(name)]));
  Deno.env.set('SUPABASE_URL', 'https://example.supabase.co');
  Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'test-service-role-key');
  Deno.env.set('ALLOWED_ORIGINS', 'https://hub.example.com');
  Deno.env.set('CRON_ROLE_KEY', TEST_CRON_KEY);

  try {
    await run();
  } finally {
    for (const [name, value] of previousValues) {
      if (value === undefined) Deno.env.delete(name);
      else Deno.env.set(name, value);
    }
  }
}

function buildRequest(cronKey?: string) {
  const headers = new Headers({ 'content-type': 'application/json' });
  if (cronKey !== undefined) {
    headers.set('x-cron-key', cronKey);
  }
  return new Request('https://example.functions/dispatch-app-access-webhooks', {
    method: 'POST',
    headers,
    body: '{}',
  });
}

function mockFetch(options: {
  queueMessages: Array<{ msg_id: number; read_ct: number; message: unknown }>;
  webhookStatus?: number;
}) {
  const originalFetch = globalThis.fetch;
  const archivedIds: number[] = [];
  const dlqIds: number[] = [];
  const deliveredHeaders: Array<{ signature: string | null; eventId: string | null }> = [];

  globalThis.fetch = (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input.toString());

    if (url.hostname === 'partner.example.test' && url.pathname === '/webhooks/welcome-hub') {
      const headers = new Headers(init?.headers);
      deliveredHeaders.push({
        signature: headers.get('x-welcome-hub-signature'),
        eventId: headers.get('x-welcome-hub-event-id'),
      });
      const status = options.webhookStatus ?? 200;
      return Promise.resolve(new Response(status === 200 ? 'ok' : 'fail', { status }));
    }

    if (url.pathname === '/rest/v1/rpc/pop_app_access_webhooks') {
      return Promise.resolve(Response.json(options.queueMessages));
    }

    if (url.pathname === '/rest/v1/connected_apps') {
      return Promise.resolve(
        Response.json({
          slug: 'miner-companion',
          webhook_url: WEBHOOK_URL,
          webhook_secret_vault_name: 'webhook_secret_miner',
        }),
      );
    }

    if (url.pathname === '/rest/v1/rpc/get_connected_app_webhook_secret') {
      return Promise.resolve(Response.json('super-secret-hmac-key'));
    }

    if (url.pathname === '/rest/v1/rpc/archive_app_access_webhook') {
      const body = JSON.parse(String(init?.body ?? '{}')) as { message_id: number };
      archivedIds.push(body.message_id);
      return Promise.resolve(Response.json(true));
    }

    if (url.pathname === '/rest/v1/rpc/move_app_access_webhook_to_dlq') {
      const body = JSON.parse(String(init?.body ?? '{}')) as { message_id: number };
      dlqIds.push(body.message_id);
      return Promise.resolve(Response.json(true));
    }

    if (url.pathname === '/rest/v1/app_access_events') {
      return Promise.resolve(new Response(null, { status: 201 }));
    }

    return Promise.resolve(new Response(`Unexpected request: ${url.pathname}`, { status: 500 }));
  };

  return {
    archivedIds,
    dlqIds,
    deliveredHeaders,
    restore: () => {
      globalThis.fetch = originalFetch;
    },
  };
}

Deno.test('dispatch-app-access-webhooks rejects requests without valid X-Cron-Key', async () => {
  await withFunctionEnv(async () => {
    const res = await handleDispatchAppAccessWebhooks(buildRequest('wrong-key'));
    assertEquals(res.status, 401);
  });
});

Deno.test(
  'dispatch-app-access-webhooks signs and delivers webhook, then archives message',
  async () => {
    await withFunctionEnv(async () => {
      const eventId = crypto.randomUUID();
      const fetchMock = mockFetch({
        queueMessages: [
          {
            msg_id: 101,
            read_ct: 1,
            message: {
              event_id: eventId,
              event: 'access.revoked',
              app: 'miner-companion',
              auth_user_id: crypto.randomUUID(),
              user_id: crypto.randomUUID(),
              reason: 'not_granted',
              occurred_at: '2026-12-14T07:00:00Z',
            },
          },
        ],
        webhookStatus: 200,
      });
      try {
        const res = await handleDispatchAppAccessWebhooks(buildRequest(TEST_CRON_KEY));
        assertEquals(res.status, 200);
        assertEquals(await res.json(), {
          processed: 1,
          delivered: 1,
          retried: 0,
          dlq: 0,
          skipped: 0,
        });
        assertEquals(fetchMock.archivedIds, [101]);
        assertEquals(fetchMock.deliveredHeaders[0].eventId, eventId);
        assertMatch(fetchMock.deliveredHeaders[0].signature ?? '', /^t=\d+,v1=[0-9a-f]{64}$/);
      } finally {
        fetchMock.restore();
      }
    });
  },
);

Deno.test(
  'dispatch-app-access-webhooks retries on failure and moves to DLQ after max attempts',
  async () => {
    await withFunctionEnv(async () => {
      const fetchMock = mockFetch({
        queueMessages: [
          {
            msg_id: 201,
            read_ct: 2,
            message: {
              event_id: crypto.randomUUID(),
              event: 'access.revoked',
              app: 'miner-companion',
              auth_user_id: crypto.randomUUID(),
              reason: 'expired',
              occurred_at: '2026-12-14T07:00:00Z',
            },
          },
          {
            msg_id: 202,
            read_ct: 5,
            message: {
              event_id: crypto.randomUUID(),
              event: 'access.revoked',
              app: 'miner-companion',
              auth_user_id: crypto.randomUUID(),
              reason: 'inactive_member',
              occurred_at: '2026-12-14T07:00:00Z',
            },
          },
        ],
        webhookStatus: 500,
      });
      try {
        const res = await handleDispatchAppAccessWebhooks(buildRequest(TEST_CRON_KEY));
        assertEquals(res.status, 200);
        assertEquals(await res.json(), {
          processed: 2,
          delivered: 0,
          retried: 1,
          dlq: 1,
          skipped: 0,
        });
        assertEquals(fetchMock.archivedIds, []);
        assertEquals(fetchMock.dlqIds, [202]);
      } finally {
        fetchMock.restore();
      }
    });
  },
);
