import { assertEquals } from '@std/assert';

import { handleProcessApprovalDecision } from '../handler.ts';
import { APPROVAL_ID, VALID_TOKEN, createRequest, mockFetch, withEnv } from './testHelpers.ts';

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

      const auditCall = mock.calls.find(
        (c) => c.path === '/rest/v1/admin_audit_logs' && c.method === 'POST',
      );
      assertEquals(Boolean(auditCall), true);
      const auditBody = auditCall?.body as Record<string, unknown>;
      assertEquals(auditBody.action, 'delegate_approval_request');
      assertEquals(auditBody.resource_type, 'approval_request');
      assertEquals(auditBody.resource_id, APPROVAL_ID);
      assertEquals(auditBody.source, 'edge_function');
      assertEquals(typeof auditBody.request_id, 'string');
      assertEquals(
        (auditBody.metadata as Record<string, unknown>).assignee_email,
        'slod.reviewer@example.com',
      );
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

        const auditCall = mock.calls.find(
          (c) => c.path === '/rest/v1/admin_audit_logs' && c.method === 'POST',
        );
        assertEquals(Boolean(auditCall), true);
        const auditBody = auditCall?.body as Record<string, unknown>;
        assertEquals(auditBody.action, 'approve_request');
        assertEquals(auditBody.resource_type, 'approval_request');
        assertEquals(auditBody.resource_id, APPROVAL_ID);
        assertEquals(typeof auditBody.request_id, 'string');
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

Deno.test(
  'process-approval-decision allows custom RBAC role with canWriteAdminData on regular approvals and blocks super_admin override/delegation',
  async () => {
    await withEnv(async () => {
      // 1. Custom role with canWriteAdminData can approve regular unassigned/other approvals
      const regularMock = mockFetch({
        authUser: { id: 'auth-ops-1', email: 'ops.lead@example.com' },
        adminRecord: { id: 'admin-row-ops', role: 'operations_lead' },
        adminPermissions: [{ permission: 'canWriteAdminData' }],
        publicUsers: [],
      });
      try {
        const okRes = await handleProcessApprovalDecision(
          createRequest(
            {
              action: 'submit_decision',
              approval_id: APPROVAL_ID,
              decision: 'approved',
            },
            'Bearer valid-ops-jwt',
          ),
        );
        assertEquals(okRes.status, 200);
      } finally {
        regularMock.restore();
      }

      // 2. Custom role with canWriteAdminData CANNOT override or delegate a super_admin approval
      const saProtectedApproval = {
        id: APPROVAL_ID,
        entity_type: 'form_submission',
        entity_id: '44444444-4444-4444-8444-444444444444',
        status: 'pending',
        title: 'Executive Form – Super Admin Approval',
        requester_name: 'Sample Member',
        requester_email: 'member@example.com',
        assigned_to_email: null,
        assigned_to_user_id: null,
        assigned_to_role: 'super_admin',
        access_token: VALID_TOKEN,
        token_expires_at: new Date(Date.now() + 86_400_000).toISOString(),
        metadata: {},
      };

      const overrideMock = mockFetch({
        authUser: { id: 'auth-ops-1', email: 'ops.lead@example.com' },
        adminRecord: { id: 'admin-row-ops', role: 'operations_lead' },
        adminPermissions: [{ permission: 'canWriteAdminData' }],
        publicUsers: [],
        approvalRecord: saProtectedApproval,
      });
      try {
        const overrideRes = await handleProcessApprovalDecision(
          createRequest(
            {
              action: 'submit_decision',
              approval_id: APPROVAL_ID,
              decision: 'approved',
            },
            'Bearer valid-ops-jwt',
          ),
        );
        assertEquals(overrideRes.status, 403);
        assertEquals((await overrideRes.json()).error_code, 'FORBIDDEN_SUPER_ADMIN_APPROVAL');

        const delegateRes = await handleProcessApprovalDecision(
          createRequest(
            {
              action: 'delegate_approval',
              approval_id: APPROVAL_ID,
              assigned_to_email: 'other@example.com',
            },
            'Bearer valid-ops-jwt',
          ),
        );
        assertEquals(delegateRes.status, 403);
        assertEquals((await delegateRes.json()).error_code, 'FORBIDDEN_SUPER_ADMIN_APPROVAL');
      } finally {
        overrideMock.restore();
      }
    });
  },
);

