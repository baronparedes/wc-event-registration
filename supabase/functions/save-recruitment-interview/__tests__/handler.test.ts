import { assertEquals } from '@std/assert';

import { handleSaveRecruitmentInterview } from '../handler.ts';

const ORIGIN = 'https://app.example.com';
const USER_ID = '11111111-1111-4111-8111-111111111111';
const MEMBER_ID = '22222222-2222-4222-8222-222222222222';
const APP_ID = '33333333-3333-4333-8333-333333333333';
const SHEET_ID = '44444444-4444-4444-8444-444444444444';
let requestNumber = 0;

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

function createRequest(payload: unknown) {
  return new Request('https://example.functions/save-recruitment-interview', {
    method: 'POST',
    headers: {
      origin: ORIGIN,
      authorization: 'Bearer valid-access-token',
      'content-type': 'application/json',
      'x-forwarded-for': `203.0.113.${++requestNumber}`,
    },
    body: JSON.stringify(payload),
  });
}

function mockFetch(options?: {
  isAdmin?: boolean;
  assignedReviewerId?: string | null;
  step2Status?: string;
  currentStep?: number;
}) {
  const originalFetch = globalThis.fetch;
  const calls: Array<{ path: string; method: string; body: unknown }> = [];

  globalThis.fetch = (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input.toString());
    const method = init?.method ?? 'GET';
    const body = init?.body ? (JSON.parse(String(init.body)) as unknown) : null;
    calls.push({ path: url.pathname, method, body });

    if (url.pathname === '/auth/v1/user') {
      return Promise.resolve(Response.json({ id: USER_ID, email: 'interviewer@example.com' }));
    }
    if (url.pathname === `/auth/v1/admin/users/${USER_ID}`) {
      return Promise.resolve(
        Response.json({ user: { id: USER_ID, email: 'interviewer@example.com' } }),
      );
    }
    if (url.pathname === '/rest/v1/admins') {
      if (options?.isAdmin) {
        return Promise.resolve(Response.json({ role: 'admin' }));
      }
      return Promise.resolve(Response.json(null));
    }
    if (url.pathname === '/rest/v1/admin_role_permissions') {
      return Promise.resolve(
        Response.json(options?.isAdmin ? [{ permission: 'canManageRecruitment' }] : []),
      );
    }
    if (url.pathname === '/rest/v1/recruitment_applications') {
      return Promise.resolve(
        Response.json({
          id: APP_ID,
          full_name: 'Jane Applicant',
          current_step: options?.currentStep ?? 2,
          status: 'active',
        }),
      );
    }
    if (url.pathname === '/rest/v1/recruitment_pipeline_transactions') {
      const reviewerId =
        options?.assignedReviewerId === undefined ? MEMBER_ID : options.assignedReviewerId;
      const rows = reviewerId
        ? [
            {
              attempt_number: 1,
              status: options?.step2Status ?? 'scheduled',
              assigned_reviewer_id: reviewerId,
              created_at: '2026-12-28T00:00:00Z',
            },
          ]
        : [];
      return Promise.resolve(Response.json(rows));
    }
    if (url.pathname === '/rest/v1/users') {
      return Promise.resolve(Response.json([{ id: MEMBER_ID }]));
    }
    if (url.pathname === '/rest/v1/app_settings') {
      return Promise.resolve(
        Response.json({
          value: {
            interview_template: {
              guidance_notes: ['Be conversational'],
              checklist_items: [
                { item_key: 'glc1_completed', label: 'Completed GLC 1', is_active: true },
              ],
              interview_questions: [],
              ending_note: 'Pray together',
            },
          },
        }),
      );
    }
    if (url.pathname === '/rest/v1/recruitment_interview_sheets') {
      if (method === 'GET') {
        return Promise.resolve(Response.json(null));
      }
      const upsertBody = (body ?? {}) as Record<string, unknown>;
      return Promise.resolve(
        Response.json({
          id: SHEET_ID,
          created_at: '2026-12-28T01:00:00Z',
          updated_at: '2026-12-28T01:00:00Z',
          ...upsertBody,
        }),
      );
    }
    if (url.pathname === '/rest/v1/admin_audit_logs') {
      return Promise.resolve(Response.json({ id: 'audit-1' }));
    }

    return Promise.resolve(Response.json([]));
  };

  return {
    calls,
    restore() {
      globalThis.fetch = originalFetch;
    },
  };
}

Deno.test(
  'save-recruitment-interview allows assigned non-admin interviewer to save a draft',
  async () => {
    await withEnv(async () => {
      const mocked = mockFetch({ isAdmin: false, assignedReviewerId: MEMBER_ID });
      try {
        const res = await handleSaveRecruitmentInterview(
          createRequest({
            application_id: APP_ID,
            attempt_number: 1,
            mode: 'draft',
            interviewer_name: 'Coach Maria',
            checklist_responses: {
              glc1_completed: { answer: 'yes', remarks: 'Verified' },
            },
          }),
        );
        assertEquals(res.status, 200);
        const data = await res.json();
        assertEquals(data.success, true);
        assertEquals(data.interview_sheet.status, 'draft');
        assertEquals(data.interview_sheet.interviewer_name, 'Coach Maria');
      } finally {
        mocked.restore();
      }
    });
  },
);

