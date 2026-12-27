import { assertEquals } from '@std/assert';

import { handleManageRbacRole } from '../handler.ts';

const TEST_ORIGIN = 'https://app.example.com';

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
  const headers = new Headers({ origin: TEST_ORIGIN, 'content-type': 'application/json' });
  if (authenticated) headers.set('authorization', 'Bearer super-admin-token');
  return new Request('https://example.functions/manage-rbac-role', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
}

function mockFetch(options: {
  callerRole?: string;
  existingRole?: { key: string; label: string; is_system: boolean } | null;
  assignedUsers?: Array<{ id: string }>;
}) {
  const originalFetch = globalThis.fetch;
  const callerUserId = crypto.randomUUID();
  const writes: Array<{ path: string; method: string; body?: unknown }> = [];

  globalThis.fetch = (input, init) => {
    const requestUrl = new URL(input instanceof Request ? input.url : input.toString());
    const method = init?.method ?? 'GET';

    if (requestUrl.pathname === '/auth/v1/user') {
      return Promise.resolve(Response.json({ id: callerUserId }));
    }

    if (requestUrl.pathname === '/rest/v1/admins') {
      const authUserFilter = requestUrl.searchParams.get('auth_user_id');
      const roleFilter = requestUrl.searchParams.get('role');
      if (method === 'GET' && authUserFilter === `eq.${callerUserId}`) {
        return Promise.resolve(
          Response.json({ id: 'caller-admin-id', role: options.callerRole ?? 'super_admin' }),
        );
      }
      if (method === 'GET' && roleFilter) {
        return Promise.resolve(Response.json(options.assignedUsers ?? []));
      }
    }

    if (requestUrl.pathname === '/rest/v1/admin_role_permissions') {
      if (method === 'GET') {
        const role = options.callerRole ?? 'super_admin';
        return Promise.resolve(
          Response.json(role === 'super_admin' ? [{ permission: 'canManageAdminRoles' }] : []),
        );
      }
      writes.push({
        path: requestUrl.pathname,
        method,
        ...(init?.body ? { body: JSON.parse(String(init.body)) as unknown } : {}),
      });
      return Promise.resolve(new Response(null, { status: 204 }));
    }

    if (requestUrl.pathname === '/rest/v1/admin_roles') {
      if (method === 'GET') {
        return Promise.resolve(Response.json(options.existingRole ? [options.existingRole] : []));
      }
      const body = init?.body
        ? (JSON.parse(String(init.body)) as Record<string, unknown>)
        : undefined;
      writes.push({ path: requestUrl.pathname, method, ...(body ? { body } : {}) });
      if (method === 'DELETE') {
        return Promise.resolve(new Response(null, { status: 204 }));
      }
      return Promise.resolve(
        Response.json({
          key: body?.key ?? options.existingRole?.key ?? 'event_lead',
          label: body?.label ?? 'Event Lead',
          description: body?.description ?? '',
          is_system: options.existingRole?.is_system ?? false,
          is_assignable: true,
          created_at: '2026-12-20T00:00:00.000Z',
          updated_at: '2026-12-20T00:00:00.000Z',
        }),
      );
    }

    if (requestUrl.pathname === '/rest/v1/admin_audit_logs') {
      writes.push({
        path: requestUrl.pathname,
        method,
        ...(init?.body ? { body: JSON.parse(String(init.body)) as unknown } : {}),
      });
      return Promise.resolve(new Response(null, { status: 201 }));
    }

    return Promise.resolve(new Response('Unexpected request', { status: 500 }));
  };

  return {
    writes,
    restore: () => {
      globalThis.fetch = originalFetch;
    },
  };
}

Deno.test(
  'manage-rbac-role rejects unauthorized callers and canManageAdminRoles grants',
  async () => {
    await withFunctionEnv(async () => {
      const nonSuperMock = mockFetch({ callerRole: 'admin' });
      try {
        const res = await handleManageRbacRole(
          buildRequest({
            action: 'create',
            key: 'event_lead',
            label: 'Event Lead',
            permissions: ['canReadAdminData'],
          }),
        );
        assertEquals(res.status, 401);
      } finally {
        nonSuperMock.restore();
      }

      const protectedPermMock = mockFetch({ existingRole: null });
      try {
        const res = await handleManageRbacRole(
          buildRequest({
            action: 'create',
            key: 'event_lead',
            label: 'Event Lead',
            permissions: ['canManageAdminRoles'],
          }),
        );
        assertEquals(res.status, 400);

        const auditPermRes = await handleManageRbacRole(
          buildRequest({
            action: 'create',
            key: 'audit_viewer',
            label: 'Audit Viewer',
            permissions: ['canViewAuditLogs'],
          }),
        );
        assertEquals(auditPermRes.status, 400);
      } finally {
        protectedPermMock.restore();
      }
    });
  },
);

