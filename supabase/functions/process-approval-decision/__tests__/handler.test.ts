import { assertEquals } from '@std/assert';

import { handleProcessApprovalDecision } from '../handler.ts';

const ORIGIN = 'https://app.example.com';
const APPROVAL_ID = '33333333-3333-4333-8333-333333333333';
const VALID_TOKEN = 'test-approval-token-hex-string';
let requestNumber = 0;

async function withEnv(run: () => Promise<void>) {
  const names = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'ALLOWED_ORIGINS', 'LOCAL_BROADCAST'];
  const previous = new Map(names.map((name) => [name, Deno.env.get(name)]));
  Deno.env.set('SUPABASE_URL', 'https://example.supabase.co');
  Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'test-service-role-key');
  Deno.env.set('ALLOWED_ORIGINS', ORIGIN);
  Deno.env.set('LOCAL_BROADCAST', 'true');
  try {
    await run();
  } finally {
    for (const [name, value] of previous) {
      if (value === undefined) Deno.env.delete(name);
      else Deno.env.set(name, value);
    }
  }
}

function createRequest(body: unknown, authHeader?: string) {
  const headers: Record<string, string> = {
    origin: ORIGIN,
    'content-type': 'application/json',
    'x-forwarded-for': `203.0.113.${++requestNumber}`,
  };
  if (authHeader) {
    headers.authorization = authHeader;
  }
  return new Request('https://example.functions/process-approval-decision', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
}

function mockFetch(
  options: {
    approvalRecord?: unknown;
    formSubmission?: unknown;
    serviceExcuse?: unknown;
    recruitmentApplication?: unknown;
    recruitmentSettings?: unknown;
    rpcResult?: unknown;
    failRpc?: boolean;
    failMetadataUpdate?: boolean;
    authUser?: { id: string; email?: string | null } | null;
    adminRecord?: { id: string; role: string } | null;
    adminPermissions?: Array<{ permission: string }>;
    publicUsers?: Array<{ id: string; email: string | null; role?: string | null }>;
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

    if (url.pathname === '/auth/v1/user') {
      if (options.authUser) {
        return Promise.resolve(Response.json(options.authUser));
      }
      return Promise.resolve(Response.json({ message: 'Invalid JWT' }, { status: 401 }));
    }

    if (url.pathname === '/rest/v1/admins') {
      if (options.adminRecord === null) {
        return Promise.resolve(
          Response.json({ code: 'PGRST116', message: 'No rows found' }, { status: 406 }),
        );
      }
      return Promise.resolve(
        Response.json(options.adminRecord ?? { id: 'admin-row-1', role: 'admin' }),
      );
    }

    if (url.pathname === '/rest/v1/admin_role_permissions') {
      return Promise.resolve(
        Response.json(options.adminPermissions ?? [{ permission: 'canWriteAdminData' }]),
      );
    }

    if (url.pathname === '/rest/v1/users') {
      return Promise.resolve(Response.json(options.publicUsers ?? []));
    }

    if (url.pathname === '/rest/v1/approval_requests' && method === 'PATCH') {
      if (options.failMetadataUpdate) {
        return Promise.resolve(
          Response.json({ message: 'Metadata update failed' }, { status: 500 }),
        );
      }
      return Promise.resolve(Response.json({ id: APPROVAL_ID }));
    }

    if (url.pathname === '/rest/v1/approval_requests') {
      return Promise.resolve(
        Response.json(
          options.approvalRecord === undefined
            ? {
                id: APPROVAL_ID,
                entity_type: 'form_submission',
                entity_id: '44444444-4444-4444-8444-444444444444',
                status: 'pending',
                title: 'Volunteer Application',
                summary: 'New application from Jane Doe',
                requester_name: 'Jane Doe',
                requester_email: 'jane@example.com',
                assigned_to_email: 'lead@example.com',
                access_token: VALID_TOKEN,
                token_expires_at: new Date(Date.now() + 86400000 * 7).toISOString(),
                metadata: {},
                created_at: new Date().toISOString(),
              }
            : options.approvalRecord,
        ),
      );
    }

    if (url.pathname === '/rest/v1/form_submissions') {
      return Promise.resolve(
        Response.json(
          options.formSubmission ?? {
            id: '44444444-4444-4444-8444-444444444444',
            status: 'pending_approval',
            source: 'public',
            submitted_at: new Date().toISOString(),
            forms: { id: 'form-1', title: 'Volunteer Application' },
            form_submission_answers: [],
          },
        ),
      );
    }

    if (url.pathname === '/rest/v1/service_excuse_requests') {
      return Promise.resolve(
        Response.json(
          options.serviceExcuse ?? {
            id: '55555555-5555-4555-8555-555555555555',
            status: 'pending',
            start_date: '2026-11-01',
            end_date: '2026-11-29',
            is_long_leave: true,
            services: ['All Services'],
            reason: 'Extended family mission',
            users: { full_name: 'John Doe', email: 'john@example.com' },
          },
        ),
      );
    }

    if (url.pathname === '/rest/v1/recruitment_applications') {
      return Promise.resolve(
        Response.json(
          options.recruitmentApplication ?? {
            id: '44444444-4444-4444-8444-444444444444',
            full_name: 'Jane Doe',
            nickname: 'Janey',
            email: 'jane@example.com',
            phone: '+639171234567',
            desired_role: 'Usher',
            avatar_object_key: 'avatars/applicant.jpg',
            dgroup_info: { leader_name: 'Leader Name' },
          },
        ),
      );
    }

    if (url.pathname === '/rest/v1/app_settings') {
      return Promise.resolve(
        Response.json({
          value: options.recruitmentSettings ?? {
            endorsement_questions: [
              {
                id: 'eq_1',
                field_key: 'attendance',
                label: 'Attendance',
                field_type: 'radio',
                is_required: true,
                is_active: true,
                options: [
                  { label: 'Weekly', value: 'weekly' },
                  { label: 'Monthly', value: 'monthly' },
                ],
              },
              {
                id: 'eq_2',
                field_key: 'known_for',
                label: 'Known for service',
                field_type: 'boolean',
                is_required: false,
                is_active: true,
                options: [],
              },
              {
                id: 'eq_3',
                field_key: 'rating',
                label: 'Rating',
                field_type: 'rating',
                is_required: true,
                is_active: true,
                options: [],
                validation_rules: { min: 1, max: 3 },
              },
            ],
          },
        }),
      );
    }

    if (url.pathname === '/rest/v1/rpc/apply_approval_decision') {
      if (options.failRpc) {
        return Promise.resolve(Response.json({ message: 'Database RPC failure' }, { status: 500 }));
      }
      return Promise.resolve(
        Response.json(
          options.rpcResult ?? {
            success: true,
            approval_id: APPROVAL_ID,
            status: 'approved',
            final_decision: 'approved',
          },
        ),
      );
    }

    if (url.pathname === '/rest/v1/rpc/delegate_approval_request') {
      return Promise.resolve(
        Response.json({
          success: true,
          approval_id: APPROVAL_ID,
          assigned_to_email: 'slod.reviewer@example.com',
          access_token: VALID_TOKEN,
          title: 'Long Leave Request',
          requester_name: 'Jane Doe',
        }),
      );
    }

    return Promise.resolve(Response.json({}));
  };

  return {
    calls,
    restore() {
      globalThis.fetch = originalFetch;
    },
  };
}

Deno.test('process-approval-decision rejects missing token and approval_id', async () => {
  await withEnv(async () => {
    const res = await handleProcessApprovalDecision(
      createRequest({
        action: 'get_review_data',
      }),
    );
    assertEquals(res.status, 400);
    const body = await res.json();
    assertEquals(body.success, false);
  });
});

Deno.test(
  'process-approval-decision get_review_data returns 404 when request not found',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({ approvalRecord: null });
      try {
        const res = await handleProcessApprovalDecision(
          createRequest({
            action: 'get_review_data',
            token: 'nonexistent-token',
          }),
        );
        assertEquals(res.status, 404);
        const body = await res.json();
        assertEquals(body.success, false);
        assertEquals(body.error_code, 'NOT_FOUND');
      } finally {
        mock.restore();
      }
    });
  },
);

