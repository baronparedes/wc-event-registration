import { assert, assertEquals } from '@std/assert';

import { handleUpdateRecruitmentStage } from '../handler.ts';
import {
  APPLICATION_ID,
  applicationRecord,
  createRequest,
  mockFetch,
  withEnv,
} from './testHelpers.ts';

Deno.test('update-recruitment-stage archives an applicant and records note', async () => {
  await withEnv(async () => {
    const mock = mockFetch({
      adminRole: 'admin',
      application: { ...applicationRecord, current_step: 3, status: 'active' },
    });
    try {
      const response = await handleUpdateRecruitmentStage(
        createRequest({
          action: 'archive_applicant',
          application_id: APPLICATION_ID,
          notes: 'Candidate paused for personal reasons',
        }),
      );

      assertEquals(response.status, 200);
      const body = await response.json();
      assertEquals(body.success, true);
      assertEquals(body.status, 'archived');

      // Verify note was inserted into current step recruitment_step_notes
      const noteCall = mock.calls.find(
        (call) => call.path === '/rest/v1/recruitment_step_notes' && call.method === 'POST',
      );
      assertEquals(Boolean(noteCall), true);
      assertEquals(
        (noteCall?.body as Record<string, unknown>).content,
        'Archived: Candidate paused for personal reasons',
      );
      assertEquals((noteCall?.body as Record<string, unknown>).step_number, 3);
    } finally {
      mock.restore();
    }
  });
});

Deno.test('update-recruitment-stage rejects archive_applicant without reason notes', async () => {
  await withEnv(async () => {
    const mock = mockFetch({
      adminRole: 'admin',
      application: { ...applicationRecord, current_step: 3, status: 'active' },
    });
    try {
      const response = await handleUpdateRecruitmentStage(
        createRequest({
          action: 'archive_applicant',
          application_id: APPLICATION_ID,
          notes: '',
        }),
      );

      assertEquals(response.status, 400);
    } finally {
      mock.restore();
    }
  });
});

Deno.test(
  'update-recruitment-stage rejects archive_applicant when applicant is deployed',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({
        adminRole: 'admin',
        application: { ...applicationRecord, current_step: 9, status: 'deployed' },
      });
      try {
        const response = await handleUpdateRecruitmentStage(
          createRequest({
            action: 'archive_applicant',
            application_id: APPLICATION_ID,
            notes: 'Attempting to archive deployed',
          }),
        );

        assertEquals(response.status, 400);
        const body = await response.json();
        assertEquals(body.error, 'Deployed applicants cannot be archived');
      } finally {
        mock.restore();
      }
    });
  },
);

Deno.test(
  'update-recruitment-stage updates applicant profile and recomputes full_name',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({
        adminRole: 'admin',
        application: { ...applicationRecord, current_step: 2, status: 'active' },
      });
      try {
        const response = await handleUpdateRecruitmentStage(
          createRequest({
            action: 'update_profile',
            application_id: APPLICATION_ID,
            profile: {
              first_name: 'UpdatedFirst',
              middle_name: 'Mid',
              last_name: 'UpdatedLast',
              nickname: 'NewNick',
              email: 'updated.applicant@example.com',
              phone: '09191112233',
              life_stage: 'Married',
              personal_details: {
                occupation: 'Software Engineer',
              },
              emergency_contact: {
                name: 'Jane Doe',
                phone: '09194445566',
                relation: 'Spouse',
              },
            },
          }),
        );

        assertEquals(response.status, 200);
        const body = await response.json();
        assertEquals(body.success, true);

        // Verify update payload sent to database
        const updateCall = mock.calls.find(
          (call) => call.path === '/rest/v1/recruitment_applications' && call.method === 'PATCH',
        );
        assertEquals(Boolean(updateCall), true);
        const updateBody = updateCall?.body as Record<string, unknown>;
        assertEquals(updateBody.first_name, 'UpdatedFirst');
        assertEquals(updateBody.middle_name, 'Mid');
        assertEquals(updateBody.last_name, 'UpdatedLast');
        assertEquals(updateBody.full_name, 'UpdatedFirst Mid UpdatedLast');
        assertEquals(updateBody.nickname, 'NewNick');
        assertEquals(updateBody.email, 'updated.applicant@example.com');
        assertEquals(updateBody.phone, '09191112233');
      } finally {
        mock.restore();
      }
    });
  },
);

