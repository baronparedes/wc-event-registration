import { assertEquals } from '@std/assert';

import { handleUpdateRecruitmentStage } from '../handler.ts';
import {
  APPLICATION_ID,
  applicationRecord,
  createRequest,
  mockFetch,
  withEnv,
} from './testHelpers.ts';

Deno.test('update-recruitment-stage handles a missing endorsement link on resend', async () => {
  await withEnv(async () => {
    const mock = mockFetch({
      application: { ...applicationRecord, dgroup_approval_id: null },
    });
    try {
      const response = await handleUpdateRecruitmentStage(
        createRequest({ action: 'resend_endorsement', application_id: APPLICATION_ID }),
      );
      assertEquals(response.status, 404);
      assertEquals(
        mock.calls.some((call) => call.path === '/rest/v1/approval_requests'),
        false,
      );
    } finally {
      mock.restore();
    }
  });
});

Deno.test(
  'update-recruitment-stage blocks recruitment manager from entering observation before endorsement without override',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({
        adminRole: 'vmt',
        approvalStatus: 'pending',
        application: { ...applicationRecord, current_step: 4 },
      });
      try {
        const response = await handleUpdateRecruitmentStage(
          createRequest({
            action: 'update_stage',
            application_id: APPLICATION_ID,
            step_number: 4,
            status: 'scheduled',
            scheduled_at: '2026-11-08T09:00:00.000Z',
          }),
        );

        assertEquals(response.status, 409);
        const body = await response.json();
        assertEquals(body.success, false);
        assertEquals(
          mock.calls.some(
            (call) =>
              call.path === '/rest/v1/recruitment_pipeline_transactions' && call.method !== 'GET',
          ),
          false,
        );
      } finally {
        mock.restore();
      }
    });
  },
);

Deno.test(
  'update-recruitment-stage rejects read-only SLOD reviewer from mutating pipeline stages',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({
        adminRole: 'slod',
        approvalStatus: 'approved',
        application: { ...applicationRecord, current_step: 4 },
      });
      try {
        const response = await handleUpdateRecruitmentStage(
          createRequest({
            action: 'update_stage',
            application_id: APPLICATION_ID,
            step_number: 4,
            status: 'scheduled',
            scheduled_at: '2026-11-08T09:00:00.000Z',
          }),
        );

        assertEquals(response.status, 403);
      } finally {
        mock.restore();
      }
    });
  },
);

Deno.test(
  'update-recruitment-stage rotates a pending endorsement token when resending',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch();
      try {
        const response = await handleUpdateRecruitmentStage(
          createRequest({ action: 'resend_endorsement', application_id: APPLICATION_ID }),
        );

        assertEquals(response.status, 200);
        const tokenUpdate = mock.calls.find(
          (call) => call.path === '/rest/v1/approval_requests' && call.method === 'PATCH',
        );
        assertEquals(typeof (tokenUpdate?.body as Record<string, unknown>).access_token, 'string');
        const emailQueue = mock.calls.find((call) =>
          call.path.endsWith('/enqueue_email_notification'),
        );
        const emailPayload = (
          emailQueue?.body as { payload: { metadata: Record<string, unknown> } }
        ).payload;
        assertEquals(emailPayload.metadata.access_token, 'rotated-token');
      } finally {
        mock.restore();
      }
    });
  },
);

