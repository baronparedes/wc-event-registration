import { assertEquals } from '@std/assert';

import { handleManageConnectedApp } from '../handler.ts';

const TEST_ORIGIN = 'https://hub.example.com';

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

function buildRequest(body: unknown) {
  return new Request('https://example.functions/manage-connected-app', {
    method: 'POST',
    headers: {
      origin: TEST_ORIGIN,
      'content-type': 'application/json',
      authorization: 'Bearer admin-jwt',
    },
    body: JSON.stringify(body),
  });
}

function mockFetch(options: { hasPermission?: boolean; maxKeysReached?: boolean }) {
  const originalFetch = globalThis.fetch;
  const adminAuthId = crypto.randomUUID();

  globalThis.fetch = (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input.toString());

    if (url.pathname === '/auth/v1/user') {
      return Promise.resolve(Response.json({ id: adminAuthId }));
    }

    if (url.pathname === '/rest/v1/admins') {
      return Promise.resolve(Response.json({ id: crypto.randomUUID(), role: 'vmt' }));
    }

    if (url.pathname === '/rest/v1/admin_role_permissions') {
      return Promise.resolve(
        Response.json(
          options.hasPermission === false ? [] : [{ permission: 'canManageAppAccess' }],
        ),
      );
    }

    if (url.pathname === '/rest/v1/connected_apps') {
      const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
      return Promise.resolve(
        Response.json({
          slug: body.slug ?? 'new-app',
          name: body.name ?? 'New App',
          description: body.description ?? '',
          icon_url: null,
          launch_url: null,
          redirect_urls: body.redirect_urls ?? [],
          allowed_roles: body.allowed_roles ?? [],
          webhook_url: null,
          webhook_secret_vault_name: null,
          is_active: true,
          created_at: '2026-12-14T00:00:00Z',
          updated_at: '2026-12-14T00:00:00Z',
        }),
      );
    }

    if (url.pathname === '/rest/v1/connected_app_keys') {
      if (init?.method === 'POST' && options.maxKeysReached) {
        return Promise.resolve(
          Response.json(
            { code: '22023', message: 'A connected app may have at most 2 active API keys.' },
            { status: 400 },
          ),
        );
      }
      const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
      return Promise.resolve(
        Response.json({
          id: '22222222-2222-4222-8222-222222222222',
          app_slug: body.app_slug ?? 'miner-companion',
          key_prefix: body.key_prefix ?? 'wh_app_12345678',
          label: body.label ?? 'Primary',
          created_by: adminAuthId,
          created_at: '2026-12-14T00:00:00Z',
          last_used_at: null,
          revoked_at: init?.method === 'PATCH' ? '2026-12-14T01:00:00Z' : null,
        }),
      );
    }

    if (url.pathname === '/rest/v1/users') {
      return Promise.resolve(
        Response.json({ id: '33333333-3333-4333-8333-333333333333', auth_user_id: null }),
      );
    }

    return Promise.resolve(new Response(`Unexpected request: ${url.pathname}`, { status: 500 }));
  };

  return {
    restore: () => {
      globalThis.fetch = originalFetch;
    },
  };
}

Deno.test('manage-connected-app rejects callers without canManageAppAccess with 401', async () => {
  await withFunctionEnv(async () => {
    const fetchMock = mockFetch({ hasPermission: false });
    try {
      const res = await handleManageConnectedApp(
        buildRequest({
          action: 'create_key',
          app_slug: 'miner-companion',
          label: 'Secondary',
        }),
      );
      assertEquals(res.status, 401);
    } finally {
      fetchMock.restore();
    }
  });
});

Deno.test('manage-connected-app creates an API key and returns plaintext once', async () => {
  await withFunctionEnv(async () => {
    const fetchMock = mockFetch({});
    try {
      const res = await handleManageConnectedApp(
        buildRequest({
          action: 'create_key',
          app_slug: 'miner-companion',
          label: 'Rotation Key',
        }),
      );
      assertEquals(res.status, 201);
      assertEquals(res.headers.get('cache-control'), 'no-store');
      const body = (await res.json()) as {
        plaintext_key: string;
        key: { label: string; key_prefix: string };
      };
      assertEquals(body.plaintext_key.startsWith('wh_app_'), true);
      assertEquals(body.key.label, 'Rotation Key');
    } finally {
      fetchMock.restore();
    }
  });
});

Deno.test('manage-connected-app returns 409 when maximum of 2 active keys is reached', async () => {
  await withFunctionEnv(async () => {
    const fetchMock = mockFetch({ maxKeysReached: true });
    try {
      const res = await handleManageConnectedApp(
        buildRequest({
          action: 'create_key',
          app_slug: 'miner-companion',
          label: 'Third Key',
        }),
      );
      assertEquals(res.status, 409);
    } finally {
      fetchMock.restore();
    }
  });
});

Deno.test('manage-connected-app revokes key and unlinks member auth account', async () => {
  await withFunctionEnv(async () => {
    const fetchMock = mockFetch({});
    try {
      const revokeRes = await handleManageConnectedApp(
        buildRequest({
          action: 'revoke_key',
          app_slug: 'miner-companion',
          key_id: '22222222-2222-4222-8222-222222222222',
        }),
      );
      assertEquals(revokeRes.status, 200);

      const unlinkRes = await handleManageConnectedApp(
        buildRequest({
          action: 'unlink_member_auth',
          user_id: '33333333-3333-4333-8333-333333333333',
        }),
      );
      assertEquals(unlinkRes.status, 200);
      assertEquals(await unlinkRes.json(), {
        success: true,
        unlinked: true,
        user_id: '33333333-3333-4333-8333-333333333333',
      });
    } finally {
      fetchMock.restore();
    }
  });
});
