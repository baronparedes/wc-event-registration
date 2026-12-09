import { assertEquals } from '@std/assert';

import { createMemberLookupToken } from '@/shared/memberLookupToken.ts';

import { handleSubmitServiceExcuse } from '../handler.ts';

const ORIGIN = 'https://app.example.com';
const USER_ID = '11111111-1111-4111-8111-111111111111';
const EXCUSE_ID = '22222222-2222-4222-8222-222222222222';
const TOKEN_SECRET = 'test-token-secret-must-be-long-enough-32-chars';
let requestNumber = 0;

async function withEnv(run: () => Promise<void>) {
  const names = [
    'SUPABASE_URL',
    'SUPABASE_SERVICE_ROLE_KEY',
    'ALLOWED_ORIGINS',
    'EDGE_TOKEN_ENCRYPTION_SECRET',
  ];
  const previous = new Map(names.map((name) => [name, Deno.env.get(name)]));
  Deno.env.set('SUPABASE_URL', 'https://example.supabase.co');
  Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'test-service-role-key');
  Deno.env.set('ALLOWED_ORIGINS', ORIGIN);
  Deno.env.set('EDGE_TOKEN_ENCRYPTION_SECRET', TOKEN_SECRET);
  try {
    await run();
  } finally {
    for (const [name, value] of previous) {
      if (value === undefined) Deno.env.delete(name);
      else Deno.env.set(name, value);
    }
  }
}

function request(body: unknown, authHeader?: string) {
  const headers: Record<string, string> = {
    origin: ORIGIN,
    'content-type': 'application/json',
    'x-forwarded-for': `203.0.113.${++requestNumber}`,
  };
  if (authHeader) {
    headers.authorization = authHeader;
  }
  return new Request('https://example.functions/submit-service-excuse', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
}

function mockFetch(
  options: {
    user?: unknown;
    roleUsers?: Array<{ email: string | null; role: string | null }>;
    adminRows?: Array<{ auth_user_id: string | null }>;
    appSettingValue?: unknown;
    broadcastNotificationId?: string | null;
    broadcastError?: boolean;
    notificationRecipients?: Array<{ user_id: string }>;
    pushSubscriptions?: Array<{
      id: string;
      user_id: string;
      endpoint: string;
      auth_key: string;
      p256dh_key: string;
    }>;
    existingExcuse?: unknown;
    existingLongLeaves?: Array<{
      id: string;
      status: string;
      start_date?: string | null;
      end_date?: string | null;
      request_date: string;
    }>;
    insertedExcuse?: unknown;
    updatedExcuse?: unknown;
    failPath?: string;
  } = {},
) {
  const originalFetch = globalThis.fetch;
  const calls: Array<{ path: string; url: URL; body: unknown; method: string }> = [];
  globalThis.fetch = (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input.toString());
    const method = init?.method ?? 'GET';
    calls.push({
      path: url.pathname,
      url,
      method,
      body: init?.body ? (JSON.parse(String(init.body)) as unknown) : null,
    });
    if (url.pathname === options.failPath) {
      return Promise.resolve(Response.json({ message: 'write failed' }, { status: 500 }));
    }
    if (url.pathname === '/rest/v1/app_settings') {
      if (options.appSettingValue === undefined) {
        return Promise.resolve(Response.json(null));
      }
      return Promise.resolve(Response.json({ value: options.appSettingValue }));
    }
    if (url.pathname === '/rest/v1/users') {
      if (url.searchParams.get('select') === 'email,role') {
        return Promise.resolve(Response.json(options.roleUsers ?? []));
      }
      return Promise.resolve(
        Response.json(
          options.user === undefined
            ? { id: USER_ID, member_id: 'MEM-1001', full_name: 'Jane Doe', is_active: true }
            : options.user,
        ),
      );
    }
    if (url.pathname === '/rest/v1/admins') {
      return Promise.resolve(Response.json(options.adminRows ?? []));
    }
    if (url.pathname === '/rest/v1/rpc/broadcast_app_notification') {
      if (options.broadcastError) {
        return Promise.resolve(Response.json({ message: 'broadcast failed' }, { status: 500 }));
      }
      return Promise.resolve(
        Response.json(
          options.broadcastNotificationId === undefined
            ? 'notif-1'
            : options.broadcastNotificationId,
        ),
      );
    }
    if (url.pathname === '/rest/v1/app_notification_recipients') {
      return Promise.resolve(Response.json(options.notificationRecipients ?? []));
    }
    if (url.pathname === '/rest/v1/user_push_subscriptions') {
      return Promise.resolve(Response.json(options.pushSubscriptions ?? []));
    }
    if (url.pathname === '/rest/v1/rpc/enqueue_email_notification') {
      return Promise.resolve(Response.json(101));
    }
    if (url.pathname === '/functions/v1/cron-process-email-queue') {
      return Promise.resolve(Response.json({ success: true }));
    }
    if (url.pathname === '/rest/v1/service_excuse_requests') {
      if (method === 'GET') {
        if (url.searchParams.get('is_long_leave') === 'eq.true') {
          return Promise.resolve(Response.json(options.existingLongLeaves ?? []));
        }
        return Promise.resolve(Response.json(options.existingExcuse ?? null));
      }
      if (method === 'POST') {
        return Promise.resolve(
          Response.json(
            options.insertedExcuse ?? {
              id: EXCUSE_ID,
              user_id: USER_ID,
              member_id: 'MEM-1001',
              request_date: '2026-10-18',
              services: ['All Services'],
              reason: 'Traveling',
              status: 'approved',
            },
          ),
        );
      }
      if (method === 'PATCH') {
        return Promise.resolve(
          Response.json(
            options.updatedExcuse ?? {
              id: EXCUSE_ID,
              user_id: USER_ID,
              member_id: 'MEM-1001',
              request_date: '2026-10-18',
              services: ['1st Service'],
              reason: 'Updated reason',
              status: 'approved',
            },
          ),
        );
      }
    }
    if (url.pathname === '/rest/v1/approval_requests' && method === 'POST') {
      return Promise.resolve(Response.json({ id: 'appr-1', access_token: 'token-xyz' }));
    }
    return Promise.resolve(new Response('Unexpected request', { status: 500 }));
  };
  return {
    calls,
    restore: () => {
      globalThis.fetch = originalFetch;
    },
  };
}