Deno.test(
  'process-approval-decision get_review_data returns approval and entity details',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch();
      try {
        const res = await handleProcessApprovalDecision(
          createRequest({
            action: 'get_review_data',
            token: VALID_TOKEN,
          }),
        );
        assertEquals(res.status, 200);
        const body = await res.json();
        assertEquals(body.success, true);
        assertEquals(body.approval.title, 'Volunteer Application');
        assertEquals(body.approval.status, 'pending');
        assertEquals(body.approval.is_expired, false);
        assertEquals(body.entity_details.id, '44444444-4444-4444-8444-444444444444');
      } finally {
        mock.restore();
      }
    });
  },
);

Deno.test(
  'process-approval-decision returns recruitment details and endorsement fields for leader review',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({
        approvalRecord: {
          id: APPROVAL_ID,
          entity_type: 'recruitment_endorsement',
          entity_id: '44444444-4444-4444-8444-444444444444',
          status: 'pending',
          title: 'DGroup Leader Endorsement',
          requester_name: 'Jane Doe',
          access_token: VALID_TOKEN,
          token_expires_at: new Date(Date.now() + 86400000).toISOString(),
          metadata: {
            attestation_answers: { attendance: 'weekly' },
            avatar_object_key: 'avatars/applicant.jpg',
          },
        },
      });
      try {
        const res = await handleProcessApprovalDecision(
          createRequest({ action: 'get_review_data', token: VALID_TOKEN }),
        );

        assertEquals(res.status, 200);
        const body = await res.json();
        assertEquals(body.approval.requester_avatar_object_key, 'avatars/applicant.jpg');
        assertEquals(body.entity_details.full_name, 'Jane Doe');
        assertEquals(body.entity_details.avatar_object_key, 'avatars/applicant.jpg');
        assertEquals(body.entity_details.desired_role, 'Usher');
        assertEquals(body.entity_details.endorsement_questions.length, 3);
        assertEquals(body.entity_details.attestation_answers, { attendance: 'weekly' });
      } finally {
        mock.restore();
      }
    });
  },
);

