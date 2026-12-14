import { assertEquals } from '@std/assert';

import { handleAppAccessCheck } from '../handler.ts';

const VALID_KEY = 'wh_app_local_dev_miner_companion_key_do_not_use_in_prod';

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
  return new Request('https://example.functions/app-access-check', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
}

function mockFetch(options: {
  keyValid?: boolean;
  linked?: boolean;
  resolvedPayload?: Record<string, unknown>;
}) {
  const originalFetch = globalThis.fetch;
  let resolveCalled = false;

  globalThis.fetch = (input) => {
    const url = new URL(input instanceof Request ? input.url : input.toString());

    if (url.pathname === '/rest/v1/rpc/check_and_increment_rate_limit') {
      return Promise.resolve(
        Response.json([{ allowed: true, remaining: 299, retry_after_seconds: 1 }]),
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
          redirect_urls: [],
          allowed_roles: ['miner'],
          webhook_url: null,
          webhook_secret_vault_name: null,
          is_active: true,
        }),
      );
    }

    if (url.pathname === '/rest/v1/app_user_links') {
      return Promise.resolve(
        Response.json(options.linked ? { first_linked_at: '2026-12-10T00:00:00Z' } : null),
      );
    }

    if (url.pathname === '/rest/v1/rpc/resolve_app_access') {
      resolveCalled = true;
      return Promise.resolve(Response.json(options.resolvedPayload));
    }

    if (url.pathname === '/rest/v1/app_access_events') {
      return Promise.resolve(new Response(null, { status: 201 }));
    }

    return Promise.resolve(new Response(`Unexpected request: ${url.pathname}`, { status: 500 }));
  };

  return {
    wasResolveCalled: () => resolveCalled,
    restore: () => {
      globalThis.fetch = originalFetch;
    },
  };
}

Deno.test('app-access-check rejects invalid x-app-key with 401', async () => {
  await withFunctionEnv(async () => {
    const fetchMock = mockFetch({ keyValid: false });
    try {
      const res = await handleAppAccessCheck(
        buildRequest({ auth_user_id: crypto.randomUUID() }, 'invalid-key'),
      );
      assertEquals(res.status, 401);
      assertEquals(res.headers.get('cache-control'), 'no-store');
    } finally {
      fetchMock.restore();
    }
  });
});

Deno.test(
  'app-access-check returns not_granted for unlinked user without leaking profile data',
  async () => {
    await withFunctionEnv(async () => {
      const authUserId = crypto.randomUUID();
      const fetchMock = mockFetch({ linked: false });
      try {
        const res = await handleAppAccessCheck(
          buildRequest({ auth_user_id: authUserId }, VALID_KEY),
        );
        assertEquals(res.status, 200);
        assertEquals(res.headers.get('cache-control'), 'no-store');
        assertEquals(fetchMock.wasResolveCalled(), false);
        const body = (await res.json()) as {
          access: { enabled: boolean };
          reason: string;
          email: string | null;
          member_id: string | null;
          cache_ttl_seconds: number;
        };
        assertEquals(body.access.enabled, false);
        assertEquals(body.reason, 'not_granted');
        assertEquals(body.email, null);
        assertEquals(body.member_id, null);
        assertEquals(body.cache_ttl_seconds, 0);
      } finally {
        fetchMock.restore();
      }
    });
  },
);

Deno.test('app-access-check returns live access decision for linked user', async () => {
  await withFunctionEnv(async () => {
    const authUserId = crypto.randomUUID();
    const fetchMock = mockFetch({
      linked: true,
      resolvedPayload: {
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
    });
    try {
      const res = await handleAppAccessCheck(buildRequest({ auth_user_id: authUserId }, VALID_KEY));
      assertEquals(res.status, 200);
      assertEquals(fetchMock.wasResolveCalled(), true);
      const body = (await res.json()) as {
        version: string;
        access: { enabled: boolean; roles: string[] };
        cache_ttl_seconds: number;
      };
      assertEquals(body.version, 'v1');
      assertEquals(body.access.enabled, true);
      assertEquals(body.access.roles, ['miner']);
      assertEquals(body.cache_ttl_seconds, 300);
    } finally {
      fetchMock.restore();
    }
  });
});
