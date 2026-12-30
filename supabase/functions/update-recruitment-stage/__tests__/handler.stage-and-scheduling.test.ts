import { assertEquals } from '@std/assert';

import { handleUpdateRecruitmentStage } from '../handler.ts';
import {
  APPLICATION_ID,
  USER_ID,
  applicationRecord,
  createRequest,
  mockFetch,
  withEnv,
} from './testHelpers.ts';

Deno.test(
  'update-recruitment-stage rejects reviewer updates that skip the current step',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({
        adminRole: 'vmt',
        application: { ...applicationRecord, current_step: 2 },
      });
      try {
        const response = await handleUpdateRecruitmentStage(
          createRequest({
            action: 'update_stage',
            application_id: APPLICATION_ID,
            step_number: 5,
            status: 'completed',
            confirmed_role: 'Usher',
          }),
        );

        assertEquals(response.status, 409);
        const body = await response.json();
        assertEquals(body.error, 'Stage update is out of sequence');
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
  'update-recruitment-stage requires a confirmed role before completing evaluation',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({
        adminRole: 'vmt',
        approvalStatus: 'approved',
        application: { ...applicationRecord, current_step: 5 },
      });
      try {
        const response = await handleUpdateRecruitmentStage(
          createRequest({
            action: 'update_stage',
            application_id: APPLICATION_ID,
            step_number: 5,
            status: 'completed',
          }),
        );

        assertEquals(response.status, 400);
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

Deno.test('update-recruitment-stage accepts scheduled_at with timezone offset', async () => {
  await withEnv(async () => {
    const mock = mockFetch({
      adminRole: 'admin',
      approvalStatus: 'approved',
      application: { ...applicationRecord, current_step: 3 },
    });
    try {
      const response = await handleUpdateRecruitmentStage(
        createRequest({
          action: 'update_stage',
          application_id: APPLICATION_ID,
          step_number: 3,
          status: 'scheduled',
          scheduled_at: '2026-11-08T09:00:00+08:00',
        }),
      );

      assertEquals(response.status, 200);
      const body = await response.json();
      assertEquals(body.success, true);
    } finally {
      mock.restore();
    }
  });
});

Deno.test('update-recruitment-stage supports repeat_step on step 2 (Interview)', async () => {
  await withEnv(async () => {
    const mock = mockFetch({
      adminRole: 'admin',
      application: { ...applicationRecord, current_step: 2 },
      transactions: [
        { id: 'tx-int-1', attempt_number: 1, status: 'scheduled', notes: 'First round done' },
      ],
    });
    try {
      const response = await handleUpdateRecruitmentStage(
        createRequest({
          action: 'repeat_step',
          application_id: APPLICATION_ID,
          step_number: 2,
          scheduled_at: '2026-11-15T10:00:00+08:00',
          notes: 'Candidate needs additional pastoral alignment',
          confirmed_role: 'Usher',
        }),
      );

      assertEquals(response.status, 200);
      const body = await response.json();
      assertEquals(body.success, true);
      assertEquals(body.current_step, 2);

      const repeatAuditCall = mock.calls.find(
        (call) => call.path === '/rest/v1/admin_audit_logs' && call.method === 'POST',
      );
      assertEquals(Boolean(repeatAuditCall), true);
      assertEquals(
        (repeatAuditCall?.body as Record<string, unknown>).action,
        'repeat_recruitment_stage',
      );
    } finally {
      mock.restore();
    }
  });
});

Deno.test(
  'update-recruitment-stage supports return_to_interview from step 3 (Orientation)',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({
        adminRole: 'admin',
        application: { ...applicationRecord, current_step: 3 },
        transactions: [
          { id: 'tx-int-1', attempt_number: 1, status: 'completed', notes: 'Initial interview' },
        ],
      });
      try {
        const response = await handleUpdateRecruitmentStage(
          createRequest({
            action: 'return_to_interview',
            application_id: APPLICATION_ID,
            step_number: 3,
            scheduled_at: '2026-11-16T14:00:00+08:00',
            notes: 'Returned before orientation for re-interview',
          }),
        );

        assertEquals(response.status, 200);
        const body = await response.json();
        assertEquals(body.success, true);
        assertEquals(body.current_step, 2);
      } finally {
        mock.restore();
      }
    });
  },
);