Deno.test(
  'update-recruitment-stage restores an archived applicant to active and records note',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({
        adminRole: 'admin',
        application: { ...applicationRecord, current_step: 3, status: 'archived' },
      });
      try {
        const response = await handleUpdateRecruitmentStage(
          createRequest({
            action: 'restore_applicant',
            application_id: APPLICATION_ID,
            notes: 'Candidate resuming recruitment',
          }),
        );

        assertEquals(response.status, 200);
        const body = await response.json();
        assertEquals(body.success, true);
        assertEquals(body.status, 'active');

        const noteCall = mock.calls.find(
          (call) => call.path === '/rest/v1/recruitment_step_notes' && call.method === 'POST',
        );
        assertEquals(Boolean(noteCall), true);
        assertEquals(
          (noteCall?.body as Record<string, unknown>).content,
          'Restored: Candidate resuming recruitment',
        );
      } finally {
        mock.restore();
      }
    });
  },
);

Deno.test(
  'update-recruitment-stage allows reviewers to add a recruiter note at any time',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({
        adminRole: 'vmt',
        application: { ...applicationRecord, current_step: 3 },
      });
      try {
        const response = await handleUpdateRecruitmentStage(
          createRequest({
            action: 'add_note',
            application_id: APPLICATION_ID,
            step_number: 2,
            notes: 'Candidate showed great enthusiasm during conversation.',
          }),
        );

        assertEquals(response.status, 200);
        const body = await response.json();
        assertEquals(body.success, true);
        assertEquals(body.note_id, 'note-mock-1');

        const noteInsert = mock.calls.find(
          (call) => call.path === '/rest/v1/recruitment_step_notes' && call.method === 'POST',
        );
        assertEquals(Boolean(noteInsert), true);
        const noteBody = noteInsert?.body as Record<string, unknown>;
        assertEquals(noteBody.application_id, APPLICATION_ID);
        assertEquals(noteBody.step_number, 2);
        assertEquals(noteBody.content, 'Candidate showed great enthusiasm during conversation.');
      } finally {
        mock.restore();
      }
    });
  },
);

Deno.test('update-recruitment-stage rejects add_note when notes content is blank', async () => {
  await withEnv(async () => {
    const mock = mockFetch({
      adminRole: 'admin',
      application: { ...applicationRecord, current_step: 3 },
    });
    try {
      const response = await handleUpdateRecruitmentStage(
        createRequest({
          action: 'add_note',
          application_id: APPLICATION_ID,
          step_number: 2,
          notes: '   ',
        }),
      );

      assertEquals(response.status, 400);
    } finally {
      mock.restore();
    }
  });
});

Deno.test('update-recruitment-stage rejects add_note from non-reviewers', async () => {
  await withEnv(async () => {
    const mock = mockFetch({
      adminRole: null,
      application: { ...applicationRecord, current_step: 3 },
    });
    try {
      const response = await handleUpdateRecruitmentStage(
        createRequest({
          action: 'add_note',
          application_id: APPLICATION_ID,
          step_number: 2,
          notes: 'Attempting to add note without reviewer role',
        }),
      );

      assertEquals(response.status, 403);
    } finally {
      mock.restore();
    }
  });
});

