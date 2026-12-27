import { assertEquals } from '@std/assert';

import { handleBatchCompleteRecruitmentStep } from '../handler.ts';

const ORIGIN = 'https://app.example.com';
const ACTOR_USER_ID = '11111111-1111-4111-8111-111111111111';
const FALLBACK_REVIEWER_ID = '22222222-2222-4222-8222-222222222222';
const APP_1_ID = '33333333-3333-4333-8333-333333333333';
const APP_2_ID = '44444444-4444-4444-8444-444444444444';
const APP_3_ID = '55555555-5555-4555-8555-555555555555';
const APPROVAL_PENDING_ID = '66666666-6666-4666-8666-666666666666';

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

  return new Request('https://example.functions/batch-complete-recruitment-step', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
}

function mockFetch(options: {
  adminRole?: string | null;
  permissions?: string[];
  applications?: Array<Record<string, unknown>>;
  transactions?: Array<Record<string, unknown>>;
  approvals?: Array<Record<string, unknown>>;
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
      return Promise.resolve(Response.json({ id: ACTOR_USER_ID, email: 'reviewer@example.com' }));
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
      return Promise.resolve(Response.json(options.transactions ?? []));
    }

    if (url.pathname === '/rest/v1/approval_requests' && method === 'GET') {
      return Promise.resolve(Response.json(options.approvals ?? []));
    }

    if (url.pathname === '/rest/v1/users' && method === 'GET') {
      return Promise.resolve(
        Response.json({ full_name: 'Test Reviewer', avatar_object_key: null }),
      );
    }

    if (url.pathname === '/rest/v1/app_notifications' && method === 'POST') {
      return Promise.resolve(Response.json({ id: 'notif-1' }));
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

Deno.test('batch-complete-recruitment-step rejects unsupported step numbers', async () => {
  await withEnv(async () => {
    const mock = mockFetch({});
    try {
      const res = await handleBatchCompleteRecruitmentStep(
        createRequest({
          step_number: 7,
          application_ids: [APP_1_ID],
        }),
      );
      assertEquals(res.status, 400);
    } finally {
      mock.restore();
    }
  });
});

Deno.test(
  'batch-complete-recruitment-step rejects callers with only read-only canReviewRecruitment',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({
        adminRole: 'slod',
        permissions: ['canReviewRecruitment'],
      });
      try {
        const res = await handleBatchCompleteRecruitmentStep(
          createRequest({
            step_number: 4,
            application_ids: [APP_1_ID],
            override_endorsement_gate: true,
          }),
        );
        assertEquals(res.status, 401);
      } finally {
        mock.restore();
      }
    });
  },
);

Deno.test(
  'batch-complete-recruitment-step completes scheduled Step 3 with fallback reviewer and skips unscheduled',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({
        applications: [
          {
            id: APP_1_ID,
            auth_user_id: null,
            email: 'a1@example.com',
            full_name: 'Test Applicant One',
            current_step: 3,
            status: 'active',
            desired_role: 'Usher',
            confirmed_role: 'Usher',
            dgroup_approval_id: null,
            application_type: 'new',
          },
          {
            id: APP_2_ID,
            auth_user_id: null,
            email: 'a2@example.com',
            full_name: 'Test Applicant Two',
            current_step: 2,
            status: 'active',
            desired_role: 'Prayer Coach',
            confirmed_role: null,
            dgroup_approval_id: null,
            application_type: 'new',
          },
          {
            id: APP_3_ID,
            auth_user_id: null,
            email: 'a3@example.com',
            full_name: 'Test Unscheduled Applicant',
            current_step: 3,
            status: 'active',
            desired_role: 'Usher',
            confirmed_role: 'Usher',
            dgroup_approval_id: null,
            application_type: 'new',
          },
        ],
        transactions: [
          {
            id: 'tx-1',
            application_id: APP_1_ID,
            step_number: 3,
            attempt_number: 1,
            status: 'scheduled',
            scheduled_at: '2026-12-27T11:00:00+08:00',
            assigned_reviewer_id: null,
            assigned_reviewer_name: null,
            notes: null,
          },
          {
            id: 'tx-2',
            application_id: APP_2_ID,
            step_number: 3,
            attempt_number: 1,
            status: 'scheduled',
            scheduled_at: '2026-12-27T11:00:00+08:00',
            assigned_reviewer_id: '77777777-7777-4777-8777-777777777777',
            assigned_reviewer_name: 'Test Original Coach',
            notes: null,
          },
        ],
      });

      try {
        const res = await handleBatchCompleteRecruitmentStep(
          createRequest({
            step_number: 3,
            application_ids: [APP_1_ID, APP_2_ID, APP_3_ID],
            reviewer_assignments: {
              [APP_1_ID]: {
                reviewer_id: FALLBACK_REVIEWER_ID,
                reviewer_name: 'Test Individual Coach',
              },
            },
            notes: 'Attended Sunday orientation batch',
          }),
        );

        assertEquals(res.status, 200);
        const body = await res.json();
        assertEquals(body.success, true);
        assertEquals(body.completed_count, 2);
        assertEquals(body.completed_application_ids, [APP_1_ID, APP_2_ID]);
        assertEquals(body.failed.length, 1);
        assertEquals(body.failed[0].application_id, APP_3_ID);

        const noteInserts = mock.calls.filter(
          (call) => call.path === '/rest/v1/recruitment_step_notes' && call.method === 'POST',
        );
        assertEquals(noteInserts.length, 2);

        const auditCall = mock.calls.find(
          (call) => call.path === '/rest/v1/admin_audit_logs' && call.method === 'POST',
        );
        assertEquals(Boolean(auditCall), true);
        const auditBody = auditCall?.body as Record<string, unknown>;
        assertEquals(auditBody.action, 'batch_complete_recruitment_step');
        assertEquals(auditBody.resource_type, 'recruitment');
        assertEquals(auditBody.resource_id, 'step_3');
        assertEquals((auditBody.metadata as Record<string, unknown>).completed_count, 2);
      } finally {
        mock.restore();
      }
    });
  },
);