Deno.test('submit-service-excuse validates required fields and format', async () => {
  await withEnv(async () => {
    const fetchMock = mockFetch();
    try {
      // Missing member info
      const res1 = await handleSubmitServiceExcuse(
        request({
          request_date: '2026-10-18',
          services: ['All Services'],
        }),
      );
      assertEquals(res1.status, 400);

      // Invalid date format
      const res2 = await handleSubmitServiceExcuse(
        request({
          member_id: 'MEM-1001',
          request_date: '10-18-2026',
          services: ['All Services'],
        }),
      );
      assertEquals(res2.status, 400);

      // Empty services array
      const res3 = await handleSubmitServiceExcuse(
        request({
          member_id: 'MEM-1001',
          request_date: '2026-10-18',
          services: [],
        }),
      );
      assertEquals(res3.status, 400);

      assertEquals(fetchMock.calls, []);
    } finally {
      fetchMock.restore();
    }
  });
});

Deno.test('submit-service-excuse rejects invalid member_token', async () => {
  await withEnv(async () => {
    const fetchMock = mockFetch();
    try {
      const response = await handleSubmitServiceExcuse(
        request({
          member_token: 'mlt2.invalid.token',
          request_date: '2026-10-18',
          services: ['All Services'],
        }),
      );
      assertEquals(response.status, 400);
      const data = await response.json();
      assertEquals(data.error_code, 'INVALID_TOKEN');
      assertEquals(fetchMock.calls, []);
    } finally {
      fetchMock.restore();
    }
  });
});

Deno.test('submit-service-excuse successfully submits with member_token', async () => {
  await withEnv(async () => {
    const token = await createMemberLookupToken('MEM-1001', null);
    const fetchMock = mockFetch();
    try {
      const response = await handleSubmitServiceExcuse(
        request({
          member_token: token,
          request_date: '2026-10-18',
          services: ['All Services'],
          reason: 'Family event',
        }),
      );
      assertEquals(response.status, 200);
      const data = await response.json();
      assertEquals(data.success, true);
      assertEquals(data.excuse.id, EXCUSE_ID);
      assertEquals(data.excuse.member_id, 'MEM-1001');
    } finally {
      fetchMock.restore();
    }
  });
});

