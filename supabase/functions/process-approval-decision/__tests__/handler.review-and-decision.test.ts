import { assertEquals } from '@std/assert';

import { handleProcessApprovalDecision } from '../handler.ts';
import { APPROVAL_ID, VALID_TOKEN, createRequest, mockFetch, withEnv } from './testHelpers.ts';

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