Deno.test(
  'update-recruitment-stage creates a new endorsement and cancels pending when request_endorsement is called',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({ adminRole: 'admin' });
      try {
        const response = await handleUpdateRecruitmentStage(
          createRequest({
            action: 'request_endorsement',
            application_id: APPLICATION_ID,
            leader_name: 'New Leader',
            leader_email: 'newleader@example.com',
            leader_contact_number: '+639170001111',
            notes: 'Applicant transferred to new group',
          }),
        );

        assertEquals(response.status, 200);
        const body = (await response.json()) as { success: boolean; approval_id: string };
        assertEquals(body.success, true);
        assertEquals(body.approval_id, 'new-approval-123');

        // Verify pending request was cancelled
        const cancelCall = mock.calls.find(
          (call) =>
            call.path === '/rest/v1/approval_requests' &&
            call.method === 'PATCH' &&
            (call.body as Record<string, unknown>).status === 'cancelled',
        );
        assertEquals(Boolean(cancelCall), true);

        // Verify new approval was created with assigned email
        const createApprovalCall = mock.calls.find(
          (call) =>
            call.path === '/rest/v1/approval_requests' &&
            call.method === 'POST' &&
            (call.body as Record<string, unknown>).assigned_to_email === 'newleader@example.com',
        );
        assertEquals(Boolean(createApprovalCall), true);

        // Verify application was updated with new leader info and new approval ID
        const appUpdateCall = mock.calls.find(
          (call) =>
            call.path === '/rest/v1/recruitment_applications' &&
            call.method === 'PATCH' &&
            (call.body as Record<string, unknown>).dgroup_approval_id === 'new-approval-123',
        );
        assertEquals(Boolean(appUpdateCall), true);

        // Verify email notification was enqueued
        const emailQueueCall = mock.calls.find((call) =>
          call.path.endsWith('/enqueue_email_notification'),
        );
        assertEquals(Boolean(emailQueueCall), true);

        // Verify audit note was recorded
        const noteCall = mock.calls.find(
          (call) => call.path === '/rest/v1/recruitment_step_notes' && call.method === 'POST',
        );
        assertEquals(Boolean(noteCall), true);

        // Verify central admin_audit_logs entry was recorded
        const auditCall = mock.calls.find(
          (call) => call.path === '/rest/v1/admin_audit_logs' && call.method === 'POST',
        );
        assertEquals(Boolean(auditCall), true);
        const auditBody = auditCall?.body as Record<string, unknown>;
        assertEquals(auditBody.action, 'change_recruitment_dgroup_leader');
        assertEquals(auditBody.resource_type, 'recruitment_application');
        assertEquals(auditBody.resource_id, APPLICATION_ID);
        assertEquals(typeof auditBody.request_id, 'string');
      } finally {
        mock.restore();
      }
    });
  },
);

Deno.test(
  'update-recruitment-stage allows changing dgroup leader when applicant is already endorsed',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({
        adminRole: 'admin',
        approvalStatus: 'approved',
      });
      try {
        const response = await handleUpdateRecruitmentStage(
          createRequest({
            action: 'request_endorsement',
            application_id: APPLICATION_ID,
            leader_name: 'Successor Leader',
            leader_email: 'successor@example.com',
            leader_contact_number: '+639179998888',
            notes: 'Transferring to different pastoral group',
          }),
        );

        assertEquals(response.status, 200);
        const body = (await response.json()) as { success: boolean; approval_id: string };
        assertEquals(body.success, true);
        assertEquals(body.approval_id, 'new-approval-123');

        // Verify application updated with new approval ID
        const appUpdateCall = mock.calls.find(
          (call) =>
            call.path === '/rest/v1/recruitment_applications' &&
            call.method === 'PATCH' &&
            (call.body as Record<string, unknown>).dgroup_approval_id === 'new-approval-123',
        );
        assertEquals(Boolean(appUpdateCall), true);

        // Verify fresh endorsement email was dispatched to new leader
        const emailQueueCall = mock.calls.find((call) =>
          call.path.endsWith('/enqueue_email_notification'),
        );
        assertEquals(Boolean(emailQueueCall), true);
      } finally {
        mock.restore();
      }
    });
  },
);

Deno.test('update-recruitment-stage rejects request_endorsement from non-reviewers', async () => {
  await withEnv(async () => {
    const mock = mockFetch({ adminRole: null });
    try {
      const response = await handleUpdateRecruitmentStage(
        createRequest({
          action: 'request_endorsement',
          application_id: APPLICATION_ID,
          leader_name: 'New Leader',
          leader_email: 'newleader@example.com',
        }),
      );

      assertEquals(response.status, 403);
    } finally {
      mock.restore();
    }
  });
});
