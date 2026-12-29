import { assertEquals } from '@std/assert';

import { handleSaveRecruitmentEvaluation } from '../handler.ts';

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
  return new Request('https://example.functions/save-recruitment-evaluation', {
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

const SAMPLE_TEMPLATE = {
  title: 'Evaluation Report for Prayer Coach',
  guidance_notes: ['Evaluate objectively.'],
  metadata_fields: [
    {
      field_key: 'number_of_visitors',
      label: 'Number of Visitors',
      field_type: 'number',
      is_required: false,
      is_active: true,
      display_order: 1,
    },
  ],
  rating_scale: [
    { value: 4, label: 'Excellent', description: 'No mistakes' },
    { value: 3, label: 'Highly Satisfactory', description: 'Few minor mistakes' },
    { value: 2, label: 'Satisfactory', description: 'Significant mistakes' },
    { value: 1, label: 'Unsatisfactory', description: 'Wrong information' },
  ],
  recommendation_bands: [
    { code: 'passed', short_code: 'P', label: 'PASSED (P)', min_score: 3.0, max_score: 4.0 },
    {
      code: 're_evaluate',
      short_code: 'RE',
      label: 'RE-Evaluate (RE)',
      min_score: 2.5,
      max_score: 2.99,
    },
    { code: 're_train', short_code: 'RT', label: 'RE-Train (RT)', min_score: 2.0, max_score: 2.49 },
    {
      code: 'trial_assignment',
      short_code: 'TA',
      label: 'Trial Assignment (TA)',
      min_score: 1.0,
      max_score: 1.99,
    },
  ],
  sections: [
    {
      section_key: 'greeting',
      roman_numeral: 'I',
      title: 'GREETING',
      allow_na: false,
      is_active: true,
      display_order: 1,
      items: [
        { item_key: 'greeting_1', label: 'Welcomes warmly', is_active: true, display_order: 1 },
        { item_key: 'greeting_2', label: 'Introduces self', is_active: true, display_order: 2 },
      ],
    },
    {
      section_key: 'gospel_sharing',
      roman_numeral: 'III',
      title: 'GOSPEL SHARING',
      allow_na: true,
      is_active: true,
      display_order: 2,
      items: [
        { item_key: 'gospel_1', label: 'Asks permission', is_active: true, display_order: 1 },
      ],
    },
  ],
};

function mockFetch(options?: {
  isAdmin?: boolean;
  assignedReviewerId?: string | null;
  step5Status?: string;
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
      return Promise.resolve(Response.json({ id: USER_ID, email: 'evaluator@example.com' }));
    }
    if (url.pathname === `/auth/v1/admin/users/${USER_ID}`) {
      return Promise.resolve(
        Response.json({ user: { id: USER_ID, email: 'evaluator@example.com' } }),
      );
    }
    if (url.pathname === '/rest/v1/admins') {
      return Promise.resolve(Response.json(options?.isAdmin ? { role: 'admin' } : null));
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
          current_step: options?.currentStep ?? 5,
          status: 'active',
          confirmed_role: 'Prayer Coach',
          desired_role: 'Prayer Coach',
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
              status: options?.step5Status ?? 'scheduled',
              assigned_reviewer_id: reviewerId,
              created_at: '2026-12-29T00:00:00Z',
            },
          ]
        : [];
      return Promise.resolve(Response.json(rows));
    }
    if (url.pathname === '/rest/v1/users') {
      return Promise.resolve(Response.json([{ id: MEMBER_ID }]));
    }
    if (url.pathname === '/rest/v1/recruitment_evaluation_sheets' && method === 'GET') {
      return Promise.resolve(Response.json(null));
    }
    if (url.pathname === '/rest/v1/app_settings') {
      return Promise.resolve(
        Response.json({
          value: {
            evaluation_templates: {
              'Prayer Coach': SAMPLE_TEMPLATE,
            },
          },
        }),
      );
    }
    if (url.pathname === '/rest/v1/recruitment_evaluation_sheets' && method === 'POST') {
      const record = body as Record<string, unknown>;
      return Promise.resolve(
        Response.json({
          id: SHEET_ID,
          created_at: '2026-12-29T08:00:00Z',
          updated_at: '2026-12-29T08:00:00Z',
          ...record,
        }),
      );
    }
    if (url.pathname === '/rest/v1/admin_audit_logs') {
      return Promise.resolve(Response.json({ id: 'audit-1' }));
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

Deno.test(
  'save-recruitment-evaluation: assigned Step 5 evaluator submits and excludes NA from denominator',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({ isAdmin: false, assignedReviewerId: MEMBER_ID });
      try {
        const res = await handleSaveRecruitmentEvaluation(
          createRequest({
            application_id: APP_ID,
            attempt_number: 1,
            mode: 'submit',
            evaluator_name: 'Coach Maria',
            evaluation_date: '2026-12-29T09:00:00Z',
            metadata_responses: { number_of_visitors: 2 },
            criterion_ratings: {
              greeting_1: 4,
              greeting_2: 3,
              gospel_1: 'NA',
            },
            recommendation: 'passed',
            comments: 'Great warmth and clarity.',
          }),
        );

        assertEquals(res.status, 200);
        const body = (await res.json()) as {
          success: boolean;
          evaluation_sheet: {
            total_score: number;
            rated_items_count: number;
            computed_rating: number;
            computed_recommendation: string;
            recommendation: string;
            status: string;
          };
        };
        assertEquals(body.success, true);
        assertEquals(body.evaluation_sheet.status, 'submitted');
        assertEquals(body.evaluation_sheet.total_score, 7);
        assertEquals(body.evaluation_sheet.rated_items_count, 2);
        assertEquals(body.evaluation_sheet.computed_rating, 3.5);
        assertEquals(body.evaluation_sheet.computed_recommendation, 'passed');
        assertEquals(body.evaluation_sheet.recommendation, 'passed');
      } finally {
        mock.restore();
      }
    });
  },
);