Deno.test(
  'process-approval-decision submit_decision rejects already decided requests with 409',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({
        approvalRecord: {
          id: APPROVAL_ID,
          entity_type: 'form_submission',
          entity_id: '44444444-4444-4444-8444-444444444444',
          status: 'approved',
          title: 'Volunteer Application',
          requester_name: 'Jane Doe',
          access_token: VALID_TOKEN,
          token_expires_at: new Date(Date.now() + 86400000).toISOString(),
          decided_at: new Date().toISOString(),
        },
      });
      try {
        const res = await handleProcessApprovalDecision(
          createRequest({
            action: 'submit_decision',
            token: VALID_TOKEN,
            decision: 'approved',
          }),
        );
        assertEquals(res.status, 409);
        const body = await res.json();
        assertEquals(body.already_decided, true);
        assertEquals(body.status, 'approved');
      } finally {
        mock.restore();
      }
    });
  },
);

Deno.test('process-approval-decision submit_decision rejects expired tokens with 410', async () => {
  await withEnv(async () => {
    const mock = mockFetch({
      approvalRecord: {
        id: APPROVAL_ID,
        entity_type: 'form_submission',
        entity_id: '44444444-4444-4444-8444-444444444444',
        status: 'pending',
        title: 'Volunteer Application',
        requester_name: 'Jane Doe',
        access_token: VALID_TOKEN,
        token_expires_at: new Date(Date.now() - 86400000).toISOString(), // expired yesterday
      },
    });
    try {
      const res = await handleProcessApprovalDecision(
        createRequest({
          action: 'submit_decision',
          token: VALID_TOKEN,
          decision: 'approved',
        }),
      );
      assertEquals(res.status, 410);
      const body = await res.json();
      assertEquals(body.expired, true);
    } finally {
      mock.restore();
    }
  });
});