Deno.test('submit-service-excuse updates existing excuse request if already present', async () => {
  await withEnv(async () => {
    const fetchMock = mockFetch({
      existingExcuse: { id: EXCUSE_ID },
    });
    try {
      const response = await handleSubmitServiceExcuse(
        request({
          member_id: 'MEM-1001',
          request_date: '2026-10-18',
          services: ['1st Service'],
          reason: 'Updated reason',
        }),
      );
      assertEquals(response.status, 200);
      const data = await response.json();
      assertEquals(data.success, true);
      assertEquals(data.excuse.services, ['1st Service']);
    } finally {
      fetchMock.restore();
    }
  });
});

Deno.test('submit-service-excuse returns 404 when member is not found or inactive', async () => {
  await withEnv(async () => {
    const fetchMock = mockFetch({ user: null });
    try {
      const response = await handleSubmitServiceExcuse(
        request({
          member_id: 'UNKNOWN-999',
          request_date: '2026-10-18',
          services: ['All Services'],
        }),
      );
      assertEquals(response.status, 404);
      const data = await response.json();
      assertEquals(data.error_code, 'MEMBER_NOT_FOUND');
    } finally {
      fetchMock.restore();
    }
  });
});

Deno.test('submit-service-excuse rejects public unauthorized long leave requests', async () => {
  await withEnv(async () => {
    const fetchMock = mockFetch();
    try {
      const response = await handleSubmitServiceExcuse(
        request({
          user_id: USER_ID,
          start_date: '2026-11-01',
          end_date: '2026-11-29',
          is_long_leave: true,
          services: ['All Services'],
          reason: 'Extended mission trip',
        }),
      );
      assertEquals(response.status, 401);
      const data = await response.json();
      assertEquals(data.error_code, 'UNAUTHORIZED_LONG_LEAVE');
    } finally {
      fetchMock.restore();
    }
  });
});

Deno.test(
  'submit-service-excuse creates pending approval request for authorized long leave',
  async () => {
    await withEnv(async () => {
      const fetchMock = mockFetch();
      try {
        const response = await handleSubmitServiceExcuse(
          request(
            {
              user_id: USER_ID,
              start_date: '2026-11-01',
              end_date: '2026-11-29',
              is_long_leave: true,
              services: ['All Services'],
              reason: 'Extended mission trip',
              assigned_to_email: 'leader@example.com',
            },
            'Bearer valid-session-token',
          ),
        );
        assertEquals(response.status, 200);
        const data = await response.json();
        assertEquals(data.success, true);
        assertEquals(data.message, 'Long leave request submitted and is pending approval');

        // Check excuse insertion with pending status
        const excuseInsert = fetchMock.calls.find(
          (call) => call.path === '/rest/v1/service_excuse_requests' && call.method === 'POST',
        );
        assertEquals((excuseInsert?.body as Record<string, unknown>)?.status, 'pending');
        assertEquals((excuseInsert?.body as Record<string, unknown>)?.is_long_leave, true);

        // Check approval request insertion
        const approvalInsert = fetchMock.calls.find(
          (call) => call.path === '/rest/v1/approval_requests' && call.method === 'POST',
        );
        assertEquals(Boolean(approvalInsert), true);
        assertEquals(
          (approvalInsert?.body as Record<string, unknown>)?.assigned_to_email,
          'leader@example.com',
        );
        assertEquals(
          (approvalInsert?.body as Record<string, unknown>)?.title,
          'Long Leave Request',
        );
      } finally {
        fetchMock.restore();
      }
    });
  },
);

Deno.test(
  'submit-service-excuse rejects long leave shorter than configured minimum duration',
  async () => {
    await withEnv(async () => {
      const fetchMock = mockFetch();
      try {
        const response = await handleSubmitServiceExcuse(
          request(
            {
              user_id: USER_ID,
              start_date: '2026-11-01',
              end_date: '2026-11-15', // only 14 days (< 28 default min_days)
              is_long_leave: true,
              services: ['9AM'],
              reason: 'Short trip',
            },
            'Bearer valid-session-token',
          ),
        );
        assertEquals(response.status, 400);
        const data = await response.json();
        assertEquals(data.error_code, 'LONG_LEAVE_TOO_SHORT');
      } finally {
        fetchMock.restore();
      }
    });
  },
);