Deno.test(
  'process-approval-decision enforces canOverrideRecruitmentEndorsement and override reason for non-token endorsement fill-out',
  async () => {
    await withEnv(async () => {
      const endorsementApproval = {
        id: APPROVAL_ID,
        entity_type: 'recruitment_endorsement',
        entity_id: '55555555-5555-4555-8555-555555555555',
        status: 'pending',
        title: 'DGroup Endorsement – Sample Applicant',
        requester_name: 'Sample Applicant',
        requester_email: 'applicant@example.com',
        assigned_to_email: 'leader@example.com',
        assigned_to_user_id: null,
        assigned_to_role: null,
        access_token: VALID_TOKEN,
        token_expires_at: new Date(Date.now() + 86_400_000).toISOString(),
        metadata: { application_id: '55555555-5555-4555-8555-555555555555' },
      };

      const recruitmentSettings = {
        endorsement_questions: [
          {
            id: 'q1',
            field_key: 'leader_full_name',
            label: 'DGroup Leader Full Name',
            field_type: 'text',
            is_required: true,
            is_active: true,
            options: [],
          },
          {
            id: 'q2',
            field_key: 'recommendation_decision',
            label: 'Recommendation',
            field_type: 'radio',
            is_required: true,
            is_active: true,
            options: [
              { label: 'Highly Recommended', value: 'Highly Recommended' },
              { label: 'Not Recommended', value: 'Not Recommended' },
            ],
          },
        ],
      };

      // 1. Admin without canOverrideRecruitmentEndorsement is rejected with 403
      const forbiddenMock = mockFetch({
        authUser: { id: 'auth-vmt-1', email: 'vmt@example.com' },
        adminRecord: { id: 'admin-row-vmt', role: 'vmt' },
        adminPermissions: [
          { permission: 'canWriteAdminData' },
          { permission: 'canManageRecruitment' },
        ],
        approvalRecord: endorsementApproval,
        recruitmentSettings,
      });
      try {
        const res = await handleProcessApprovalDecision(
          createRequest(
            {
              action: 'submit_decision',
              approval_id: APPROVAL_ID,
              decision: 'approved',
              notes: 'Leader replied via Viber',
              attestation_answers: {
                leader_full_name: 'Leader Name',
                recommendation_decision: 'Highly Recommended',
              },
            },
            'Bearer valid-vmt-jwt',
          ),
        );
        assertEquals(res.status, 403);
        assertEquals((await res.json()).error_code, 'FORBIDDEN_ENDORSEMENT_OVERRIDE');
      } finally {
        forbiddenMock.restore();
      }

      // 2. Admin WITH canOverrideRecruitmentEndorsement but missing override reason is rejected with 400
      const missingReasonMock = mockFetch({
        authUser: { id: 'auth-admin-1', email: 'admin@example.com' },
        adminRecord: { id: 'admin-row-1', role: 'admin' },
        adminPermissions: [{ permission: 'canOverrideRecruitmentEndorsement' }],
        approvalRecord: endorsementApproval,
        recruitmentSettings,
      });
      try {
        const res = await handleProcessApprovalDecision(
          createRequest(
            {
              action: 'submit_decision',
              approval_id: APPROVAL_ID,
              decision: 'approved',
              notes: '   ',
              attestation_answers: {
                leader_full_name: 'Leader Name',
                recommendation_decision: 'Highly Recommended',
              },
            },
            'Bearer valid-admin-jwt',
          ),
        );
        assertEquals(res.status, 400);
        assertEquals((await res.json()).error_code, 'OVERRIDE_REASON_REQUIRED');
      } finally {
        missingReasonMock.restore();
      }

      // 3. Admin WITH canOverrideRecruitmentEndorsement + valid reason + valid answers succeeds,
      //    persists override provenance metadata, and writes override_dgroup_endorsement_fill_out audit log
      const okMock = mockFetch({
        authUser: { id: 'auth-admin-1', email: 'admin@example.com' },
        adminRecord: { id: 'admin-row-1', role: 'admin' },
        adminPermissions: [{ permission: 'canOverrideRecruitmentEndorsement' }],
        approvalRecord: endorsementApproval,
        recruitmentSettings,
      });
      try {
        const res = await handleProcessApprovalDecision(
          createRequest(
            {
              action: 'submit_decision',
              approval_id: APPROVAL_ID,
              decision: 'approved',
              notes: 'Leader confirmed verbally after Sunday service',
              attestation_answers: {
                leader_full_name: 'Leader Name',
                recommendation_decision: 'Highly Recommended',
              },
            },
            'Bearer valid-admin-jwt',
          ),
        );
        assertEquals(res.status, 200);

        const metadataPatch = okMock.calls.find(
          (call) => call.path === '/rest/v1/approval_requests' && call.method === 'PATCH',
        );
        const patchedMeta = (metadataPatch?.body as { metadata?: Record<string, unknown> })
          ?.metadata;
        assertEquals(patchedMeta?.overridden_by_admin, true);
        assertEquals(patchedMeta?.overridden_by_email, 'admin@example.com');
        assertEquals(
          patchedMeta?.override_reason,
          'Leader confirmed verbally after Sunday service',
        );

        const auditInsert = okMock.calls.find(
          (call) => call.path === '/rest/v1/admin_audit_logs' && call.method === 'POST',
        );
        const auditBody = auditInsert?.body as Record<string, unknown> | undefined;
        assertEquals(auditBody?.action, 'override_dgroup_endorsement_fill_out');
      } finally {
        okMock.restore();
      }
    });
  },
);