Deno.test(
  'process-approval-decision submit_decision does not trigger outcome email if submission decision is still pending',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({
        rpcResult: {
          success: true,
          approval_id: APPROVAL_ID,
          status: 'approved',
          final_decision: null,
        },
      });
      try {
        const res = await handleProcessApprovalDecision(
          createRequest({
            action: 'submit_decision',
            token: VALID_TOKEN,
            decision: 'approved',
            notes: 'Field approved, but awaiting other approvers.',
            reviewer_email: 'leader@example.com',
          }),
        );
        assertEquals(res.status, 200);
        const body = await res.json();
        assertEquals(body.success, true);
        assertEquals(body.status, 'approved');

        // Outcome email should NOT be queued when other approvers are still pending
        const emailCall = mock.calls.find(
          (c) => c.path === '/rest/v1/rpc/enqueue_email_notification',
        );
        assertEquals(Boolean(emailCall), false);
      } finally {
        mock.restore();
      }
    });
  },
);

Deno.test(
  'process-approval-decision submit_decision successfully approves and triggers notification when final decision reached',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({
        rpcResult: {
          success: true,
          approval_id: APPROVAL_ID,
          status: 'approved',
          final_decision: 'approved',
        },
      });
      try {
        const res = await handleProcessApprovalDecision(
          createRequest({
            action: 'submit_decision',
            token: VALID_TOKEN,
            decision: 'approved',
            notes: 'Great background check and recommendations.',
            reviewer_email: 'leader@example.com',
          }),
        );
        assertEquals(res.status, 200);
        const body = await res.json();
        assertEquals(body.success, true);
        assertEquals(body.status, 'approved');

        // Verify RPC was called
        const rpcCall = mock.calls.find((c) => c.path === '/rest/v1/rpc/apply_approval_decision');
        assertEquals(Boolean(rpcCall), true);

        // Verify outcome email was enqueued
        const emailCall = mock.calls.find(
          (c) => c.path === '/rest/v1/rpc/enqueue_email_notification',
        );
        assertEquals(Boolean(emailCall), true);
      } finally {
        mock.restore();
      }
    });
  },
);

Deno.test(
  'process-approval-decision persists recruitment endorsement answers before applying the decision',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({
        approvalRecord: {
          id: APPROVAL_ID,
          entity_type: 'recruitment_endorsement',
          entity_id: '44444444-4444-4444-8444-444444444444',
          status: 'pending',
          title: 'DGroup Leader Endorsement',
          requester_name: 'Jane Doe',
          access_token: VALID_TOKEN,
          token_expires_at: new Date(Date.now() + 86400000).toISOString(),
          metadata: { source: 'recruitment' },
        },
      });
      try {
        const res = await handleProcessApprovalDecision(
          createRequest({
            action: 'submit_decision',
            token: VALID_TOKEN,
            decision: 'approved',
            attestation_answers: { attendance: 'weekly', known_for: true, rating: 3 },
          }),
        );

        assertEquals(res.status, 200);
        const metadataCall = mock.calls.find(
          (call) => call.path === '/rest/v1/approval_requests' && call.method === 'PATCH',
        );
        assertEquals(metadataCall?.body, {
          metadata: {
            source: 'recruitment',
            attestation_answers: { attendance: 'weekly', known_for: true, rating: 3 },
          },
        });
        assertEquals(
          mock.calls.some((call) => call.path === '/rest/v1/rpc/apply_approval_decision'),
          true,
        );
      } finally {
        mock.restore();
      }
    });
  },
);

