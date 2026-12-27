import { assertEquals, assertStringIncludes } from '@std/assert';

import { handleExportAuditLogsCsv } from '../handler.ts';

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
  return new Request('https://example.functions/export-audit-logs-csv', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
}

function mockFetch(options: { callerRole?: 'super_admin' | 'admin'; rpcError?: boolean }) {
  const originalFetch = globalThis.fetch;
  const auditInserts: Array<Record<string, unknown>> = [];
  const rpcBodies: Array<Record<string, unknown>> = [];
  const role = options.callerRole ?? 'super_admin';

  globalThis.fetch = (input, init) => {
    const requestUrl = new URL(input instanceof Request ? input.url : input.toString());

    if (requestUrl.pathname === '/auth/v1/user') {
      return Promise.resolve(
        Response.json({ id: '00000000-0000-4000-8000-000000000001', email: 'super@example.com' }),
      );
    }
    if (requestUrl.pathname === '/rest/v1/admins') {
      return Promise.resolve(Response.json({ id: 'admin-row-1', role }));
    }
    if (requestUrl.pathname === '/rest/v1/admin_role_permissions') {
      return Promise.resolve(
        Response.json(role === 'super_admin' ? [{ permission: 'canViewAuditLogs' }] : []),
      );
    }
    if (requestUrl.pathname === '/rest/v1/rpc/list_admin_audit_logs') {
      if (init?.body) {
        rpcBodies.push(JSON.parse(String(init.body)) as Record<string, unknown>);
      }
      if (options.rpcError) {
        return Promise.resolve(Response.json({ message: 'rpc failure' }, { status: 500 }));
      }
      return Promise.resolve(
        Response.json([
          {
            id: '11111111-1111-4111-8111-111111111111',
            admin_id: 'admin-row-1',
            actor_auth_user_id: '00000000-0000-4000-8000-000000000001',
            actor_email: 'super@example.com',
            actor_role: 'super_admin',
            actor_name: 'Super Admin',
            actor_avatar_object_key: null,
            action: 'publish_event',
            resource_type: 'event',
            resource_id: 'evt-123',
            request_id: 'req-abc',
            source: 'trigger',
            metadata: { title: 'Sunday Gathering' },
            created_at: '2026-12-27T01:00:00.000Z',
          },
        ]),
      );
    }
    if (requestUrl.pathname === '/rest/v1/admin_audit_logs') {
      auditInserts.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      return Promise.resolve(new Response(null, { status: 201 }));
    }

    return Promise.resolve(new Response('Unexpected request', { status: 500 }));
  };

  return {
    auditInserts,
    rpcBodies,
    restore: () => {
      globalThis.fetch = originalFetch;
    },
  };
}

Deno.test('export-audit-logs-csv denies unauthenticated and non-super_admin callers', async () => {
  await withFunctionEnv(async () => {
    const unauthRes = await handleExportAuditLogsCsv(buildRequest({}, false));
    assertEquals(unauthRes.status, 401);

    const standardAdminMock = mockFetch({ callerRole: 'admin' });
    try {
      const adminRes = await handleExportAuditLogsCsv(buildRequest({}));
      assertEquals(adminRes.status, 401);
    } finally {
      standardAdminMock.restore();
    }
  });
});

Deno.test(
  'export-audit-logs-csv streams filtered CSV with audit-logs filename and logs export_audit_logs_csv',
  async () => {
    await withFunctionEnv(async () => {
      const fetchMock = mockFetch({ callerRole: 'super_admin' });
      try {
        const res = await handleExportAuditLogsCsv(
          buildRequest({
            action: 'publish_event',
            source: 'trigger',
            search: 'Sunday',
          }),
        );

        assertEquals(res.status, 200);
        assertEquals(res.headers.get('Content-Type'), 'text/csv; charset=utf-8');
        assertStringIncludes(res.headers.get('Content-Disposition') ?? '', 'audit-logs-');

        const csvText = await res.text();
        assertStringIncludes(csvText, 'Timestamp (PHT),Log ID,Actor Email');
        assertStringIncludes(csvText, 'super@example.com');
        assertStringIncludes(csvText, 'publish_event');
        assertStringIncludes(csvText, 'Sunday Gathering');

        assertEquals(fetchMock.rpcBodies.length, 1);
        assertEquals(fetchMock.rpcBodies[0].p_action, 'publish_event');
        assertEquals(fetchMock.rpcBodies[0].p_source, 'trigger');
        assertEquals(fetchMock.rpcBodies[0].p_search, 'Sunday');

        assertEquals(fetchMock.auditInserts.length, 1);
        assertEquals(fetchMock.auditInserts[0].action, 'export_audit_logs_csv');
        assertEquals(fetchMock.auditInserts[0].resource_type, 'audit_logs');
        assertEquals(fetchMock.auditInserts[0].source, 'edge_function');
        assertEquals((fetchMock.auditInserts[0].metadata as Record<string, unknown>).row_count, 1);
      } finally {
        fetchMock.restore();
      }
    });
  },
);

Deno.test('export-audit-logs-csv returns 500 when RPC fails', async () => {
  await withFunctionEnv(async () => {
    const fetchMock = mockFetch({ callerRole: 'super_admin', rpcError: true });
    try {
      const res = await handleExportAuditLogsCsv(buildRequest({}));
      assertEquals(res.status, 500);
    } finally {
      fetchMock.restore();
    }
  });
});