Deno.test(
  'update-recruitment-stage supports return_to_observation from step 5 (Evaluation) even without step 5 session',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({
        adminRole: 'admin',
        approvalStatus: 'approved',
        application: { ...applicationRecord, current_step: 5 },
        transactions: [
          {
            id: 'tx-obs-1',
            step_number: 4,
            attempt_number: 1,
            status: 'completed',
            notes: 'Initial observation',
          },
        ],
      });
      try {
        const response = await handleUpdateRecruitmentStage(
          createRequest({
            action: 'return_to_observation',
            application_id: APPLICATION_ID,
            step_number: 5,
            scheduled_at: '2026-11-23T14:00:00+08:00',
            notes: 'Requires another observation session before evaluation',
          }),
        );

        assertEquals(response.status, 200);
        const body = await response.json();
        assertEquals(body.success, true);
        assertEquals(body.current_step, 4);
      } finally {
        mock.restore();
      }
    });
  },
);

Deno.test(
  'update-recruitment-stage supports return_to_observation from step 5 with pending status when unscheduled',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({
        adminRole: 'admin',
        approvalStatus: 'approved',
        application: { ...applicationRecord, current_step: 5 },
        transactions: [
          {
            id: 'tx-obs-1',
            step_number: 4,
            attempt_number: 1,
            status: 'completed',
            notes: 'Initial observation',
          },
        ],
      });
      try {
        const response = await handleUpdateRecruitmentStage(
          createRequest({
            action: 'return_to_observation',
            application_id: APPLICATION_ID,
            step_number: 5,
            notes: 'Reverting candidate to Step 4 observation queue',
          }),
        );

        assertEquals(response.status, 200);
        const body = await response.json();
        assertEquals(body.success, true);
        assertEquals(body.current_step, 4);
      } finally {
        mock.restore();
      }
    });
  },
);

Deno.test(
  'update-recruitment-stage rejects completing a coaching step before it is scheduled',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({
        adminRole: 'admin',
        application: { ...applicationRecord, current_step: 2 },
        transactions: [], // no transaction scheduled yet
      });
      try {
        const response = await handleUpdateRecruitmentStage(
          createRequest({
            action: 'update_stage',
            application_id: APPLICATION_ID,
            step_number: 2,
            status: 'completed',
            confirmed_role: 'Usher',
            notes: 'Completed interview notes',
          }),
        );

        assertEquals(response.status, 409);
        const body = await response.json();
        assertEquals(body.success, false);
        assertEquals(body.error, 'Step 2 must be scheduled before it can be completed');
      } finally {
        mock.restore();
      }
    });
  },
);

Deno.test(
  'update-recruitment-stage allows completing a coaching step when it was scheduled',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({
        adminRole: 'admin',
        application: { ...applicationRecord, current_step: 2 },
        transactions: [
          {
            id: 'tx-int-sched-1',
            step_number: 2,
            attempt_number: 1,
            status: 'scheduled',
            scheduled_at: '2026-11-15T10:00:00+08:00',
            notes: null,
          },
        ],
      });
      try {
        const response = await handleUpdateRecruitmentStage(
          createRequest({
            action: 'update_stage',
            application_id: APPLICATION_ID,
            step_number: 2,
            status: 'completed',
            confirmed_role: 'Usher',
            notes: 'Completed interview notes',
          }),
        );

        assertEquals(response.status, 200);
        const body = await response.json();
        assertEquals(body.success, true);
        assertEquals(body.current_step, 3);

        const noteInsertCall = mock.calls.find(
          (call) => call.path === '/rest/v1/recruitment_step_notes' && call.method === 'POST',
        );
        assertEquals(Boolean(noteInsertCall), true);
        const payload =
          typeof noteInsertCall?.body === 'string'
            ? JSON.parse(noteInsertCall.body)
            : (noteInsertCall?.body as Record<string, unknown>) || {};
        assertEquals(payload.content, 'Completed interview notes');
        assertEquals(payload.step_number, 2);
      } finally {
        mock.restore();
      }
    });
  },
);

