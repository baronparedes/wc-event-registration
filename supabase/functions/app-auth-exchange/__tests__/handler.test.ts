import { assertEquals } from '@std/assert';

import { handleAppAuthExchange } from '../handler.ts';

const VALID_REDIRECT = 'https://ccfminercompanion.upskillsolution.app/auth/welcome-hub/callback';
const VALID_KEY = 'wh_app_local_dev_miner_companion_key_do_not_use_in_prod';
const VALID_CODE = 'abcdefghijklmnopqrstuvwxyz1234567890ABCDEF';

async function withFunctionEnv(run: () => Promise<void>) {
  const envNames = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'ALLOWED_ORIGINS'];
  const previousValues = new Map(envNames.map((name) => [name, Deno.env.get(name)]));
  Deno.env.set('SUPABASE_URL', 'https://example.supabase.co');
  Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'test-service-role-key');
  Deno.env.set('ALLOWED_ORIGINS', 'https://hub.example.com');

  try {
    await run();
  } finally {
    for (const [name, value] of previousValues) {
      if (value === undefined) Deno.env.delete(name);
      else Deno.env.set(name, value);
    }
  }
}

function buildRequest(body: unknown, appKey?: string) {
  const headers = new Headers({ 'content-type': 'application/json' });
  if (appKey !== undefined) {
    headers.set('x-app-key', appKey);
  }
  // Server-to-server call: intentionally omits Origin header
  return new Request('https://example.functions/app-auth-exchange', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
}

function mockFetch(options: {
  keyValid?: boolean;
  rateLimited?: boolean;
  consumedAuthUserId?: string | null;
  resolvedPayload?: Record<string, unknown>;
}) {
  const originalFetch = globalThis.fetch;
  const authUserId =
    options.consumedAuthUserId !== undefined ? options.consumedAuthUserId : crypto.randomUUID();

  globalThis.fetch = (input) => {
    const url = new URL(input instanceof Request ? input.url : input.toString());

    if (url.pathname === '/rest/v1/rpc/check_and_increment_rate_limit') {
      return Promise.resolve(
        Response.json([
          {
            allowed: !options.rateLimited,
            remaining: options.rateLimited ? 0 : 119,
            retry_after_seconds: 30,
          },
        ]),
      );
    }

    if (url.pathname === '/rest/v1/connected_app_keys') {
      if (options.keyValid === false) {
        return Promise.resolve(Response.json(null));
      }
      return Promise.resolve(
        Response.json({
          id: '11111111-1111-4111-8111-111111111111',
          app_slug: 'miner-companion',
          key_prefix: 'wh_app_local_de',
          revoked_at: null,
        }),
      );
    }

    if (url.pathname === '/rest/v1/connected_apps') {
      return Promise.resolve(
        Response.json({
          slug: 'miner-companion',
          name: 'Miner Companion',
          description: '',
          icon_url: null,
          launch_url: null,
          redirect_urls: [VALID_REDIRECT],
          allowed_roles: ['miner'],
          webhook_url: null,
          webhook_secret_vault_name: null,
          is_active: true,
        }),
      );
    }

    if (url.pathname === '/rest/v1/rpc/consume_app_auth_code') {
      return Promise.resolve(Response.json(authUserId));
    }

    if (url.pathname === '/rest/v1/rpc/resolve_app_access') {
      return Promise.resolve(
        Response.json(
          options.resolvedPayload ?? {
            app: 'miner-companion',
            auth_user_id: authUserId,
            email: 'miner.enabled@example.test',
            email_verified: true,
            member_id: 'LOCAL-MINER-001',
            member_active: true,
            access: { enabled: true, roles: ['miner'], expires_at: null },
            reason: null,
            cache_ttl_seconds: 300,
            _user_id: crypto.randomUUID(),
          },
        ),
      );
    }

    if (url.pathname === '/rest/v1/app_access_events') {
      return Promise.resolve(new Response(null, { status: 201 }));
    }

    return Promise.resolve(new Response(`Unexpected request: ${url.pathname}`, { status: 500 }));
  };

  return {
    authUserId,
    restore: () => {
      globalThis.fetch = originalFetch;
    },
  };
}

Deno.test('app-auth-exchange rejects missing or invalid x-app-key with 401', async () => {
  await withFunctionEnv(async () => {
    const fetchMock = mockFetch({ keyValid: false });
    try {
      const missingKey = await handleAppAuthExchange(
        buildRequest({ code: VALID_CODE, redirect_uri: VALID_REDIRECT }),
      );
      assertEquals(missingKey.status, 401);
      assertEquals(missingKey.headers.get('cache-control'), 'no-store');

      const badKey = await handleAppAuthExchange(
        buildRequest({ code: VALID_CODE, redirect_uri: VALID_REDIRECT }, 'wrong-key'),
      );
      assertEquals(badKey.status, 401);
    } finally {
      fetchMock.restore();
    }
  });
});

Deno.test(
  'app-auth-exchange rejects replayed, expired, or mismatched redirect code with 401',
  async () => {
    await withFunctionEnv(async () => {
      const fetchMock = mockFetch({ consumedAuthUserId: null });
      try {
        const res = await handleAppAuthExchange(
          buildRequest({ code: VALID_CODE, redirect_uri: VALID_REDIRECT }, VALID_KEY),
        );
        assertEquals(res.status, 401);
        assertEquals(res.headers.get('cache-control'), 'no-store');
      } finally {
        fetchMock.restore();
      }
    });
  },
);

Deno.test('app-auth-exchange returns v1 access decision with Cache-Control: no-store', async () => {
  await withFunctionEnv(async () => {
    const fetchMock = mockFetch({});
    try {
      const res = await handleAppAuthExchange(
        buildRequest({ code: VALID_CODE, redirect_uri: VALID_REDIRECT }, VALID_KEY),
      );
      assertEquals(res.status, 200);
      assertEquals(res.headers.get('cache-control'), 'no-store');
      const body = (await res.json()) as Record<string, unknown>;
      assertEquals(body.version, 'v1');
      assertEquals(body.app, 'miner-companion');
      assertEquals(body.member_active, true);
      assertEquals(body.cache_ttl_seconds, 300);
      assertEquals('_user_id' in body, false);
      assertEquals(body.access, { enabled: true, roles: ['miner'], expires_at: null });
    } finally {
      fetchMock.restore();
    }
  });
});

Deno.test('app-auth-exchange enforces per-app-key rate limit with 429', async () => {
  await withFunctionEnv(async () => {
    const fetchMock = mockFetch({ rateLimited: true });
    try {
      const res = await handleAppAuthExchange(
        buildRequest({ code: VALID_CODE, redirect_uri: VALID_REDIRECT }, VALID_KEY),
      );
      assertEquals(res.status, 429);
      assertEquals(res.headers.get('retry-after'), '30');
    } finally {
      fetchMock.restore();
    }
  });
});
