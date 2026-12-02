import { assertEquals } from '@std/assert';

import { handleUpdateRecruitmentStage } from '../handler.ts';
import {
  APPLICATION_ID,
  OTHER_USER_ID,
  USER_ID,
  applicationRecord,
  createRequest,
  mockFetch,
  withEnv,
} from './testHelpers.ts';

Deno.test('update-recruitment-stage saves commitments for the matched applicant', async () => {
  await withEnv(async () => {
    const mock = mockFetch();
    try {
      const response = await handleUpdateRecruitmentStage(
        createRequest({
          action: 'save_commitments',
          application_id: APPLICATION_ID,
          service_commitments: { first_sunday: ['9AM'], third_sunday: ['3PM'] },
        }),
      );

      assertEquals(response.status, 200);
      const update = mock.calls.find(
        (call) => call.path === '/rest/v1/recruitment_applications' && call.method === 'PATCH',
      );
      assertEquals((update?.body as Record<string, unknown>).service_commitments, {
        first_sunday: ['9AM'],
        third_sunday: ['3PM'],
      });
    } finally {
      mock.restore();
    }
  });
});

Deno.test('update-recruitment-stage rejects requests without an access token', async () => {
  await withEnv(async () => {
    const mock = mockFetch();
    try {
      const response = await handleUpdateRecruitmentStage(
        createRequest(
          { action: 'save_commitments', application_id: APPLICATION_ID },
          USER_ID,
          null,
        ),
      );
      assertEquals(response.status, 401);
      assertEquals(
        mock.calls.some((call) => call.path === '/rest/v1/recruitment_applications'),
        false,
      );
    } finally {
      mock.restore();
    }
  });
});

Deno.test('update-recruitment-stage rejects a session without a verified email', async () => {
  await withEnv(async () => {
    const mock = mockFetch({ authUserEmail: null });
    try {
      const response = await handleUpdateRecruitmentStage(
        createRequest({ action: 'save_commitments', application_id: APPLICATION_ID }),
      );
      assertEquals(response.status, 401);
      assertEquals(
        mock.calls.some((call) => call.path === '/rest/v1/recruitment_applications'),
        false,
      );
    } finally {
      mock.restore();
    }
  });
});

Deno.test(
  'update-recruitment-stage reports atomic VMT RPC failures without direct writes',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({
        application: { ...applicationRecord, auth_user_id: null, current_step: 7 },
        failVmtRpc: true,
      });
      try {
        const response = await handleUpdateRecruitmentStage(
          createRequest({ action: 'complete_vmt', application_id: APPLICATION_ID }),
        );
        assertEquals(response.status, 409);
        assertEquals(
          mock.calls.some(
            (call) => call.path === '/rest/v1/recruitment_applications' && call.method === 'PATCH',
          ),
          false,
        );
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
  'update-recruitment-stage rejects commitment saves without data or at the wrong step',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({
        application: { ...applicationRecord, current_step: 7 },
      });
      try {
        const missingData = await handleUpdateRecruitmentStage(
          createRequest({ action: 'save_commitments', application_id: APPLICATION_ID }),
        );
        assertEquals(missingData.status, 400);

        const wrongStep = await handleUpdateRecruitmentStage(
          createRequest({
            action: 'save_commitments',
            application_id: APPLICATION_ID,
            service_commitments: { first_sunday: ['9AM'] },
          }),
        );
        assertEquals(wrongStep.status, 409);
        assertEquals(
          mock.calls.some(
            (call) => call.path === '/rest/v1/recruitment_applications' && call.method === 'PATCH',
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
  'update-recruitment-stage completes VMT registration through one atomic RPC',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({
        application: { ...applicationRecord, auth_user_id: null, current_step: 7 },
      });
      try {
        const response = await handleUpdateRecruitmentStage(
          createRequest({ action: 'complete_vmt', application_id: APPLICATION_ID }),
        );

        assertEquals(response.status, 200);
        const result = await response.json();
        assertEquals(result.current_step, 8);
        const rpcCall = mock.calls.find(
          (call) => call.path === '/rest/v1/rpc/complete_recruitment_vmt_registration',
        );
        assertEquals((rpcCall?.body as Record<string, unknown>).p_application_id, APPLICATION_ID);
        assertEquals((rpcCall?.body as Record<string, unknown>).p_actor_user_id, USER_ID);
        assertEquals(
          mock.calls.some(
            (call) => call.path === '/rest/v1/recruitment_applications' && call.method === 'PATCH',
          ),
          false,
        );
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

Deno.test('update-recruitment-stage hides applications from a non-matching applicant', async () => {
  await withEnv(async () => {
    const mock = mockFetch({
      application: {
        ...applicationRecord,
        auth_user_id: OTHER_USER_ID,
        email: 'other@example.com',
      },
    });
    try {
      const response = await handleUpdateRecruitmentStage(
        createRequest({ action: 'save_commitments', application_id: APPLICATION_ID }),
      );

      assertEquals(response.status, 404);
      assertEquals(
        mock.calls.some(
          (call) => call.path === '/rest/v1/recruitment_applications' && call.method === 'PATCH',
        ),
        false,
      );
    } finally {
      mock.restore();
    }
  });
});

Deno.test(
  'update-recruitment-stage allows applicant to save commitments using magic link token without auth header',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({
        application: {
          ...applicationRecord,
          auth_user_id: null,
          access_token: 'applicant-magic-token',
        },
      });
      try {
        const response = await handleUpdateRecruitmentStage(
          createRequest(
            {
              action: 'save_commitments',
              application_id: APPLICATION_ID,
              token: 'applicant-magic-token',
              service_commitments: { first_sunday: ['9AM'] },
            },
            USER_ID,
            null, // No authorization header
          ),
        );

        assertEquals(response.status, 200);
        const update = mock.calls.find(
          (call) => call.path === '/rest/v1/recruitment_applications' && call.method === 'PATCH',
        );
        assertEquals((update?.body as Record<string, unknown>).service_commitments, {
          first_sunday: ['9AM'],
        });
      } finally {
        mock.restore();
      }
    });
  },
);

Deno.test(
  'update-recruitment-stage rejects reviewer actions when requested with applicant token',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({
        application: {
          ...applicationRecord,
          auth_user_id: null,
          access_token: 'applicant-magic-token',
        },
      });
      try {
        const response = await handleUpdateRecruitmentStage(
          createRequest(
            {
              action: 'update_stage',
              application_id: APPLICATION_ID,
              token: 'applicant-magic-token',
              step_number: 2,
              status: 'completed',
            },
            USER_ID,
            null, // No authorization header
          ),
        );

        assertEquals(response.status, 403);
      } finally {
        mock.restore();
      }
    });
  },
);

Deno.test(
  'update-recruitment-stage completes Step 8 RFID assignment and advances to Step 9',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({
        application: { ...applicationRecord, current_step: 8 },
        adminRole: 'admin',
        approvalStatus: 'approved',
      });
      try {
        const response = await handleUpdateRecruitmentStage(
          createRequest({
            action: 'update_stage',
            application_id: APPLICATION_ID,
            step_number: 8,
            status: 'completed',
            assigned_rfid_member_id: '1000123',
          }),
        );

        assertEquals(response.status, 200);
        const result = await response.json();
        assertEquals(result.current_step, 9);
      } finally {
        mock.restore();
      }
    });
  },
);