Deno.test(
  'save-recruitment-evaluation: allows evaluator to override recommendation while keeping computed_recommendation',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({ isAdmin: true });
      try {
        const res = await handleSaveRecruitmentEvaluation(
          createRequest({
            application_id: APP_ID,
            attempt_number: 1,
            mode: 'submit',
            evaluator_name: 'Admin Reviewer',
            evaluation_date: '2026-12-29T09:00:00Z',
            criterion_ratings: {
              greeting_1: 3,
              greeting_2: 3,
              gospel_1: 3,
            },
            recommendation: 're_evaluate',
            comments: 'Needs one more practice round.',
          }),
        );

        assertEquals(res.status, 200);
        const body = (await res.json()) as {
          evaluation_sheet: {
            computed_rating: number;
            computed_recommendation: string;
            recommendation: string;
          };
        };
        assertEquals(body.evaluation_sheet.computed_rating, 3);
        assertEquals(body.evaluation_sheet.computed_recommendation, 'passed');
        assertEquals(body.evaluation_sheet.recommendation, 're_evaluate');
      } finally {
        mock.restore();
      }
    });
  },
);

Deno.test('save-recruitment-evaluation: rejects NA on non-NA section during submit', async () => {
  await withEnv(async () => {
    const mock = mockFetch({ isAdmin: true });
    try {
      const res = await handleSaveRecruitmentEvaluation(
        createRequest({
          application_id: APP_ID,
          attempt_number: 1,
          mode: 'submit',
          evaluator_name: 'Admin Reviewer',
          evaluation_date: '2026-12-29T09:00:00Z',
          criterion_ratings: {
            greeting_1: 'NA',
            greeting_2: 4,
            gospel_1: 'NA',
          },
          recommendation: 'passed',
        }),
      );

      assertEquals(res.status, 400);
    } finally {
      mock.restore();
    }
  });
});

Deno.test('save-recruitment-evaluation: blocks non-assigned non-admin with 403', async () => {
  await withEnv(async () => {
    const mock = mockFetch({ isAdmin: false, assignedReviewerId: null });
    try {
      const res = await handleSaveRecruitmentEvaluation(
        createRequest({
          application_id: APP_ID,
          attempt_number: 1,
          mode: 'draft',
          evaluator_name: 'Unauthorized User',
        }),
      );
      assertEquals(res.status, 403);
    } finally {
      mock.restore();
    }
  });
});

Deno.test(
  'save-recruitment-evaluation: blocks assigned evaluator with 409 when Step 5 already completed',
  async () => {
    await withEnv(async () => {
      const mock = mockFetch({
        isAdmin: false,
        assignedReviewerId: MEMBER_ID,
        step5Status: 'completed',
        currentStep: 6,
      });
      try {
        const res = await handleSaveRecruitmentEvaluation(
          createRequest({
            application_id: APP_ID,
            attempt_number: 1,
            mode: 'draft',
            evaluator_name: 'Coach Maria',
          }),
        );
        assertEquals(res.status, 409);
      } finally {
        mock.restore();
      }
    });
  },
);