Deno.test('manage-rbac-role creates a custom role and syncs permissions', async () => {
  await withFunctionEnv(async () => {
    const fetchMock = mockFetch({ existingRole: null });
    try {
      const res = await handleManageRbacRole(
        buildRequest({
          action: 'create',
          key: 'event_lead',
          label: 'Event Lead',
          description: 'Manages events and check-in',
          permissions: ['canReadAdminData', 'canAccessAttendanceCheckIn'],
        }),
      );
      assertEquals(res.status, 201);
      const json = await res.json();
      assertEquals(json.success, true);
      assertEquals(json.data.key, 'event_lead');
      assertEquals(json.data.permissions, ['canAccessAttendanceCheckIn', 'canReadAdminData']);
      assertEquals(
        fetchMock.writes.some((w) => w.path === '/rest/v1/admin_roles' && w.method === 'POST'),
        true,
      );
      assertEquals(
        fetchMock.writes.some(
          (w) => w.path === '/rest/v1/admin_role_permissions' && w.method === 'POST',
        ),
        true,
      );
    } finally {
      fetchMock.restore();
    }
  });
});

Deno.test('manage-rbac-role protects super_admin from modification', async () => {
  await withFunctionEnv(async () => {
    const fetchMock = mockFetch({
      existingRole: { key: 'super_admin', label: 'Super Admin', is_system: true },
    });
    try {
      const res = await handleManageRbacRole(
        buildRequest({
          action: 'update',
          key: 'super_admin',
          label: 'Hacked',
          permissions: ['canReadAdminData'],
        }),
      );
      assertEquals(res.status, 409);
      assertEquals((await res.json()).error_code, 'PROTECTED_ROLE');
      assertEquals(fetchMock.writes, []);
    } finally {
      fetchMock.restore();
    }
  });
});

Deno.test('manage-rbac-role updates built-in non-super_admin roles', async () => {
  await withFunctionEnv(async () => {
    const fetchMock = mockFetch({
      existingRole: { key: 'slod', label: 'SLOD', is_system: true },
    });
    try {
      const res = await handleManageRbacRole(
        buildRequest({
          action: 'update',
          key: 'slod',
          label: 'Service Leader',
          description: 'Updated description',
          permissions: ['canReadAdminData', 'canReviewRecruitment'],
        }),
      );
      assertEquals(res.status, 200);
      const json = await res.json();
      assertEquals(json.data.permissions, ['canReadAdminData', 'canReviewRecruitment']);
    } finally {
      fetchMock.restore();
    }
  });
});

Deno.test(
  'manage-rbac-role blocks deleting system roles or assigned roles and deletes unassigned custom roles',
  async () => {
    await withFunctionEnv(async () => {
      const systemMock = mockFetch({
        existingRole: { key: 'slod', label: 'SLOD', is_system: true },
      });
      try {
        const res = await handleManageRbacRole(buildRequest({ action: 'delete', key: 'slod' }));
        assertEquals(res.status, 409);
        assertEquals((await res.json()).error_code, 'PROTECTED_ROLE');
      } finally {
        systemMock.restore();
      }

      const inUseMock = mockFetch({
        existingRole: { key: 'event_lead', label: 'Event Lead', is_system: false },
        assignedUsers: [{ id: 'admin-1' }],
      });
      try {
        const res = await handleManageRbacRole(
          buildRequest({ action: 'delete', key: 'event_lead' }),
        );
        assertEquals(res.status, 409);
        assertEquals((await res.json()).error_code, 'ROLE_IN_USE');
      } finally {
        inUseMock.restore();
      }

      const deleteMock = mockFetch({
        existingRole: { key: 'event_lead', label: 'Event Lead', is_system: false },
        assignedUsers: [],
      });
      try {
        const res = await handleManageRbacRole(
          buildRequest({ action: 'delete', key: 'event_lead' }),
        );
        assertEquals(res.status, 200);
        assertEquals(
          deleteMock.writes.some((w) => w.path === '/rest/v1/admin_roles' && w.method === 'DELETE'),
          true,
        );
      } finally {
        deleteMock.restore();
      }
    });
  },
);