Deno.test(
  'update-recruitment-stage cancels an active schedule, resets transaction to pending, and records cancellation note',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({
        adminRole: 'admin',
        application: { ...applicationRecord, current_step: 2 },
        transactions: [
          {
            id: 'tx-scheduled-step-2',
            application_id: APPLICATION_ID,
            step_number: 2,
            step_key: 'interview',
            attempt_number: 1,
            status: 'scheduled',
            transaction_type: 'scheduled',
            scheduled_at: '2026-11-08T09:00:00+08:00',
            assigned_reviewer_id: USER_ID,
            assigned_reviewer_name: 'Coach Reviewer',
          },
        ],
      });

      try {
        const response = await handleUpdateRecruitmentStage(
          createRequest({
            action: 'cancel_schedule',
            application_id: APPLICATION_ID,
            step_number: 2,
            notes: 'Candidate has a family emergency',
          }),
        );

        assertEquals(response.status, 200);
        const body = await response.json();
        assertEquals(body.success, true);
        assertEquals(body.status, 'pending');
        assertEquals(body.scheduled_at, null);
        assertEquals(body.assigned_reviewer_id, null);
        assertEquals(body.assigned_reviewer_name, null);

        // Verify transaction was updated to pending with null scheduled_at and unassigned reviewer
        const txUpdateCall = mock.calls.find(
          (call) =>
            call.path === '/rest/v1/recruitment_pipeline_transactions' && call.method === 'PATCH',
        );
        assertEquals(Boolean(txUpdateCall), true);
        const txBody =
          typeof txUpdateCall?.body === 'string'
            ? JSON.parse(txUpdateCall.body)
            : (txUpdateCall?.body as Record<string, unknown>) || {};
        assertEquals(txBody.status, 'pending');
        assertEquals(txBody.scheduled_at, null);
        assertEquals(txBody.assigned_reviewer_id, null);
        assertEquals(txBody.assigned_reviewer_name, null);
        assertEquals(txBody.notes, 'Schedule cancelled: Candidate has a family emergency');

        // Verify cancellation note was inserted into recruitment_step_notes
        const noteInsertCall = mock.calls.find(
          (call) => call.path === '/rest/v1/recruitment_step_notes' && call.method === 'POST',
        );
        assertEquals(Boolean(noteInsertCall), true);
        const noteBody =
          typeof noteInsertCall?.body === 'string'
            ? JSON.parse(noteInsertCall.body)
            : (noteInsertCall?.body as Record<string, unknown>) || {};
        assertEquals(noteBody.content, 'Schedule cancelled: Candidate has a family emergency');
        assertEquals(noteBody.step_number, 2);

        const cancelAuditCall = mock.calls.find(
          (call) => call.path === '/rest/v1/admin_audit_logs' && call.method === 'POST',
        );
        assertEquals(Boolean(cancelAuditCall), true);
        assertEquals(
          (cancelAuditCall?.body as Record<string, unknown>).action,
          'cancel_recruitment_schedule',
        );
      } finally {
        mock.restore();
      }
    });
  },
);

Deno.test(
  'update-recruitment-stage rejects cancel_schedule without notes or on non-scheduled step',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({
        adminRole: 'admin',
        application: { ...applicationRecord, current_step: 2 },
        transactions: [
          {
            id: 'tx-completed-step-2',
            application_id: APPLICATION_ID,
            step_number: 2,
            status: 'completed',
          },
        ],
      });

      try {
        // Missing notes
        const badReq = await handleUpdateRecruitmentStage(
          createRequest({
            action: 'cancel_schedule',
            application_id: APPLICATION_ID,
            step_number: 2,
          }),
        );
        assertEquals(badReq.status, 400);

        // Already completed step
        const conflictReq = await handleUpdateRecruitmentStage(
          createRequest({
            action: 'cancel_schedule',
            application_id: APPLICATION_ID,
            step_number: 2,
            notes: 'Some reason',
          }),
        );
        assertEquals(conflictReq.status, 409);
      } finally {
        mock.restore();
      }
    });
  },
);

Deno.test(
  'update-recruitment-stage does not create duplicate Step 6 skipped transaction when confirming a non-Prayer Coach role',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({
        adminRole: 'admin',
        application: { ...applicationRecord, current_step: 2, confirmed_role: null },
        transactions: [
          {
            id: 'tx-int-2',
            step_number: 2,
            attempt_number: 1,
            status: 'scheduled',
            notes: null,
          },
          {
            id: 'tx-onboard-6',
            step_number: 6,
            attempt_number: 1,
            status: 'skipped',
            notes: null,
          },
        ],
      });

      try {
        const response = await handleUpdateRecruitmentStage(
          createRequest({
            action: 'update_stage',
            application_id: APPLICATION_ID,
            step_number: 2,
            status: 'completed',
            confirmed_role: 'Usher',
            notes: 'Candidate confirmed for Usher role',
          }),
        );

        assertEquals(response.status, 200);
        const body = await response.json();
        assertEquals(body.success, true);

        // Verify that NO insert or update calls were made to Step 6
        const step6Calls = mock.calls.filter((call) => {
          if (call.path !== '/rest/v1/recruitment_pipeline_transactions') return false;
          if (call.method === 'GET') return false;
          const bodyPayload = (call.body ?? {}) as Record<string, unknown>;
          return bodyPayload.step_number === 6;
        });
        assertEquals(step6Calls.length, 0);
      } finally {
        mock.restore();
      }
    });
  },
);