Deno.test(
  'save-recruitment-evaluation: scores only conditional sections matching evaluated_positions and supports fail band',
  async () => {
    await withEnv(async () => {
      const originalFetch = globalThis.fetch;
      globalThis.fetch = (input, init) => {
        const url = new URL(input instanceof Request ? input.url : input.toString());
        const method = init?.method ?? 'GET';
        const body = init?.body ? (JSON.parse(String(init.body)) as unknown) : null;

        if (url.pathname === '/auth/v1/user') {
          return Promise.resolve(Response.json({ id: USER_ID, email: 'evaluator@example.com' }));
        }
        if (url.pathname === `/auth/v1/admin/users/${USER_ID}`) {
          return Promise.resolve(
            Response.json({ user: { id: USER_ID, email: 'evaluator@example.com' } }),
          );
        }
        if (url.pathname === '/rest/v1/admins') {
          return Promise.resolve(Response.json({ role: 'admin' }));
        }
        if (url.pathname === '/rest/v1/admin_role_permissions') {
          return Promise.resolve(Response.json([{ permission: 'canManageRecruitment' }]));
        }
        if (url.pathname === '/rest/v1/recruitment_applications') {
          return Promise.resolve(
            Response.json({
              id: APP_ID,
              full_name: 'Test Usher',
              current_step: 5,
              status: 'active',
              confirmed_role: 'Usher',
              desired_role: 'Usher',
            }),
          );
        }
        if (url.pathname === '/rest/v1/recruitment_pipeline_transactions') {
          return Promise.resolve(Response.json([]));
        }
        if (url.pathname === '/rest/v1/recruitment_evaluation_sheets' && method === 'GET') {
          return Promise.resolve(Response.json(null));
        }
        if (url.pathname === '/rest/v1/app_settings') {
          return Promise.resolve(
            Response.json({
              value: {
                evaluation_templates: {
                  Usher: {
                    title: 'Guest Service Evaluation Report',
                    recommendation_bands: [
                      { code: 'passed', min_score: 3.0, max_score: 4.0 },
                      { code: 're_evaluate', min_score: 2.5, max_score: 2.99 },
                      { code: 're_train', min_score: 2.0, max_score: 2.49 },
                      { code: 'fail', min_score: 1.0, max_score: 1.99 },
                    ],
                    sections: [
                      {
                        section_key: 'attitude',
                        allow_na: false,
                        is_active: true,
                        items: [{ item_key: 'att_1', is_active: true }],
                      },
                      {
                        section_key: 'task_usher',
                        allow_na: false,
                        is_active: true,
                        visible_when_metadata: {
                          field_key: 'evaluated_positions',
                          includes_any: ['Usher (Guest Assistant)'],
                        },
                        items: [{ item_key: 'usher_1', is_active: true }],
                      },
                      {
                        section_key: 'task_encoder',
                        allow_na: false,
                        is_active: true,
                        visible_when_metadata: {
                          field_key: 'evaluated_positions',
                          includes_any: ['Encoder'],
                        },
                        items: [{ item_key: 'enc_1', is_active: true }],
                      },
                    ],
                  },
                },
              },
            }),
          );
        }
        if (url.pathname === '/rest/v1/recruitment_evaluation_sheets' && method === 'POST') {
          const record = body as Record<string, unknown>;
          return Promise.resolve(
            Response.json({
              id: SHEET_ID,
              created_at: '2026-12-29T08:00:00Z',
              updated_at: '2026-12-29T08:00:00Z',
              ...record,
            }),
          );
        }
        return Promise.resolve(Response.json({}));
      };

      try {
        const res = await handleSaveRecruitmentEvaluation(
          createRequest({
            application_id: APP_ID,
            attempt_number: 1,
            role: 'Usher',
            mode: 'submit',
            evaluator_name: 'Admin Evaluator',
            evaluation_date: '2026-12-29T09:00:00Z',
            metadata_responses: {
              evaluated_positions: ['Usher (Guest Assistant)'],
              pc_names_verified: true,
            },
            criterion_ratings: {
              att_1: 1,
              usher_1: 2,
              // enc_1 omitted because Encoder was not selected
            },
            recommendation: 'fail',
          }),
        );

        assertEquals(res.status, 200);
        const body = (await res.json()) as {
          evaluation_sheet: {
            total_score: number;
            rated_items_count: number;
            computed_rating: number;
            computed_recommendation: string;
            recommendation: string;
          };
        };
        assertEquals(body.evaluation_sheet.total_score, 3);
        assertEquals(body.evaluation_sheet.rated_items_count, 2);
        assertEquals(body.evaluation_sheet.computed_rating, 1.5);
        assertEquals(body.evaluation_sheet.computed_recommendation, 'fail');
        assertEquals(body.evaluation_sheet.recommendation, 'fail');
      } finally {
        globalThis.fetch = originalFetch;
      }
    });
  },
);