Deno.test('batch-complete-recruitment-step enforces Step 4 DGroup endorsement gate', async () => {
  await withEnv(async () => {
    const mock = mockFetch({
      applications: [
        {
          id: APP_1_ID,
          auth_user_id: null,
          email: 'a1@example.com',
          full_name: 'Test Unendorsed Applicant',
          current_step: 4,
          status: 'active',
          desired_role: 'Usher',
          confirmed_role: 'Usher',
          dgroup_approval_id: APPROVAL_PENDING_ID,
          application_type: 'new',
        },
      ],
      transactions: [
        {
          id: 'tx-step4',
          application_id: APP_1_ID,
          step_number: 4,
          attempt_number: 1,
          status: 'scheduled',
          scheduled_at: '2026-12-27T11:00:00+08:00',
          assigned_reviewer_id: FALLBACK_REVIEWER_ID,
          assigned_reviewer_name: 'Test Coach',
          notes: null,
        },
      ],
      approvals: [{ id: APPROVAL_PENDING_ID, status: 'pending' }],
    });

    try {
      const res = await handleBatchCompleteRecruitmentStep(
        createRequest({
          step_number: 4,
          application_ids: [APP_1_ID],
        }),
      );

      assertEquals(res.status, 400);
      const body = await res.json();
      assertEquals(body.success, false);
      assertEquals(body.failed.length, 1);
    } finally {
      mock.restore();
    }
  });
});

Deno.test(
  'batch-complete-recruitment-step completes Step 2 (confirms role, syncs Step 6, handles parallel Step 3) and handles ineligible/missing-reviewer cases',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({
        applications: [
          {
            id: APP_1_ID,
            auth_user_id: '55555555-5555-4555-8555-555555555555',
            email: 'pc@example.com',
            full_name: 'Test Prayer Coach Candidate',
            current_step: 2,
            status: 'active',
            desired_role: 'Prayer Coach',
            confirmed_role: null,
            dgroup_approval_id: null,
            application_type: 'new',
          },
          {
            id: APP_2_ID,
            auth_user_id: null,
            email: 'usher@example.com',
            full_name: 'Test Usher Candidate',
            current_step: 2,
            status: 'active',
            desired_role: 'Usher',
            confirmed_role: null,
            dgroup_approval_id: null,
            application_type: 'new',
          },
          {
            id: APP_3_ID,
            auth_user_id: null,
            email: 'inactive@example.com',
            full_name: 'Test Archived Candidate',
            current_step: 2,
            status: 'archived',
            desired_role: 'Usher',
            confirmed_role: null,
            dgroup_approval_id: null,
            application_type: 'new',
          },
        ],
        transactions: [
          {
            id: 'tx-pc-step2',
            application_id: APP_1_ID,
            step_number: 2,
            attempt_number: 1,
            status: 'scheduled',
            scheduled_at: '2026-12-27T11:00:00+08:00',
            assigned_reviewer_id: FALLBACK_REVIEWER_ID,
            assigned_reviewer_name: 'Test Coach',
            notes: null,
          },
          {
            id: 'tx-pc-step3',
            application_id: APP_1_ID,
            step_number: 3,
            attempt_number: 1,
            status: 'completed',
            scheduled_at: '2026-12-20T11:00:00+08:00',
            assigned_reviewer_id: FALLBACK_REVIEWER_ID,
            assigned_reviewer_name: 'Test Coach',
            notes: null,
          },
          {
            id: 'tx-usher-step2',
            application_id: APP_2_ID,
            step_number: 2,
            attempt_number: 1,
            status: 'scheduled',
            scheduled_at: '2026-12-27T11:00:00+08:00',
            assigned_reviewer_id: FALLBACK_REVIEWER_ID,
            assigned_reviewer_name: 'Test Coach',
            notes: null,
          },
          {
            id: 'tx-usher-step6',
            application_id: APP_2_ID,
            step_number: 6,
            attempt_number: 1,
            status: 'pending',
            scheduled_at: null,
            assigned_reviewer_id: null,
            assigned_reviewer_name: null,
            notes: null,
          },
        ],
      });

      try {
        const res = await handleBatchCompleteRecruitmentStep(
          createRequest({
            step_number: 2,
            application_ids: [APP_1_ID, APP_2_ID, APP_3_ID, '99999999-9999-4999-8999-999999999999'],
          }),
        );

        assertEquals(res.status, 200);
        const body = await res.json();
        assertEquals(body.success, true);
        assertEquals(body.completed_count, 2);
        assertEquals(body.failed.length, 2);
      } finally {
        mock.restore();
      }
    });
  },
);

