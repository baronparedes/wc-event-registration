import { assertEquals } from '@std/assert';

import { handleIssueAppAuthCode } from '../handler.ts';

const TEST_ORIGIN = 'https://hub.example.com';
const VALID_REDIRECT = 'https://ccfminercompanion.upskillsolution.app/auth/welcome-hub/callback';

async function withFunctionEnv(run: () => Promise<void>) {
  const envNames = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'ALLOWED_ORIGINS'];
  const previousValues = new Map(envNames.map((name) => [name, Deno.env.get(name)]));
  Deno.env.set('SUPABASE_URL', 'https://example.supabase.co');
  Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'test-service-role-key');
  Deno.env.set('ALLOWED_ORIGINS', TEST_ORIGIN);

  try {
    await run();
  } finally {
    for (const [name, value] of previousValues) {
      if (value === undefined) Deno.env.delete(name);
      else Deno.env.set(name, value);
    }
  }
}

function buildRequest(body: unknown, authenticated = true) {
  const headers = new Headers({
    origin: TEST_ORIGIN,
    'content-type': 'application/json',
  });
  if (authenticated) {
    headers.set('authorization', 'Bearer member-jwt');
  }
  return new Request('https://example.functions/issue-app-auth-code', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
}

function mockFetch(options: { appActive?: boolean; alreadyLinked?: boolean }) {
  const originalFetch = globalThis.fetch;
  const authUserId = crypto.randomUUID();
  const memberUuid = crypto.randomUUID();
  let insertedCodePayload: Record<string, unknown> | null = null;
  let linkRpcCalled = false;

  globalThis.fetch = (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input.toString());

    if (url.pathname === '/auth/v1/user') {
      return Promise.resolve(Response.json({ id: authUserId }));
    }

    if (url.pathname === '/rest/v1/connected_apps') {
      return Promise.resolve(
        Response.json({
          slug: 'miner-companion',
          name: 'Miner Companion',
          description: 'Miner portal',
          icon_url: null,
          launch_url: 'https://ccfminercompanion.upskillsolution.app',
          redirect_urls: [VALID_REDIRECT],
          allowed_roles: ['miner'],
          webhook_url: null,
          webhook_secret_vault_name: null,
          is_active: options.appActive ?? true,
        }),
      );
    }

    if (url.pathname === '/rest/v1/app_user_links') {
      return Promise.resolve(
        Response.json(options.alreadyLinked ? { first_linked_at: '2026-12-10T00:00:00Z' } : null),
      );
    }

    if (url.pathname === '/rest/v1/rpc/link_member_auth_user') {
      linkRpcCalled = true;
      return Promise.resolve(Response.json(memberUuid));
    }

    if (url.pathname === '/rest/v1/app_auth_codes') {
      insertedCodePayload = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      return Promise.resolve(new Response(null, { status: 201 }));
    }

    if (url.pathname === '/rest/v1/app_access_events') {
      return Promise.resolve(new Response(null, { status: 201 }));
    }

    return Promise.resolve(new Response(`Unexpected request: ${url.pathname}`, { status: 500 }));
  };

  return {
    authUserId,
    getInsertedCodePayload: () => insertedCodePayload,
    wasLinkRpcCalled: () => linkRpcCalled,
    restore: () => {
      globalThis.fetch = originalFetch;
    },
  };
}

Deno.test('issue-app-auth-code rejects unauthenticated requests with 401', async () => {
  await withFunctionEnv(async () => {
    const res = await handleIssueAppAuthCode(
      buildRequest({ app_slug: 'miner-companion', redirect_uri: VALID_REDIRECT }, false),
    );
    assertEquals(res.status, 401);
  });
});

Deno.test('issue-app-auth-code rejects unregistered redirect_uri and disabled app', async () => {
  await withFunctionEnv(async () => {
    const activeMock = mockFetch({ appActive: true });
    try {
      const badRedirect = await handleIssueAppAuthCode(
        buildRequest({
          app_slug: 'miner-companion',
          redirect_uri: 'https://attacker.example/callback',
        }),
      );
      assertEquals(badRedirect.status, 400);
      assertEquals(badRedirect.headers.get('cache-control'), 'no-store');
    } finally {
      activeMock.restore();
    }

    const disabledMock = mockFetch({ appActive: false });
    try {
      const disabledRes = await handleIssueAppAuthCode(
        buildRequest({
          app_slug: 'miner-companion',
          redirect_uri: VALID_REDIRECT,
        }),
      );
      assertEquals(disabledRes.status, 400);
    } finally {
      disabledMock.restore();
    }
  });
});

Deno.test(
  'issue-app-auth-code inspect action returns app info and link status without issuing code',
  async () => {
    await withFunctionEnv(async () => {
      const fetchMock = mockFetch({ alreadyLinked: true });
      try {
        const res = await handleIssueAppAuthCode(
          buildRequest({
            app_slug: 'miner-companion',
            redirect_uri: VALID_REDIRECT,
            action: 'inspect',
          }),
        );
        assertEquals(res.status, 200);
        const body = (await res.json()) as {
          version: string;
          already_linked: boolean;
          app: { slug: string; name: string };
        };
        assertEquals(body.version, 'v1');
        assertEquals(body.already_linked, true);
        assertEquals(body.app.slug, 'miner-companion');
        assertEquals(fetchMock.getInsertedCodePayload(), null);
      } finally {
        fetchMock.restore();
      }
    });
  },
);

Deno.test(
  'issue-app-auth-code stores hashed code, links member auth_user_id, and returns plaintext code',
  async () => {
    await withFunctionEnv(async () => {
      const fetchMock = mockFetch({});
      try {
        const res = await handleIssueAppAuthCode(
          buildRequest({
            app_slug: 'miner-companion',
            redirect_uri: VALID_REDIRECT,
            action: 'issue',
          }),
        );
        assertEquals(res.status, 200);
        assertEquals(res.headers.get('cache-control'), 'no-store');
        const body = (await res.json()) as {
          version: string;
          code: string;
          expires_in_seconds: number;
        };
        assertEquals(body.version, 'v1');
        assertEquals(body.expires_in_seconds, 60);
        assertEquals(body.code.length >= 40, true);
        assertEquals(fetchMock.wasLinkRpcCalled(), true);

        const stored = fetchMock.getInsertedCodePayload();
        assertEquals(stored?.app_slug, 'miner-companion');
        assertEquals(stored?.auth_user_id, fetchMock.authUserId);
        assertEquals(stored?.redirect_uri, VALID_REDIRECT);
        // Plaintext code is never stored in DB
        assertEquals(stored?.code_hash !== body.code, true);
      } finally {
        fetchMock.restore();
      }
    });
  },
);

Deno.test(
  'issue-app-auth-code connect action silently issues code when user is already linked',
  async () => {
    await withFunctionEnv(async () => {
      const fetchMock = mockFetch({ alreadyLinked: true });
      try {
        const res = await handleIssueAppAuthCode(
          buildRequest({
            app_slug: 'miner-companion',
            redirect_uri: VALID_REDIRECT,
            action: 'connect',
          }),
        );
        assertEquals(res.status, 200);
        const body = (await res.json()) as {
          already_linked: boolean;
          code?: string;
          expires_in_seconds?: number;
        };
        assertEquals(body.already_linked, true);
        assertEquals(typeof body.code, 'string');
        assertEquals(body.expires_in_seconds, 60);
      } finally {
        fetchMock.restore();
      }
    });
  },
);