Deno.test(
  'process-approval-decision does not apply the decision when endorsement answers cannot be saved',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({
        approvalRecord: {
          id: APPROVAL_ID,
          entity_type: 'recruitment_endorsement',
          entity_id: '44444444-4444-4444-8444-444444444444',
          status: 'pending',
          title: 'DGroup Leader Endorsement',
          requester_name: 'Jane Doe',
          access_token: VALID_TOKEN,
          token_expires_at: new Date(Date.now() + 86400000).toISOString(),
          metadata: {},
        },
        failMetadataUpdate: true,
      });
      try {
        const res = await handleProcessApprovalDecision(
          createRequest({
            action: 'submit_decision',
            token: VALID_TOKEN,
            decision: 'approved',
            attestation_answers: { attendance: 'weekly', rating: 3 },
          }),
        );

        assertEquals(res.status, 500);
        assertEquals(
          mock.calls.some((call) => call.path === '/rest/v1/rpc/apply_approval_decision'),
          false,
        );
      } finally {
        mock.restore();
      }
    });
  },
);

Deno.test(
  'process-approval-decision rejects missing, unknown, and invalid endorsement answers before persisting',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({
        approvalRecord: {
          id: APPROVAL_ID,
          entity_type: 'recruitment_endorsement',
          entity_id: '44444444-4444-4444-8444-444444444444',
          status: 'pending',
          title: 'DGroup Leader Endorsement',
          requester_name: 'Jane Doe',
          access_token: VALID_TOKEN,
          token_expires_at: new Date(Date.now() + 86400000).toISOString(),
          metadata: {},
        },
      });
      try {
        for (const answers of [
          { attendance: 'weekly', known_for: true },
          { attendance: 'weekly', known_for: true, rating: 3, unexpected: 'value' },
          { attendance: 'weekly', known_for: true, rating: 4 },
        ]) {
          const res = await handleProcessApprovalDecision(
            createRequest({
              action: 'submit_decision',
              token: VALID_TOKEN,
              decision: 'approved',
              attestation_answers: answers,
            }),
          );
          assertEquals(res.status, 400);
        }

        assertEquals(
          mock.calls.some(
            (call) => call.path === '/rest/v1/approval_requests' && call.method === 'PATCH',
          ),
          false,
        );
        assertEquals(
          mock.calls.some((call) => call.path === '/rest/v1/rpc/apply_approval_decision'),
          false,
        );
      } finally {
        mock.restore();
      }
    });
  },
);

Deno.test(
  'process-approval-decision submit_decision successfully rejects request with notes and notifies requester',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({
        rpcResult: {
          success: true,
          approval_id: APPROVAL_ID,
          status: 'rejected',
          final_decision: 'rejected',
        },
      });
      try {
        const res = await handleProcessApprovalDecision(
          createRequest({
            action: 'submit_decision',
            token: VALID_TOKEN,
            decision: 'rejected',
            notes: 'Application does not meet current scheduling criteria.',
            reviewer_email: 'leader@example.com',
          }),
        );
        assertEquals(res.status, 200);
        const body = await res.json();
        assertEquals(body.success, true);
        assertEquals(body.status, 'rejected');

        // Verify outcome email was enqueued on rejection
        const emailCall = mock.calls.find(
          (c) => c.path === '/rest/v1/rpc/enqueue_email_notification',
        );
        assertEquals(Boolean(emailCall), true);
      } finally {
        mock.restore();
      }
    });
  },
);

Deno.test('process-approval-decision delegate_approval requires assigned_to_email', async () => {
  await withEnv(async () => {
    const res = await handleProcessApprovalDecision(
      createRequest({
        action: 'delegate_approval',
        approval_id: APPROVAL_ID,
      }),
    );
    assertEquals(res.status, 400);
    const body = await res.json();
    assertEquals(body.success, false);
  });
});

Deno.test('process-approval-decision delegate_approval calls RPC and returns success', async () => {
  await withEnv(async () => {
    const mock = mockFetch({
      authUser: { id: 'auth-admin-1', email: 'admin@example.com' },
      adminRecord: { id: 'admin-row-1', role: 'admin' },
    });
    try {
      const res = await handleProcessApprovalDecision(
        createRequest(
          {
            action: 'delegate_approval',
            approval_id: APPROVAL_ID,
            assigned_to_email: 'slod.reviewer@example.com',
          },
          'Bearer valid-admin-jwt',
        ),
      );
      assertEquals(res.status, 200);
      const body = await res.json();
      assertEquals(body.success, true);
      assertEquals(body.assigned_to_email, 'slod.reviewer@example.com');

      const rpcCall = mock.calls.find((c) => c.path === '/rest/v1/rpc/delegate_approval_request');
      assertEquals(Boolean(rpcCall), true);
    } finally {
      mock.restore();
    }
  });
});

