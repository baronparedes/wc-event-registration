import { assertEquals } from '@std/assert';

import { countSundaysSince, handleStartMemberReactivation } from '../handler.ts';

const ORIGIN = 'https://app.example.com';
const ADMIN_AUTH_ID = '11111111-1111-4111-8111-111111111111';
const ADMIN_ROW_ID = '11111111-1111-4111-8111-111111111112';
const TARGET_USER_ID = '22222222-2222-4222-8222-222222222222';
const CREATED_APP_ID = '33333333-3333-4333-8333-333333333333';
let requestNumber = 0;

async function withEnv(run: () => Promise<void>) {
  const names = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'ALLOWED_ORIGINS'];
  const previous = new Map(names.map((name) => [name, Deno.env.get(name)]));
  Deno.env.set('SUPABASE_URL', 'https://example.supabase.co');
  Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'test-service-role-key');
  Deno.env.set('ALLOWED_ORIGINS', ORIGIN);
  try {
    await run();
  } finally {
    for (const [name, value] of previous) {
      if (value === undefined) Deno.env.delete(name);
      else Deno.env.set(name, value);
    }
  }
}

function createRequest(body: Record<string, unknown>) {
  return new Request('https://example.functions/start-member-reactivation', {
    method: 'POST',
    headers: {
      origin: ORIGIN,
      authorization: 'Bearer valid-access-token',
      'content-type': 'application/json',
      'x-forwarded-for': `203.0.113.${++requestNumber}`,
    },
    body: JSON.stringify(body),
  });
}

function mockFetch(options: {
  canWrite?: boolean;
  memberIsActive?: boolean;
  existingAppId?: string | null;
}) {
  const { canWrite = true, memberIsActive = false, existingAppId = null } = options;
  const originalFetch = globalThis.fetch;
  const calls: Array<{ path: string; method: string; body: unknown }> = [];

  globalThis.fetch = (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input.toString());
    const method = init?.method ?? 'GET';
    const body = init?.body ? (JSON.parse(String(init.body)) as unknown) : null;
    calls.push({ path: url.pathname, method, body });

    if (url.pathname === '/auth/v1/user') {
      return Promise.resolve(
        Response.json({
          id: ADMIN_AUTH_ID,
          email: 'admin@example.com',
          user_metadata: { full_name: 'Admin User' },
        }),
      );
    }
    if (url.pathname === '/rest/v1/admins') {
      return Promise.resolve(
        Response.json({ id: ADMIN_ROW_ID, role: canWrite ? 'admin' : 'kiosk' }),
      );
    }
    if (url.pathname === '/rest/v1/admin_role_permissions') {
      return Promise.resolve(Response.json(canWrite ? [{ permission: 'canWriteAdminData' }] : []));
    }
    if (url.pathname === '/rest/v1/users' && method === 'GET') {
      return Promise.resolve(
        Response.json({
          id: TARGET_USER_ID,
          member_id: 'WC-1042',
          is_active: memberIsActive,
          first_name: 'Jane',
          last_name: 'Doe',
          full_name: 'Jane Doe',
          nickname: 'Janie',
          email: 'jane@example.com',
          phone: '09171234567',
          date_of_birth: '1992-05-10',
          role: 'Usher',
          category: 'Singles',
          metadata: { ccf_vmt_id: 'VMT-123', ccf_vmt_date: '2024-01-10' },
          avatar_object_key: null,
          created_at: '2024-01-01T00:00:00Z',
          last_activity: '2026-08-01T09:00:00+08:00',
        }),
      );
    }
    if (url.pathname === '/rest/v1/users' && method === 'PATCH') {
      return Promise.resolve(Response.json({ id: TARGET_USER_ID }));
    }
    if (url.pathname === '/rest/v1/app_settings') {
      return Promise.resolve(
        Response.json({
          value: {
            reactivation_rules: {
              orientation_sundays_threshold: 13,
              full_recruitment_sundays_threshold: 26,
            },
          },
        }),
      );
    }
    if (url.pathname === '/rest/v1/recruitment_applications' && method === 'GET') {
      return Promise.resolve(Response.json(existingAppId ? { id: existingAppId } : null));
    }
    if (url.pathname === '/rest/v1/recruitment_applications' && method === 'POST') {
      return Promise.resolve(Response.json({ id: CREATED_APP_ID }, { status: 201 }));
    }
    if (url.pathname === '/rest/v1/recruitment_pipeline_transactions' && method === 'POST') {
      return Promise.resolve(Response.json([], { status: 201 }));
    }
    if (url.pathname === '/rest/v1/rpc/add_member_note') {
      return Promise.resolve(Response.json(null));
    }
    if (url.pathname === '/rest/v1/admin_audit_logs' && method === 'POST') {
      return Promise.resolve(Response.json({}, { status: 201 }));
    }

    return Promise.resolve(Response.json({}, { status: 404 }));
  };

  return {
    calls,
    restore: () => {
      globalThis.fetch = originalFetch;
    },
  };
}

