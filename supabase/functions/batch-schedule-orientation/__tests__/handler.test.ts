import { assertEquals } from '@std/assert';

import { handleBatchScheduleOrientation } from '../handler.ts';
import { isSundayInManila } from '../schemas.ts';

const ORIGIN = 'https://app.example.com';
const REVIEWER_USER_ID = '11111111-1111-4111-8111-111111111111';
const ASSIGNED_REVIEWER_ID = '22222222-2222-4222-8222-222222222222';
const APP_STEP2_ID = '33333333-3333-4333-8333-333333333333';
const APP_STEP3_SCHEDULED_ID = '44444444-4444-4444-8444-444444444444';
const APP_STEP3_COMPLETED_ID = '55555555-5555-4555-8555-555555555555';
const APP_STEP5_ID = '66666666-6666-4666-8666-666666666666';

// 2026-12-27 is a Sunday in Asia/Manila (UTC+8)
const SUNDAY_SCHEDULE_ISO = '2026-12-27T11:00:00+08:00';
// 2026-12-28 is a Monday in Asia/Manila (UTC+8)
const MONDAY_SCHEDULE_ISO = '2026-12-28T11:00:00+08:00';

let requestCounter = 0;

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

function createRequest(body: unknown, authHeader: string | null = 'Bearer valid-token') {
  const headers: Record<string, string> = {
    origin: ORIGIN,
    'content-type': 'application/json',
    'x-forwarded-for': `203.0.113.${++requestCounter}`,
  };
  if (authHeader) headers.authorization = authHeader;

  return new Request('https://example.functions/batch-schedule-orientation', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
}

function mockFetch(options: {
  adminRole?: string | null;
  permissions?: string[];
  applications?: Array<Record<string, unknown>>;
  step3Transactions?: Array<Record<string, unknown>>;
}) {
  const originalFetch = globalThis.fetch;
  const calls: Array<{ path: string; method: string; body: unknown; search: string }> = [];

  globalThis.fetch = (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input.toString());
    const method = init?.method ?? 'GET';
    let body: unknown = null;
    if (init?.body) {
      try {
        body = typeof init.body === 'string' ? JSON.parse(init.body) : init.body;
      } catch {
        body = init.body;
      }
    }
    calls.push({ path: url.pathname, method, body, search: url.search });

    if (url.pathname === '/auth/v1/user') {
      return Promise.resolve(
        Response.json({ id: REVIEWER_USER_ID, email: 'reviewer@example.com' }),
      );
    }

    if (url.pathname === '/rest/v1/admins') {
      const role = options.adminRole === undefined ? 'admin' : options.adminRole;
      return Promise.resolve(Response.json(role ? { id: 'admin-row-1', role } : null));
    }

    if (url.pathname === '/rest/v1/admin_role_permissions') {
      const perms = options.permissions ?? ['canReviewRecruitment', 'canManageRecruitment'];
      const permFilter = url.searchParams.get('permission');
      let filtered = perms;
      if (permFilter?.startsWith('eq.')) {
        filtered = perms.filter((p) => p === permFilter.slice(3));
      } else if (permFilter?.startsWith('in.(') && permFilter.endsWith(')')) {
        const wanted = permFilter.slice(4, -1).split(',');
        filtered = perms.filter((p) => wanted.includes(p));
      }
      return Promise.resolve(Response.json(filtered.map((permission) => ({ permission }))));
    }

    if (url.pathname === '/rest/v1/rpc/check_rate_limit') {
      return Promise.resolve(Response.json({ allowed: true, remaining: 50 }));
    }

    if (url.pathname === '/rest/v1/recruitment_applications' && method === 'GET') {
      return Promise.resolve(Response.json(options.applications ?? []));
    }

    if (url.pathname === '/rest/v1/recruitment_pipeline_transactions' && method === 'GET') {
      return Promise.resolve(Response.json(options.step3Transactions ?? []));
    }

    if (
      url.pathname === '/rest/v1/recruitment_pipeline_transactions' &&
      (method === 'POST' || method === 'PATCH')
    ) {
      return Promise.resolve(Response.json({ id: 'tx-saved-1' }));
    }

    if (url.pathname === '/rest/v1/app_notifications' && method === 'POST') {
      return Promise.resolve(Response.json({ id: 'notif-1' }));
    }

    if (url.pathname === '/rest/v1/app_notification_recipients' && method === 'POST') {
      return Promise.resolve(Response.json({ id: 'notif-rcpt-1' }));
    }

    if (url.pathname === '/rest/v1/rpc/enqueue_email_notification') {
      return Promise.resolve(Response.json('msg-1'));
    }

    if (url.pathname === '/functions/v1/cron-process-email-queue') {
      return Promise.resolve(Response.json({ success: true }));
    }

    return Promise.resolve(Response.json({}));
  };

  return {
    calls,
    restore: () => {
      globalThis.fetch = originalFetch;
    },
  };
}

