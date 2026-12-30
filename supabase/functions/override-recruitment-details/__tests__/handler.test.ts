import { assertEquals } from '@std/assert';

import { handleOverrideRecruitmentDetails } from '../handler.ts';

const TEST_ORIGIN = 'https://app.example.com';
const APP_ID = '11111111-1111-4111-8111-111111111111';
const ADMIN_USER_ID = '22222222-2222-4222-8222-222222222222';
const REVIEWER_ID = '33333333-3333-4333-8333-333333333333';
const EXISTING_TX_ID = '44444444-4444-4444-8444-444444444444';

async function withFunctionEnv(run: () => Promise<void>) {
  const previousUrl = Deno.env.get('SUPABASE_URL');
  const previousServiceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const previousAllowedOrigins = Deno.env.get('ALLOWED_ORIGINS');

  Deno.env.set('SUPABASE_URL', 'https://example.supabase.co');
  Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'test-service-role-key');
  Deno.env.set('ALLOWED_ORIGINS', TEST_ORIGIN);

  try {
    await run();
  } finally {
    if (previousUrl === undefined) {
      Deno.env.delete('SUPABASE_URL');
    } else {
      Deno.env.set('SUPABASE_URL', previousUrl);
    }

    if (previousServiceRoleKey === undefined) {
      Deno.env.delete('SUPABASE_SERVICE_ROLE_KEY');
    } else {
      Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', previousServiceRoleKey);
    }

    if (previousAllowedOrigins === undefined) {
      Deno.env.delete('ALLOWED_ORIGINS');
    } else {
      Deno.env.set('ALLOWED_ORIGINS', previousAllowedOrigins);
    }
  }
}