Deno.test(
  'update-recruitment-stage updates Step 6 in place when switching confirmed role from non-Prayer Coach to Prayer Coach',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({
        adminRole: 'admin',
        application: { ...applicationRecord, current_step: 2, confirmed_role: 'Usher' },
        transactions: [
          {
            id: 'tx-int-2',
            step_number: 2,
            attempt_number: 1,
            status: 'scheduled',
            notes: null,
          },
          {
            id: 'tx-onboard-6',
            step_number: 6,
            attempt_number: 1,
            status: 'skipped',
            notes: null,
          },
        ],
      });

      try {
        const response = await handleUpdateRecruitmentStage(
          createRequest({
            action: 'update_stage',
            application_id: APPLICATION_ID,
            step_number: 2,
            status: 'completed',
            confirmed_role: 'Prayer Coach',
            notes: 'Candidate switched to Prayer Coach',
          }),
        );

        assertEquals(response.status, 200);
        const body = await response.json();
        assertEquals(body.success, true);

        // Verify that Step 6 was updated in place via PATCH on existing id
        const step6Patch = mock.calls.find(
          (call) =>
            call.path === '/rest/v1/recruitment_pipeline_transactions' &&
            call.method === 'PATCH' &&
            call.search?.includes('id=eq.tx-onboard-6'),
        );
        assertEquals(Boolean(step6Patch), true);
        const payload = (step6Patch?.body ?? {}) as Record<string, unknown>;
        assertEquals(payload.status, 'pending');
        assertEquals(payload.transaction_type, 'scheduled');
      } finally {
        mock.restore();
      }
    });
  },
);

Deno.test(
  'update-recruitment-stage advances IMT Support from Step 3 Orientation directly to Step 7 VMT Registration',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({
        adminRole: 'admin',
        approvalStatus: 'approved',
        application: {
          ...applicationRecord,
          current_step: 3,
          desired_role: 'IMT Support',
          confirmed_role: 'IMT Support',
        },
        transactions: [
          {
            id: 'tx-orient-3',
            step_number: 3,
            attempt_number: 1,
            status: 'scheduled',
            scheduled_at: '2026-11-15T09:00:00+08:00',
            assigned_reviewer_id: 'rev-1',
            assigned_reviewer_name: 'Test Coach',
            notes: null,
          },
        ],
      });

      try {
        const response = await handleUpdateRecruitmentStage(
          createRequest({
            action: 'update_stage',
            application_id: APPLICATION_ID,
            step_number: 3,
            status: 'completed',
          }),
        );

        assertEquals(response.status, 200);
        const body = await response.json();
        assertEquals(body.success, true);
        assertEquals(body.current_step, 7);
      } finally {
        mock.restore();
      }
    });
  },
);

Deno.test(
  'update-recruitment-stage advances VMT Support from Step 4 Observation directly to Step 7 VMT Registration',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({
        adminRole: 'admin',
        approvalStatus: 'approved',
        application: {
          ...applicationRecord,
          current_step: 4,
          desired_role: 'VMT Support',
          confirmed_role: 'VMT Support',
        },
        transactions: [
          {
            id: 'tx-obs-4',
            step_number: 4,
            attempt_number: 1,
            status: 'scheduled',
            scheduled_at: '2026-11-22T09:00:00+08:00',
            assigned_reviewer_id: 'rev-1',
            assigned_reviewer_name: 'Test Coach',
            notes: null,
          },
        ],
      });

      try {
        const response = await handleUpdateRecruitmentStage(
          createRequest({
            action: 'update_stage',
            application_id: APPLICATION_ID,
            step_number: 4,
            status: 'completed',
          }),
        );

        assertEquals(response.status, 200);
        const body = await response.json();
        assertEquals(body.success, true);
        assertEquals(body.current_step, 7);
      } finally {
        mock.restore();
      }
    });
  },
);