Deno.test(
  'submit-service-excuse notifies OICs via In-App and Email on long leave submission with /admin/approvals target',
  async () => {
    await withEnv(async () => {
      const fetchMock = mockFetch({
        roleUsers: [
          { email: 'oic1@example.com', role: 'OIC' },
          { email: 'oic2@example.com', role: 'Prayer Coach, OIC' },
          { email: 'usher@example.com', role: 'Usher' },
        ],
      });
      try {
        const response = await handleSubmitServiceExcuse(
          request(
            {
              user_id: USER_ID,
              start_date: '2026-11-01',
              end_date: '2026-11-29',
              is_long_leave: true,
              services: ['9AM', '12NN'],
              reason: 'Family sabbatical',
            },
            'Bearer valid-session-token',
          ),
        );
        assertEquals(response.status, 200);

        const broadcastCall = fetchMock.calls.find(
          (call) => call.path === '/rest/v1/rpc/broadcast_app_notification',
        );
        assertEquals(Boolean(broadcastCall), true);
        const broadcastBody = broadcastCall?.body as Record<string, unknown>;
        assertEquals(broadcastBody.p_target_type, 'role');
        assertEquals(broadcastBody.p_target_role, 'OIC');
        assertEquals(broadcastBody.p_target_roles, ['OIC']);
        assertEquals(broadcastBody.p_target_url, '/admin/approvals');

        const emailCalls = fetchMock.calls.filter(
          (call) => call.path === '/rest/v1/rpc/enqueue_email_notification',
        );
        assertEquals(emailCalls.length, 2);
        const recipients = emailCalls.map(
          (call) =>
            ((call.body as Record<string, unknown>).payload as Record<string, unknown>).recipient,
        );
        assertEquals(recipients.sort(), ['oic1@example.com', 'oic2@example.com']);
        const firstPayload = (emailCalls[0].body as Record<string, unknown>).payload as Record<
          string,
          unknown
        >;
        assertEquals(firstPayload.template_slug, 'long-leave-request-notification');
        assertEquals(
          (firstPayload.metadata as Record<string, unknown>).action_url,
          'https://welcomehub.app/admin/approvals',
        );
      } finally {
        fetchMock.restore();
      }
    });
  },
);

Deno.test(
  'submit-service-excuse respects custom notification_recipient_roles and deduplicates assigned_to_email',
  async () => {
    await withEnv(async () => {
      const fetchMock = mockFetch({
        appSettingValue: {
          min_days: 28,
          min_weeks: 4,
          require_sunday_dates: true,
          notification_recipient_roles: ['OIC', 'VMT Support'],
        },
        roleUsers: [
          { email: 'leader@example.com', role: 'OIC' },
          { email: 'vmt@example.com', role: 'VMT Support' },
        ],
      });
      try {
        const response = await handleSubmitServiceExcuse(
          request(
            {
              user_id: USER_ID,
              start_date: '2026-11-01',
              end_date: '2026-11-29',
              is_long_leave: true,
              services: ['9AM'],
              reason: 'Relocation',
              assigned_to_email: 'leader@example.com',
            },
            'Bearer valid-session-token',
          ),
        );
        assertEquals(response.status, 200);

        const broadcastCall = fetchMock.calls.find(
          (call) => call.path === '/rest/v1/rpc/broadcast_app_notification',
        );
        assertEquals((broadcastCall?.body as Record<string, unknown>).p_target_roles, [
          'OIC',
          'VMT Support',
        ]);

        // leader@example.com gets approval-review-request only; vmt@example.com gets long-leave-request-notification
        const emailCalls = fetchMock.calls.filter(
          (call) => call.path === '/rest/v1/rpc/enqueue_email_notification',
        );
        const longLeaveEmails = emailCalls.filter(
          (call) =>
            ((call.body as Record<string, unknown>).payload as Record<string, unknown>)
              .template_slug === 'long-leave-request-notification',
        );
        assertEquals(longLeaveEmails.length, 1);
        assertEquals(
          ((longLeaveEmails[0].body as Record<string, unknown>).payload as Record<string, unknown>)
            .recipient,
          'vmt@example.com',
        );
      } finally {
        fetchMock.restore();
      }
    });
  },
);