function buildRequest(body: unknown, token?: string) {
  const headers: Record<string, string> = {
    origin: TEST_ORIGIN,
    'content-type': 'application/json',
  };
  if (token) {
    headers.authorization = `Bearer ${token}`;
  }

  return new Request('https://example.functions/override-recruitment-details', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
}

function jsonResponse(body: unknown, status = 200): Promise<Response> {
  return Promise.resolve(Response.json(body, { status }));
}

function getRequestPathname(input: RequestInfo | URL): string {
  if (typeof input === 'string') return new URL(input).pathname;
  if (input instanceof URL) return input.pathname;
  return new URL(input.url).pathname;
}

Deno.test('override-recruitment-details rejects missing override_reason with 400', async () => {
  await withFunctionEnv(async () => {
    const response = await handleOverrideRecruitmentDetails(
      buildRequest({
        application_id: APP_ID,
        override_reason: '  ',
        application_updates: { current_step: 4 },
      }),
    );

    assertEquals(response.status, 400);
  });
});

Deno.test(
  'override-recruitment-details rejects empty payload (no updates or step overrides) with 400',
  async () => {
    await withFunctionEnv(async () => {
      const response = await handleOverrideRecruitmentDetails(
        buildRequest({
          application_id: APP_ID,
          override_reason: 'Tidy up legacy record',
        }),
      );

      assertEquals(response.status, 400);
    });
  },
);

Deno.test(
  'override-recruitment-details rejects callers without canOverrideRecruitmentDetails with 401',
  async () => {
    await withFunctionEnv(async () => {
      const originalFetch = globalThis.fetch;
      globalThis.fetch = ((input: RequestInfo | URL) => {
        const pathname = getRequestPathname(input);

        if (pathname === '/auth/v1/user') {
          return jsonResponse({ id: ADMIN_USER_ID, email: 'vmt@example.com' });
        }
        if (pathname.startsWith('/rest/v1/admins')) {
          return jsonResponse({ role: 'vmt' });
        }
        if (pathname.startsWith('/rest/v1/admin_role_permissions')) {
          return jsonResponse([]);
        }
        return jsonResponse({});
      }) as typeof fetch;

      try {
        const response = await handleOverrideRecruitmentDetails(
          buildRequest(
            {
              application_id: APP_ID,
              override_reason: 'Backfill coach assignment',
              application_updates: { current_step: 4 },
            },
            'valid-token',
          ),
        );

        assertEquals(response.status, 401);
      } finally {
        globalThis.fetch = originalFetch;
      }
    });
  },
);

Deno.test(
  'override-recruitment-details updates application, updates existing step, inserts missing step, and writes audit log silently',
  async () => {
    await withFunctionEnv(async () => {
      const originalFetch = globalThis.fetch;
      const captured: {
        appPatchBody: Record<string, unknown> | null;
        txPatchBody: Record<string, unknown> | null;
        txInsertBody: Record<string, unknown> | null;
        auditLogBody: Record<string, unknown> | null;
        emailQueueCalls: number;
      } = {
        appPatchBody: null,
        txPatchBody: null,
        txInsertBody: null,
        auditLogBody: null,
        emailQueueCalls: 0,
      };

      globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
        const pathname = getRequestPathname(input);
        const method = (init?.method ?? 'GET').toUpperCase();

        if (pathname === '/auth/v1/user') {
          return jsonResponse({ id: ADMIN_USER_ID, email: 'admin@example.com' });
        }
        if (pathname.startsWith('/rest/v1/admins')) {
          return jsonResponse({ id: '55555555-5555-4555-8555-555555555555', role: 'admin' });
        }
        if (pathname.startsWith('/rest/v1/admin_role_permissions')) {
          return jsonResponse([{ permission: 'canOverrideRecruitmentDetails' }]);
        }
        if (pathname === '/rest/v1/rpc/check_rate_limit') {
          return jsonResponse({ allowed: true, remaining: 59 });
        }
        if (pathname.startsWith('/rest/v1/recruitment_applications') && method === 'GET') {
          return jsonResponse({
            id: APP_ID,
            full_name: 'Juan Dela Cruz',
            email: 'juan@example.com',
            status: 'active',
            current_step: 3,
            desired_role: 'Prayer Coach',
            confirmed_role: null,
          });
        }
        if (pathname.startsWith('/rest/v1/recruitment_applications') && method === 'PATCH') {
          captured.appPatchBody = JSON.parse(String(init?.body ?? '{}'));
          return jsonResponse({});
        }
        if (pathname.startsWith('/rest/v1/recruitment_pipeline_transactions') && method === 'GET') {
          return jsonResponse([
            {
              id: EXISTING_TX_ID,
              step_number: 2,
              step_key: 'interview',
              attempt_number: 1,
              transaction_type: 'completed',
              status: 'completed',
              scheduled_at: '2026-10-01T01:00:00Z',
              completed_at: '2026-10-01T02:00:00Z',
              assigned_reviewer_id: null,
              assigned_reviewer_name: null,
              notes: 'Migrated from legacy application record',
            },
          ]);
        }
        if (
          pathname.startsWith('/rest/v1/recruitment_pipeline_transactions') &&
          method === 'PATCH'
        ) {
          captured.txPatchBody = JSON.parse(String(init?.body ?? '{}'));
          return jsonResponse({});
        }
        if (
          pathname.startsWith('/rest/v1/recruitment_pipeline_transactions') &&
          method === 'POST'
        ) {
          captured.txInsertBody = JSON.parse(String(init?.body ?? '{}'));
          return jsonResponse({});
        }
        if (pathname.startsWith('/rest/v1/admin_audit_logs') && method === 'POST') {
          captured.auditLogBody = JSON.parse(String(init?.body ?? '{}'));
          return jsonResponse({});
        }
        if (pathname.includes('email_queue') || pathname.includes('resend')) {
          captured.emailQueueCalls += 1;
          return jsonResponse({});
        }

        return jsonResponse({});
      }) as typeof fetch;

      try {
        const response = await handleOverrideRecruitmentDetails(
          buildRequest(
            {
              application_id: APP_ID,
              override_reason: 'Tidy up legacy import coach assignments and step 3 date',
              application_updates: {
                current_step: 4,
                confirmed_role: 'Prayer Coach',
              },
              step_overrides: [
                {
                  step_number: 2,
                  status: 'completed',
                  assigned_reviewer_id: REVIEWER_ID,
                  assigned_reviewer_name: 'Coach Maria',
                },
                {
                  step_number: 3,
                  status: 'completed',
                  completed_at: '2026-10-08T04:00:00+08:00',
                  assigned_reviewer_id: REVIEWER_ID,
                  assigned_reviewer_name: 'Coach Maria',
                  notes: 'Attended Oct 8 orientation',
                },
              ],
            },
            'valid-token',
          ),
        );

        assertEquals(response.status, 200);
        const body = await response.json();
        assertEquals(body.success, true);
        assertEquals(body.updated_application, true);
        assertEquals(body.overridden_steps, [2, 3]);

        assertEquals(captured.appPatchBody?.current_step, 4);
        assertEquals(captured.appPatchBody?.confirmed_role, 'Prayer Coach');

        assertEquals(captured.txPatchBody?.assigned_reviewer_id, REVIEWER_ID);
        assertEquals(captured.txPatchBody?.assigned_reviewer_name, 'Coach Maria');
        assertEquals(captured.txPatchBody?.notes, 'Migrated from legacy application record');

        assertEquals(captured.txInsertBody?.step_number, 3);
        assertEquals(captured.txInsertBody?.step_key, 'orientation');
        assertEquals(captured.txInsertBody?.status, 'completed');
        assertEquals(captured.txInsertBody?.assigned_reviewer_id, REVIEWER_ID);

        assertEquals(captured.auditLogBody?.action, 'override_recruitment_details');
        assertEquals(captured.auditLogBody?.resource_type, 'recruitment');
        assertEquals(captured.auditLogBody?.resource_id, APP_ID);
        assertEquals(captured.emailQueueCalls, 0);
      } finally {
        globalThis.fetch = originalFetch;
      }
    });
  },
);