Deno.test(
  'update-recruitment-stage allows assigned non-admin member (matched via public.users.id) to add_note on their assigned step',
  async () => {
    await withEnv(async () => {
      const memberUserId = '99999999-9999-4999-8999-999999999999';
      const mock = mockFetch({
        adminRole: null,
        memberUserId,
        application: {
          ...applicationRecord,
          auth_user_id: '88888888-8888-4888-8888-888888888888',
          email: 'other.applicant@example.com',
          current_step: 2,
        },
        transactions: [
          {
            id: 'tx-assigned-1',
            step_number: 2,
            attempt_number: 1,
            status: 'scheduled',
            assigned_reviewer_id: memberUserId,
            notes: null,
            created_at: '2026-12-27T08:00:00Z',
          },
        ],
      });
      try {
        const response = await handleUpdateRecruitmentStage(
          createRequest({
            action: 'add_note',
            application_id: APPLICATION_ID,
            step_number: 2,
            notes: 'Great interview conversation and clear testimony.',
          }),
        );

        assertEquals(response.status, 200);
        const body = await response.json();
        assertEquals(body.success, true);

        const noteCall = mock.calls.find(
          (call) => call.path === '/rest/v1/recruitment_step_notes' && call.method === 'POST',
        );
        assertEquals(Boolean(noteCall), true);
        assertEquals(
          (noteCall?.body as Record<string, unknown>).content,
          'Great interview conversation and clear testimony.',
        );
        assertEquals((noteCall?.body as Record<string, unknown>).step_number, 2);
      } finally {
        mock.restore();
      }
    });
  },
);

Deno.test(
  'update-recruitment-stage rejects stage transition from assigned non-admin member',
  async () => {
    await withEnv(async () => {
      const memberUserId = '99999999-9999-4999-8999-999999999999';
      const mock = mockFetch({
        adminRole: null,
        memberUserId,
        application: {
          ...applicationRecord,
          auth_user_id: '88888888-8888-4888-8888-888888888888',
          email: 'other.applicant@example.com',
          current_step: 2,
        },
        transactions: [
          {
            id: 'tx-assigned-1',
            step_number: 2,
            attempt_number: 1,
            status: 'scheduled',
            assigned_reviewer_id: memberUserId,
            notes: null,
            created_at: '2026-12-27T08:00:00Z',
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
          }),
        );

        assertEquals(response.status, 404);
      } finally {
        mock.restore();
      }
    });
  },
);

Deno.test('update-recruitment-stage allows a reviewer to upload applicant avatar', async () => {
  await withEnv(async () => {
    const mock = mockFetch({ adminRole: 'admin' });
    try {
      const validBytes = new Uint8Array([0xff, 0xd8, 0x00, 0xff, 0xd9]);
      const base64 = btoa(String.fromCharCode(...validBytes));
      const validJpegDataUrl = `data:image/jpeg;base64,${base64}`;

      const response = await handleUpdateRecruitmentStage(
        createRequest({
          action: 'upload_avatar',
          application_id: APPLICATION_ID,
          image_base64: validJpegDataUrl,
        }),
      );

      assertEquals(response.status, 200);
      const result = await response.json();
      assertEquals(result.success, true);
      assertEquals(result.avatar_object_key, `avatars/recruitment/${APPLICATION_ID}.jpg`);
      assert(mock.calls.some((call) => call.path.startsWith('/storage/v1/object/member_avatars/')));
      assert(
        mock.calls.some(
          (call) => call.path === '/rest/v1/recruitment_applications' && call.method === 'PATCH',
        ),
      );
    } finally {
      mock.restore();
    }
  });
});

Deno.test('update-recruitment-stage rejects upload_avatar from non-reviewers', async () => {
  await withEnv(async () => {
    const mock = mockFetch({ adminRole: null });
    try {
      const response = await handleUpdateRecruitmentStage(
        createRequest({
          action: 'upload_avatar',
          application_id: APPLICATION_ID,
          image_base64: 'data:image/jpeg;base64,abcd',
        }),
      );

      assertEquals(response.status, 403);
    } finally {
      mock.restore();
    }
  });
});