Deno.test(
  'submit-service-excuse does not dispatch OIC long leave notifications for single-day excuses',
  async () => {
    await withEnv(async () => {
      const fetchMock = mockFetch({
        roleUsers: [{ email: 'oic@example.com', role: 'OIC' }],
      });
      try {
        const response = await handleSubmitServiceExcuse(
          request({
            member_id: 'MEM-1001',
            request_date: '2026-10-18',
            services: ['9AM'],
            reason: 'Doctor appointment',
          }),
        );
        assertEquals(response.status, 200);

        const broadcastCall = fetchMock.calls.find(
          (call) => call.path === '/rest/v1/rpc/broadcast_app_notification',
        );
        assertEquals(broadcastCall, undefined);
      } finally {
        fetchMock.restore();
      }
    });
  },
);

Deno.test('submit-service-excuse succeeds even when OIC notification broadcast fails', async () => {
  await withEnv(async () => {
    const fetchMock = mockFetch({
      broadcastError: true,
      roleUsers: [{ email: 'oic@example.com', role: 'OIC' }],
    });
    try {
      const response = await handleSubmitServiceExcuse(
        request(
          {
            user_id: USER_ID,
            start_date: '2026-11-01',
            end_date: '2026-11-29',
            is_long_leave: true,
            services: ['All Services'],
            reason: 'Out of town',
          },
          'Bearer valid-session-token',
        ),
      );
      assertEquals(response.status, 200);
      const data = await response.json();
      assertEquals(data.success, true);

      // Email still dispatched even though broadcast failed
      const emailCalls = fetchMock.calls.filter(
        (call) => call.path === '/rest/v1/rpc/enqueue_email_notification',
      );
      assertEquals(emailCalls.length, 1);
    } finally {
      fetchMock.restore();
    }
  });
});

Deno.test(
  'submit-service-excuse blocks overlapping pending or approved long leave requests with 409',
  async () => {
    await withEnv(async () => {
      const fetchMock = mockFetch({
        existingLongLeaves: [
          {
            id: 'existing-long-leave-1',
            status: 'pending',
            start_date: '2026-11-01',
            end_date: '2026-11-29',
            request_date: '2026-11-01',
          },
        ],
        roleUsers: [{ email: 'oic@example.com', role: 'OIC' }],
      });
      try {
        const response = await handleSubmitServiceExcuse(
          request(
            {
              user_id: USER_ID,
              start_date: '2026-11-15',
              end_date: '2026-12-13',
              is_long_leave: true,
              services: ['9AM'],
              reason: 'Overlapping leave',
            },
            'Bearer valid-session-token',
          ),
        );
        assertEquals(response.status, 409);
        const data = await response.json();
        assertEquals(data.success, false);
        assertEquals(data.error_code, 'OVERLAPPING_LONG_LEAVE');
        assertEquals(
          data.error,
          'You already have a pending long leave request covering 2026-11-01 to 2026-11-29. Please cancel it first before submitting a new request.',
        );

        // Must not insert excuse, create approval, or notify OICs
        assertEquals(
          fetchMock.calls.some(
            (call) => call.path === '/rest/v1/service_excuse_requests' && call.method === 'POST',
          ),
          false,
        );
        assertEquals(
          fetchMock.calls.some((call) => call.path === '/rest/v1/approval_requests'),
          false,
        );
        assertEquals(
          fetchMock.calls.some((call) => call.path === '/rest/v1/rpc/broadcast_app_notification'),
          false,
        );
      } finally {
        fetchMock.restore();
      }
    });
  },
);

Deno.test(
  'submit-service-excuse allows non-overlapping long leave when another active long leave exists',
  async () => {
    await withEnv(async () => {
      const fetchMock = mockFetch({
        existingLongLeaves: [
          {
            id: 'existing-long-leave-1',
            status: 'approved',
            start_date: '2026-09-06',
            end_date: '2026-10-04',
            request_date: '2026-09-06',
          },
        ],
      });
      try {
        const response = await handleSubmitServiceExcuse(
          request(
            {
              user_id: USER_ID,
              start_date: '2026-11-01',
              end_date: '2026-11-29',
              is_long_leave: true,
              services: ['9AM'],
              reason: 'Separate November leave',
            },
            'Bearer valid-session-token',
          ),
        );
        assertEquals(response.status, 200);
        const data = await response.json();
        assertEquals(data.success, true);
      } finally {
        fetchMock.restore();
      }
    });
  },
);