Deno.test('isSundayInManila validates Sunday dates in UTC+8 correctly', () => {
  assertEquals(isSundayInManila('2026-12-27T09:00:00+08:00'), true);
  assertEquals(isSundayInManila('2026-12-27T00:30:00+08:00'), true);
  assertEquals(isSundayInManila('2026-12-26T23:30:00+08:00'), false);
  assertEquals(isSundayInManila('2026-12-28T09:00:00+08:00'), false);
});

Deno.test('batch-schedule-orientation rejects non-Sunday scheduled_at dates', async () => {
  await withEnv(async () => {
    const mock = mockFetch({});
    try {
      const res = await handleBatchScheduleOrientation(
        createRequest({
          application_ids: [APP_STEP2_ID],
          scheduled_at: MONDAY_SCHEDULE_ISO,
        }),
      );

      assertEquals(res.status, 400);
      const body = await res.json();
      assertEquals(body.success, false);
    } finally {
      mock.restore();
    }
  });
});

Deno.test('batch-schedule-orientation rejects callers without canManageRecruitment', async () => {
  await withEnv(async () => {
    const mock = mockFetch({
      adminRole: 'kiosk',
      permissions: ['canCheckIn'],
    });
    try {
      const res = await handleBatchScheduleOrientation(
        createRequest({
          application_ids: [APP_STEP2_ID],
          scheduled_at: SUNDAY_SCHEDULE_ISO,
        }),
      );

      assertEquals(res.status, 401);
    } finally {
      mock.restore();
    }
  });
});

Deno.test(
  'batch-schedule-orientation schedules eligible Step 2 & reschedules Step 3 while skipping ineligible',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({
        applications: [
          {
            id: APP_STEP2_ID,
            auth_user_id: null,
            email: 'step2@example.com',
            full_name: 'Step Two Applicant',
            current_step: 2,
            status: 'active',
          },
          {
            id: APP_STEP3_SCHEDULED_ID,
            auth_user_id: null,
            email: 'step3@example.com',
            full_name: 'Step Three Scheduled',
            current_step: 3,
            status: 'active',
          },
          {
            id: APP_STEP3_COMPLETED_ID,
            auth_user_id: null,
            email: 'completed@example.com',
            full_name: 'Already Completed',
            current_step: 2,
            status: 'active',
          },
          {
            id: APP_STEP5_ID,
            auth_user_id: null,
            email: 'step5@example.com',
            full_name: 'Step Five Applicant',
            current_step: 5,
            status: 'active',
          },
        ],
        step3Transactions: [
          {
            id: 'tx-existing-sched',
            application_id: APP_STEP3_SCHEDULED_ID,
            attempt_number: 1,
            status: 'scheduled',
          },
          {
            id: 'tx-existing-done',
            application_id: APP_STEP3_COMPLETED_ID,
            attempt_number: 1,
            status: 'completed',
          },
        ],
      });

      try {
        const res = await handleBatchScheduleOrientation(
          createRequest({
            application_ids: [
              APP_STEP2_ID,
              APP_STEP3_SCHEDULED_ID,
              APP_STEP3_COMPLETED_ID,
              APP_STEP5_ID,
            ],
            scheduled_at: SUNDAY_SCHEDULE_ISO,
            assigned_reviewer_id: ASSIGNED_REVIEWER_ID,
            assigned_reviewer_name: 'Pastor John',
          }),
        );

        assertEquals(res.status, 200);
        const body = await res.json();
        assertEquals(body.success, true);
        assertEquals(body.scheduled_count, 1);
        assertEquals(body.rescheduled_count, 1);
        assertEquals(body.scheduled_application_ids, [APP_STEP2_ID, APP_STEP3_SCHEDULED_ID]);
        assertEquals(body.failed.length, 2);

        const insertCall = mock.calls.find(
          (call) =>
            call.path === '/rest/v1/recruitment_pipeline_transactions' && call.method === 'POST',
        );
        const updateCall = mock.calls.find(
          (call) =>
            call.path === '/rest/v1/recruitment_pipeline_transactions' && call.method === 'PATCH',
        );
        assertEquals((insertCall?.body as Record<string, unknown>)?.transaction_type, 'scheduled');
        assertEquals(
          (updateCall?.body as Record<string, unknown>)?.transaction_type,
          'rescheduled',
        );
        assertEquals(
          (insertCall?.body as Record<string, unknown>)?.assigned_reviewer_id,
          ASSIGNED_REVIEWER_ID,
        );

        const auditCall = mock.calls.find(
          (call) => call.path === '/rest/v1/admin_audit_logs' && call.method === 'POST',
        );
        assertEquals(Boolean(auditCall), true);
        const auditBody = auditCall?.body as Record<string, unknown>;
        assertEquals(auditBody.action, 'batch_schedule_orientation');
        assertEquals(auditBody.resource_type, 'recruitment');
        assertEquals(auditBody.resource_id, 'step_3');
        assertEquals((auditBody.metadata as Record<string, unknown>).scheduled_count, 1);
        assertEquals((auditBody.metadata as Record<string, unknown>).rescheduled_count, 1);
      } finally {
        mock.restore();
      }
    });
  },
);