Deno.test(
  'process-approval-decision rejects unauthenticated delegate_approval and approval_id decisions',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch();
      try {
        const delegateRes = await handleProcessApprovalDecision(
          createRequest({
            action: 'delegate_approval',
            approval_id: APPROVAL_ID,
            assigned_to_email: 'slod.reviewer@example.com',
          }),
        );
        assertEquals(delegateRes.status, 401);

        const decideRes = await handleProcessApprovalDecision(
          createRequest({
            action: 'submit_decision',
            approval_id: APPROVAL_ID,
            decision: 'approved',
          }),
        );
        assertEquals(decideRes.status, 401);

        assertEquals(
          mock.calls.some((c) => c.path === '/rest/v1/rpc/apply_approval_decision'),
          false,
        );
      } finally {
        mock.restore();
      }
    });
  },
);

Deno.test(
  'process-approval-decision records authenticated admin email and resolved public.users id',
  async () => {
    await withEnv(async () => {
      const publicMemberId = '77777777-7777-4777-8777-777777777777';
      const mock = mockFetch({
        authUser: { id: 'auth-admin-1', email: 'Admin@Example.com' },
        adminRecord: { id: 'admin-row-1', role: 'admin' },
        publicUsers: [{ id: publicMemberId, email: 'admin@example.com' }],
        approvalRecord: {
          id: APPROVAL_ID,
          entity_type: 'service_excuse',
          entity_id: '55555555-5555-4555-8555-555555555555',
          status: 'pending',
          title: 'Long Leave Request',
          requester_name: 'Jane Doe',
          requester_email: 'jane@example.com',
          assigned_to_email: 'slod@example.com',
          access_token: VALID_TOKEN,
          token_expires_at: new Date(Date.now() + 86400000).toISOString(),
          metadata: {},
          created_at: new Date().toISOString(),
        },
      });
      try {
        const res = await handleProcessApprovalDecision(
          createRequest(
            {
              action: 'submit_decision',
              approval_id: APPROVAL_ID,
              decision: 'approved',
              reviewer_email: 'spoofed@example.com',
            },
            'Bearer valid-admin-jwt',
          ),
        );
        assertEquals(res.status, 200);

        const rpcCall = mock.calls.find((c) => c.path === '/rest/v1/rpc/apply_approval_decision');
        assertEquals(Boolean(rpcCall), true);
        assertEquals(rpcCall?.body, {
          p_approval_id: APPROVAL_ID,
          p_decision: 'approved',
          p_decision_notes: null,
          p_decided_by_user_id: publicMemberId,
          p_decided_by_email: 'admin@example.com',
        });
      } finally {
        mock.restore();
      }
    });
  },
);

Deno.test(
  'process-approval-decision records admin email with null user id when admin has no public.users profile',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({
        authUser: { id: 'auth-admin-2', email: 'superadmin@example.com' },
        adminRecord: { id: 'admin-row-2', role: 'super_admin' },
        publicUsers: [],
      });
      try {
        const res = await handleProcessApprovalDecision(
          createRequest(
            {
              action: 'submit_decision',
              approval_id: APPROVAL_ID,
              decision: 'approved',
            },
            'Bearer valid-superadmin-jwt',
          ),
        );
        assertEquals(res.status, 200);

        const rpcCall = mock.calls.find((c) => c.path === '/rest/v1/rpc/apply_approval_decision');
        assertEquals(rpcCall?.body, {
          p_approval_id: APPROVAL_ID,
          p_decision: 'approved',
          p_decision_notes: null,
          p_decided_by_user_id: null,
          p_decided_by_email: 'superadmin@example.com',
        });
      } finally {
        mock.restore();
      }
    });
  },
);