Deno.test('save-recruitment-interview captures template_snapshot on submit', async () => {
  await withEnv(async () => {
    const mocked = mockFetch({ isAdmin: false, assignedReviewerId: MEMBER_ID });
    try {
      const res = await handleSaveRecruitmentInterview(
        createRequest({
          application_id: APP_ID,
          attempt_number: 1,
          mode: 'submit',
          interviewer_name: 'Coach Maria',
          interview_date: '2026-12-28T09:45:00Z',
          checklist_responses: {
            glc1_completed: { answer: 'yes', remarks: 'Verified' },
          },
          recommendation: 'recommended',
          overall_remarks: 'Warm and ready to serve.',
        }),
      );
      assertEquals(res.status, 200);
      const data = await res.json();
      assertEquals(data.success, true);
      assertEquals(data.interview_sheet.status, 'submitted');
      assertEquals(data.interview_sheet.recommendation, 'recommended');
      assertEquals(Boolean(data.interview_sheet.template_snapshot), true);
    } finally {
      mocked.restore();
    }
  });
});

Deno.test(
  'save-recruitment-interview rejects submit when required checklist items are unanswered',
  async () => {
    await withEnv(async () => {
      const mocked = mockFetch({ isAdmin: false, assignedReviewerId: MEMBER_ID });
      try {
        const res = await handleSaveRecruitmentInterview(
          createRequest({
            application_id: APP_ID,
            attempt_number: 1,
            mode: 'submit',
            interviewer_name: 'Coach Maria',
            interview_date: '2026-12-28T09:45:00Z',
            checklist_responses: {},
            recommendation: 'recommended',
            overall_remarks: 'Ready.',
          }),
        );
        assertEquals(res.status, 400);
        const data = await res.json();
        assertEquals(data.success, false);
      } finally {
        mocked.restore();
      }
    });
  },
);

Deno.test(
  'save-recruitment-interview requires overall_remarks when recommendation is not_recommended',
  async () => {
    await withEnv(async () => {
      const mocked = mockFetch({ isAdmin: false, assignedReviewerId: MEMBER_ID });
      try {
        const res = await handleSaveRecruitmentInterview(
          createRequest({
            application_id: APP_ID,
            attempt_number: 1,
            mode: 'submit',
            interviewer_name: 'Coach Maria',
            interview_date: '2026-12-28T09:45:00Z',
            recommendation: 'not_recommended',
            overall_remarks: '   ',
          }),
        );
        assertEquals(res.status, 400);
      } finally {
        mocked.restore();
      }
    });
  },
);

Deno.test('save-recruitment-interview rejects unassigned non-admin user with 403', async () => {
  await withEnv(async () => {
    const mocked = mockFetch({ isAdmin: false, assignedReviewerId: null });
    try {
      const res = await handleSaveRecruitmentInterview(
        createRequest({
          application_id: APP_ID,
          attempt_number: 1,
          mode: 'draft',
          interviewer_name: 'Stranger',
        }),
      );
      assertEquals(res.status, 403);
    } finally {
      mocked.restore();
    }
  });
});

Deno.test(
  'save-recruitment-interview blocks assigned non-admin once Step 2 is completed but allows Recruitment Manager',
  async () => {
    await withEnv(async () => {
      const nonAdminMock = mockFetch({
        isAdmin: false,
        assignedReviewerId: MEMBER_ID,
        step2Status: 'completed',
        currentStep: 3,
      });
      try {
        const res = await handleSaveRecruitmentInterview(
          createRequest({
            application_id: APP_ID,
            attempt_number: 1,
            mode: 'draft',
            interviewer_name: 'Coach Maria',
          }),
        );
        assertEquals(res.status, 409);
      } finally {
        nonAdminMock.restore();
      }

      const adminMock = mockFetch({
        isAdmin: true,
        step2Status: 'completed',
        currentStep: 3,
      });
      try {
        const res = await handleSaveRecruitmentInterview(
          createRequest({
            application_id: APP_ID,
            attempt_number: 1,
            mode: 'submit',
            interviewer_name: 'Admin Reviewer',
            interview_date: '2026-12-28T09:45:00Z',
            checklist_responses: {
              glc1_completed: { answer: 'yes', remarks: '' },
            },
            recommendation: 'recommended',
            overall_remarks: 'Post-completion edit.',
          }),
        );
        assertEquals(res.status, 200);
      } finally {
        adminMock.restore();
      }
    });
  },
);