Deno.test(
  'update-recruitment-stage allows scheduling a session with assigned_reviewer_id as null (unassigned)',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({
        adminRole: 'admin',
        approvalStatus: 'approved',
        application: { ...applicationRecord, current_step: 4 },
        transactions: [
          {
            id: 'tx-obs-sched-1',
            step_number: 4,
            attempt_number: 1,
            status: 'pending',
            scheduled_at: null,
            assigned_reviewer_id: null,
            assigned_reviewer_name: null,
          },
        ],
      });
      try {
        const response = await handleUpdateRecruitmentStage(
          createRequest({
            action: 'update_stage',
            application_id: APPLICATION_ID,
            step_number: 4,
            status: 'scheduled',
            scheduled_at: '2026-11-22T09:00:00+08:00',
            assigned_reviewer_id: null,
            assigned_reviewer_name: null,
          }),
        );

        assertEquals(response.status, 200);
        const body = await response.json();
        assertEquals(body.success, true);

        const patchCall = mock.calls.find(
          (call) =>
            call.path === '/rest/v1/recruitment_pipeline_transactions' &&
            call.method === 'PATCH' &&
            call.search?.includes('id=eq.tx-obs-sched-1'),
        );
        assertEquals(Boolean(patchCall), true);
        const payload = (patchCall?.body ?? {}) as Record<string, unknown>;
        assertEquals(payload.status, 'scheduled');
        assertEquals(payload.assigned_reviewer_id, null);
        assertEquals(payload.assigned_reviewer_name, null);
      } finally {
        mock.restore();
      }
    });
  },
);

Deno.test(
  'update-recruitment-stage rejects completing Step 4 without an assigned reviewer',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({
        adminRole: 'admin',
        approvalStatus: 'approved',
        application: { ...applicationRecord, current_step: 4 },
        transactions: [
          {
            id: 'tx-obs-sched-2',
            step_number: 4,
            attempt_number: 1,
            status: 'scheduled',
            scheduled_at: '2026-11-22T09:00:00+08:00',
            assigned_reviewer_id: null,
            assigned_reviewer_name: null,
          },
        ],
      });
      try {
        const response = await handleUpdateRecruitmentStage(
          createRequest({
            action: 'update_stage',
            application_id: APPLICATION_ID,
            step_number: 4,
            status: 'completed',
            assigned_reviewer_id: null,
            assigned_reviewer_name: null,
          }),
        );

        assertEquals(response.status, 400);
        const body = await response.json();
        assertEquals(body.success, false);
        assertEquals(
          body.error,
          'An assigned reviewer / coach is required before completing Step 4',
        );
      } finally {
        mock.restore();
      }
    });
  },
);

Deno.test(
  'update-recruitment-stage advances orientation reactivation directly from Step 3 to Step 9',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({
        adminRole: 'admin',
        application: {
          ...applicationRecord,
          application_type: 'reactivation_orientation',
          current_step: 3,
        },
        transactions: [
          {
            id: 'tx-orient-react-1',
            attempt_number: 1,
            status: 'scheduled',
            scheduled_at: '2026-11-22T09:00:00+08:00',
            assigned_reviewer_id: USER_ID,
            assigned_reviewer_name: 'Admin Reviewer',
          },
        ],
      });
      try {
        const response = await handleUpdateRecruitmentStage(
          createRequest({
            action: 'update_stage',
            application_id: APPLICATION_ID,
            step_number: 3,
            status: 'completed',
          }),
        );

        assertEquals(response.status, 200);
        const body = await response.json();
        assertEquals(body.success, true);
        assertEquals(body.current_step, 9);
      } finally {
        mock.restore();
      }
    });
  },
);

Deno.test(
  'update-recruitment-stage preserves existing scheduled_at when completing without resending scheduled_at',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({
        adminRole: 'admin',
        application: { ...applicationRecord, current_step: 3 },
        transactions: [
          {
            id: 'tx-preserve-sched-1',
            attempt_number: 1,
            status: 'scheduled',
            scheduled_at: '2026-11-22T09:00:00+08:00',
            assigned_reviewer_id: USER_ID,
            assigned_reviewer_name: 'Admin Reviewer',
          },
        ],
      });
      try {
        const response = await handleUpdateRecruitmentStage(
          createRequest({
            action: 'update_stage',
            application_id: APPLICATION_ID,
            step_number: 3,
            status: 'completed',
          }),
        );

        assertEquals(response.status, 200);
        const txPatchCall = mock.calls.find(
          (call) =>
            call.path === '/rest/v1/recruitment_pipeline_transactions' && call.method === 'PATCH',
        );
        assertEquals(
          (txPatchCall?.body as Record<string, unknown> | null)?.scheduled_at,
          '2026-11-22T09:00:00+08:00',
        );
      } finally {
        mock.restore();
      }
    });
  },
);