Deno.test(
  'process-approval-decision allows SLOD role with canReadAdminData to decide requests delegated to them',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({
        authUser: { id: 'auth-slod-1', email: 'oic.slod@example.com' },
        adminRecord: { id: 'admin-row-slod', role: 'slod' },
        adminPermissions: [{ permission: 'canReadAdminData' }],
        publicUsers: [],
        approvalRecord: {
          id: APPROVAL_ID,
          entity_type: 'service_excuse',
          entity_id: '44444444-4444-4444-8444-444444444444',
          status: 'pending',
          title: 'Long Leave Request',
          summary: 'Leave from 2026-11-01 to 2026-11-29',
          requester_name: 'Jane Doe',
          requester_email: 'jane@example.com',
          assigned_to_email: 'oic.slod@example.com',
          assigned_to_user_id: 'auth-slod-1',
          access_token: VALID_TOKEN,
          token_expires_at: new Date(Date.now() + 86_400_000).toISOString(),
          metadata: {},
        },
      });
      try {
        const res = await handleProcessApprovalDecision(
          createRequest(
            {
              action: 'submit_decision',
              approval_id: APPROVAL_ID,
              decision: 'approved',
              notes: 'Approved by delegated OIC',
            },
            'Bearer valid-slod-jwt',
          ),
        );
        assertEquals(res.status, 200);

        const rpcCall = mock.calls.find((c) => c.path === '/rest/v1/rpc/apply_approval_decision');
        assertEquals(rpcCall?.body, {
          p_approval_id: APPROVAL_ID,
          p_decision: 'approved',
          p_decision_notes: 'Approved by delegated OIC',
          p_decided_by_user_id: null,
          p_decided_by_email: 'oic.slod@example.com',
        });
      } finally {
        mock.restore();
      }
    });
  },
);

Deno.test(
  'process-approval-decision rejects SLOD role with 403 when request is not delegated to them',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({
        authUser: { id: 'auth-slod-1', email: 'oic.slod@example.com' },
        adminRecord: { id: 'admin-row-slod', role: 'slod' },
        adminPermissions: [{ permission: 'canReadAdminData' }],
        approvalRecord: {
          id: APPROVAL_ID,
          entity_type: 'service_excuse',
          entity_id: '44444444-4444-4444-8444-444444444444',
          status: 'pending',
          title: 'Long Leave Request',
          summary: 'Leave from 2026-11-01 to 2026-11-29',
          requester_name: 'Jane Doe',
          requester_email: 'jane@example.com',
          assigned_to_email: 'other.slod@example.com',
          assigned_to_user_id: 'auth-slod-2',
          access_token: VALID_TOKEN,
          token_expires_at: new Date(Date.now() + 86_400_000).toISOString(),
          metadata: {},
        },
      });
      try {
        const res = await handleProcessApprovalDecision(
          createRequest(
            {
              action: 'submit_decision',
              approval_id: APPROVAL_ID,
              decision: 'approved',
            },
            'Bearer valid-slod-jwt',
          ),
        );
        assertEquals(res.status, 403);
        const body = await res.json();
        assertEquals(body.error_code, 'FORBIDDEN_NOT_DELEGATED');
      } finally {
        mock.restore();
      }
    });
  },
);

Deno.test(
  'process-approval-decision rejects SLOD role when attempting to delegate an approval',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({
        authUser: { id: 'auth-slod-1', email: 'oic.slod@example.com' },
        adminRecord: { id: 'admin-row-slod', role: 'slod' },
        adminPermissions: [],
      });
      try {
        const res = await handleProcessApprovalDecision(
          createRequest(
            {
              action: 'delegate_approval',
              approval_id: APPROVAL_ID,
              assigned_to_email: 'other.slod@example.com',
            },
            'Bearer valid-slod-jwt',
          ),
        );
        assertEquals(res.status, 401);
      } finally {
        mock.restore();
      }
    });
  },
);