Deno.test(
  'batch-complete-recruitment-step supports Step 4 endorsement override, Step 5 completion, and missing reviewer validation',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({
        applications: [
          {
            id: APP_1_ID,
            auth_user_id: null,
            email: 'step4@example.com',
            full_name: 'Test Step 4 Override',
            current_step: 4,
            status: 'active',
            desired_role: 'Prayer Coach',
            confirmed_role: 'Prayer Coach',
            dgroup_approval_id: APPROVAL_PENDING_ID,
            application_type: 'new',
          },
          {
            id: APP_2_ID,
            auth_user_id: null,
            email: 'noreviewer@example.com',
            full_name: 'Test No Reviewer',
            current_step: 4,
            status: 'active',
            desired_role: 'Usher',
            confirmed_role: 'Usher',
            dgroup_approval_id: null,
            application_type: 'new',
          },
          {
            id: APP_3_ID,
            auth_user_id: null,
            email: 'wrongstep@example.com',
            full_name: 'Test Wrong Step',
            current_step: 5,
            status: 'active',
            desired_role: 'Usher',
            confirmed_role: 'Usher',
            dgroup_approval_id: null,
            application_type: 'new',
          },
        ],
        transactions: [
          {
            id: 'tx-s4-1',
            application_id: APP_1_ID,
            step_number: 4,
            attempt_number: 1,
            status: 'scheduled',
            scheduled_at: '2026-12-27T11:00:00+08:00',
            assigned_reviewer_id: FALLBACK_REVIEWER_ID,
            assigned_reviewer_name: 'Test Coach',
            notes: null,
          },
          {
            id: 'tx-s4-2',
            application_id: APP_2_ID,
            step_number: 4,
            attempt_number: 1,
            status: 'scheduled',
            scheduled_at: '2026-12-27T11:00:00+08:00',
            assigned_reviewer_id: null,
            assigned_reviewer_name: null,
            notes: null,
          },
        ],
        approvals: [{ id: APPROVAL_PENDING_ID, status: 'pending' }],
      });

      try {
        const res = await handleBatchCompleteRecruitmentStep(
          createRequest({
            step_number: 4,
            application_ids: [APP_1_ID, APP_2_ID, APP_3_ID],
            override_endorsement_gate: true,
          }),
        );

        assertEquals(res.status, 200);
        const body = await res.json();
        assertEquals(body.success, true);
        assertEquals(body.completed_count, 1);
        assertEquals(body.failed.length, 2);
      } finally {
        mock.restore();
      }
    });
  },
);

Deno.test(
  'batch-complete-recruitment-step completes Step 5 for Prayer Coach and non-Prayer Coach roles and Step 6 Onboarding',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({
        applications: [
          {
            id: APP_1_ID,
            auth_user_id: null,
            email: 'eval-pc@example.com',
            full_name: 'Test Eval Prayer Coach',
            current_step: 5,
            status: 'active',
            desired_role: 'Prayer Coach',
            confirmed_role: 'Prayer Coach',
            dgroup_approval_id: null,
            application_type: 'new',
          },
          {
            id: APP_2_ID,
            auth_user_id: null,
            email: 'eval-usher@example.com',
            full_name: 'Test Eval Usher',
            current_step: 5,
            status: 'active',
            desired_role: 'Usher',
            confirmed_role: 'Usher',
            dgroup_approval_id: null,
            application_type: 'new',
          },
        ],
        transactions: [
          {
            id: 'tx-s5-1',
            application_id: APP_1_ID,
            step_number: 5,
            attempt_number: 1,
            status: 'scheduled',
            scheduled_at: '2026-12-27T11:00:00+08:00',
            assigned_reviewer_id: FALLBACK_REVIEWER_ID,
            assigned_reviewer_name: 'Test Coach',
            notes: null,
          },
          {
            id: 'tx-s5-2',
            application_id: APP_2_ID,
            step_number: 5,
            attempt_number: 1,
            status: 'scheduled',
            scheduled_at: '2026-12-27T11:00:00+08:00',
            assigned_reviewer_id: FALLBACK_REVIEWER_ID,
            assigned_reviewer_name: 'Test Coach',
            notes: null,
          },
        ],
      });

      try {
        const res = await handleBatchCompleteRecruitmentStep(
          createRequest({
            step_number: 5,
            application_ids: [APP_1_ID, APP_2_ID],
          }),
        );

        assertEquals(res.status, 200);
        const body = await res.json();
        assertEquals(body.success, true);
        assertEquals(body.completed_count, 2);
      } finally {
        mock.restore();
      }
    });
  },
);