Deno.test('countSundaysSince counts Sundays accurately', () => {
  const asOf = new Date('2026-12-20T12:00:00+08:00');
  assertEquals(countSundaysSince('2026-09-20T09:00:00+08:00', asOf), 13);
  assertEquals(countSundaysSince('2026-09-13T09:00:00+08:00', asOf), 14);
  assertEquals(countSundaysSince(null, asOf), 0);
});

Deno.test('start-member-reactivation rejects bypass without reason', async () => {
  await withEnv(async () => {
    const mock = mockFetch({});
    try {
      const res = await handleStartMemberReactivation(
        createRequest({ user_id: TARGET_USER_ID, mode: 'bypass', bypass_reason: '' }),
      );
      assertEquals(res.status, 400);
    } finally {
      mock.restore();
    }
  });
});

Deno.test('start-member-reactivation rejects non-write admin roles with 401', async () => {
  await withEnv(async () => {
    const mock = mockFetch({ canWrite: false });
    try {
      const res = await handleStartMemberReactivation(
        createRequest({ user_id: TARGET_USER_ID, mode: 'orientation' }),
      );
      assertEquals(res.status, 401);
    } finally {
      mock.restore();
    }
  });
});

Deno.test('start-member-reactivation rejects already active members with 409', async () => {
  await withEnv(async () => {
    const mock = mockFetch({ memberIsActive: true });
    try {
      const res = await handleStartMemberReactivation(
        createRequest({ user_id: TARGET_USER_ID, mode: 'orientation' }),
      );
      assertEquals(res.status, 409);
    } finally {
      mock.restore();
    }
  });
});

Deno.test(
  'start-member-reactivation creates orientation reactivation record at Step 3',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({});
      try {
        const res = await handleStartMemberReactivation(
          createRequest({ user_id: TARGET_USER_ID, mode: 'orientation' }),
        );
        assertEquals(res.status, 201);
        const data = await res.json();
        assertEquals(data.success, true);
        assertEquals(data.mode, 'orientation');
        assertEquals(data.application_id, CREATED_APP_ID);
        assertEquals(data.already_exists, false);

        const appInsert = mock.calls.find(
          (c) => c.path === '/rest/v1/recruitment_applications' && c.method === 'POST',
        );
        const appPayload = appInsert?.body as Record<string, unknown>;
        assertEquals(appPayload.application_type, 'reactivation_orientation');
        assertEquals(appPayload.reactivating_user_id, TARGET_USER_ID);
        assertEquals(appPayload.current_step, 3);

        const txInsert = mock.calls.find(
          (c) => c.path === '/rest/v1/recruitment_pipeline_transactions' && c.method === 'POST',
        );
        assertEquals((txInsert?.body as unknown[]).length, 8);
      } finally {
        mock.restore();
      }
    });
  },
);

Deno.test(
  'start-member-reactivation bypass reactivates user, logs note, and writes audit log',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({});
      try {
        const res = await handleStartMemberReactivation(
          createRequest({
            user_id: TARGET_USER_ID,
            mode: 'bypass',
            bypass_reason: 'Pastoral clearance granted',
          }),
        );
        assertEquals(res.status, 200);
        const data = await res.json();
        assertEquals(data.success, true);
        assertEquals(data.mode, 'bypass');

        const userPatch = mock.calls.find(
          (c) => c.path === '/rest/v1/users' && c.method === 'PATCH',
        );
        assertEquals((userPatch?.body as Record<string, unknown>).is_active, true);

        const noteCall = mock.calls.find((c) => c.path === '/rest/v1/rpc/add_member_note');
        assertEquals(Boolean(noteCall), true);

        const auditCall = mock.calls.find(
          (c) => c.path === '/rest/v1/admin_audit_logs' && c.method === 'POST',
        );
        assertEquals(
          (auditCall?.body as Record<string, unknown>).action,
          'member_reactivation_bypass',
        );
      } finally {
        mock.restore();
      }
    });
  },
);