Deno.test(
  'process-approval-decision allows non-admin volunteer role holder to decide role-assigned approval',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({
        authUser: { id: 'auth-member-1', email: 'coach@example.com' },
        adminRecord: null,
        publicUsers: [
          {
            id: '77777777-7777-4777-8777-777777777777',
            email: 'coach@example.com',
            role: 'Prayer Coach, OIC',
          },
        ],
        approvalRecord: {
          id: APPROVAL_ID,
          entity_type: 'form_submission',
          entity_id: '44444444-4444-4444-8444-444444444444',
          status: 'pending',
          title: 'Ministry Form – Prayer Coach Approval',
          requester_name: 'Jane Doe',
          requester_email: 'jane@example.com',
          assigned_to_email: null,
          assigned_to_user_id: null,
          assigned_to_role: 'Prayer Coach',
          access_token: VALID_TOKEN,
          token_expires_at: new Date(Date.now() + 86_400_000).toISOString(),
          metadata: {},
        },
      });
      try {
        const res = await handleProcessApprovalDecision(
          createRequest(
            {
              action: 'submit_decision',
              approval_id: APPROVAL_ID,
              decision: 'approved',
            },
            'Bearer valid-member-jwt',
          ),
        );
        assertEquals(res.status, 200);
      } finally {
        mock.restore();
      }
    });
  },
);

Deno.test('process-approval-decision rejects non-assigned regular member with 403', async () => {
  await withEnv(async () => {
    const mock = mockFetch({
      authUser: { id: 'auth-member-2', email: 'usher@example.com' },
      adminRecord: null,
      publicUsers: [
        {
          id: '88888888-8888-4888-8888-888888888888',
          email: 'usher@example.com',
          role: 'Usher',
        },
      ],
      approvalRecord: {
        id: APPROVAL_ID,
        entity_type: 'form_submission',
        entity_id: '44444444-4444-4444-8444-444444444444',
        status: 'pending',
        title: 'Ministry Form – Prayer Coach Approval',
        requester_name: 'Jane Doe',
        requester_email: 'jane@example.com',
        assigned_to_email: null,
        assigned_to_user_id: null,
        assigned_to_role: 'Prayer Coach',
        access_token: VALID_TOKEN,
        token_expires_at: new Date(Date.now() + 86_400_000).toISOString(),
        metadata: {},
      },
    });
    try {
      const res = await handleProcessApprovalDecision(
        createRequest(
          {
            action: 'submit_decision',
            approval_id: APPROVAL_ID,
            decision: 'approved',
          },
          'Bearer valid-member-jwt',
        ),
      );
      assertEquals(res.status, 403);
      const data = await res.json();
      assertEquals(data.error_code, 'FORBIDDEN_NOT_DELEGATED');
    } finally {
      mock.restore();
    }
  });
});

Deno.test(
  'process-approval-decision rejects admin attempting to override a super_admin approval',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({
        authUser: { id: 'auth-admin-1', email: 'admin@example.com' },
        adminRecord: { id: 'admin-row-1', role: 'admin' },
        publicUsers: [],
        approvalRecord: {
          id: APPROVAL_ID,
          entity_type: 'form_submission',
          entity_id: '44444444-4444-4444-8444-444444444444',
          status: 'pending',
          title: 'Ministry Form – Super Admin Approval',
          requester_name: 'Jane Doe',
          requester_email: 'jane@example.com',
          assigned_to_email: null,
          assigned_to_user_id: null,
          assigned_to_role: 'super_admin',
          access_token: VALID_TOKEN,
          token_expires_at: new Date(Date.now() + 86_400_000).toISOString(),
          metadata: {},
        },
      });
      try {
        const res = await handleProcessApprovalDecision(
          createRequest(
            {
              action: 'submit_decision',
              approval_id: APPROVAL_ID,
              decision: 'approved',
            },
            'Bearer valid-admin-jwt',
          ),
        );
        assertEquals(res.status, 403);
        const data = await res.json();
        assertEquals(data.error_code, 'FORBIDDEN_SUPER_ADMIN_APPROVAL');
      } finally {
        mock.restore();
      }
    });
  },
);