Deno.test(
  'update-recruitment-stage jumps role_upgrade Usher directly from Step 5 to Step 9',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({
        adminRole: 'admin',
        approvalStatus: 'approved',
        application: {
          ...applicationRecord,
          application_type: 'role_upgrade',
          source_member_role: 'Usher',
          desired_role: 'Prayer Coach',
          confirmed_role: 'Prayer Coach',
          current_step: 5,
        },
        transactions: [
          {
            id: 'tx-eval-upgrade-1',
            attempt_number: 1,
            status: 'scheduled',
            scheduled_at: '2026-11-22T09:00:00+08:00',
            assigned_reviewer_id: USER_ID,
            assigned_reviewer_name: 'Admin Reviewer',
          },
        ],
      });
      try {
        const response = await handleUpdateRecruitmentStage(
          createRequest({
            action: 'update_stage',
            application_id: APPLICATION_ID,
            step_number: 5,
            status: 'completed',
            confirmed_role: 'Prayer Coach',
          }),
        );

        assertEquals(response.status, 200);
        const body = await response.json();
        assertEquals(body.success, true);
        assertEquals(body.current_step, 9);
      } finally {
        mock.restore();
      }
    });
  },
);

Deno.test(
  'update-recruitment-stage advances role_upgrade VMT Support from Step 5 to Step 6 and from Step 6 to Step 9',
  async () => {
    await withEnv(async () => {
      const step5Mock = mockFetch({
        adminRole: 'admin',
        approvalStatus: 'approved',
        application: {
          ...applicationRecord,
          application_type: 'role_upgrade',
          source_member_role: 'VMT Support',
          desired_role: 'Prayer Coach',
          confirmed_role: 'Prayer Coach',
          current_step: 5,
        },
        transactions: [
          {
            id: 'tx-eval-vmt-1',
            attempt_number: 1,
            status: 'scheduled',
            scheduled_at: '2026-11-22T09:00:00+08:00',
            assigned_reviewer_id: USER_ID,
            assigned_reviewer_name: 'Admin Reviewer',
          },
        ],
      });
      try {
        const step5Response = await handleUpdateRecruitmentStage(
          createRequest({
            action: 'update_stage',
            application_id: APPLICATION_ID,
            step_number: 5,
            status: 'completed',
            confirmed_role: 'Prayer Coach',
          }),
        );
        assertEquals(step5Response.status, 200);
        assertEquals((await step5Response.json()).current_step, 6);
      } finally {
        step5Mock.restore();
      }

      const step6Mock = mockFetch({
        adminRole: 'admin',
        approvalStatus: 'approved',
        application: {
          ...applicationRecord,
          application_type: 'role_upgrade',
          source_member_role: 'VMT Support',
          desired_role: 'Prayer Coach',
          confirmed_role: 'Prayer Coach',
          current_step: 6,
        },
        transactions: [
          {
            id: 'tx-onb-vmt-1',
            attempt_number: 1,
            status: 'scheduled',
            scheduled_at: '2026-11-29T09:00:00+08:00',
            assigned_reviewer_id: USER_ID,
            assigned_reviewer_name: 'Admin Reviewer',
          },
        ],
      });
      try {
        const step6Response = await handleUpdateRecruitmentStage(
          createRequest({
            action: 'update_stage',
            application_id: APPLICATION_ID,
            step_number: 6,
            status: 'completed',
          }),
        );
        assertEquals(step6Response.status, 200);
        assertEquals((await step6Response.json()).current_step, 9);
      } finally {
        step6Mock.restore();
      }
    });
  },
);

Deno.test(
  'update-recruitment-stage rejects changing confirmed_role away from Prayer Coach on role_upgrade',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({
        adminRole: 'admin',
        application: {
          ...applicationRecord,
          application_type: 'role_upgrade',
          source_member_role: 'Usher',
          desired_role: 'Prayer Coach',
          confirmed_role: 'Prayer Coach',
          current_step: 2,
        },
      });
      try {
        const response = await handleUpdateRecruitmentStage(
          createRequest({
            action: 'update_stage',
            application_id: APPLICATION_ID,
            step_number: 2,
            status: 'completed',
            confirmed_role: 'Usher',
          }),
        );

        assertEquals(response.status, 400);
      } finally {
        mock.restore();
      }
    });
  },
);
