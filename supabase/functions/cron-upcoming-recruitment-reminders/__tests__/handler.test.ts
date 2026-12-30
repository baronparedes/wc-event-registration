import { assertEquals } from '@std/assert';

import {
  computeStepCounts,
  formatManilaDateLabel,
  formatManilaTimeLabel,
  getManilaDayBoundsIso,
  groupActivitiesByCoach,
  resolveUpcomingSundayDate,
} from '../queries.ts';
import type { ScheduledRecruitmentActivity } from '../types.ts';

const ORIGIN = 'https://app.example.com';

interface FetchMockOptions {
  cronKey?: string;
  apiKey?: string;
  configEnabled?: boolean;
  recipientRoles?: string[];
  activities?: unknown[];
  cachedBriefByKey?: Record<
    string,
    { brief_data: Record<string, unknown>; source_hash: string; generated_at: string }
  >;
  geminiResponseText?: string;
  geminiStatus?: number;
  onFetch?: (url: URL, init?: RequestInit) => void;
}

async function withEnv(
  options: FetchMockOptions = {},
  run: (handle: (req: Request) => Promise<Response>) => Promise<void>,
) {
  const names = [
    'SUPABASE_URL',
    'SUPABASE_SERVICE_ROLE_KEY',
    'ALLOWED_ORIGINS',
    'CRON_ROLE_KEY',
    'GOOGLE_API_KEY',
    'GOOGLE_GENERATIVE_AI_API_KEY',
  ];
  const previous = new Map(names.map((name) => [name, Deno.env.get(name)]));

  Deno.env.set('SUPABASE_URL', 'https://example.supabase.co');
  Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'test-service-role-key');
  Deno.env.set('ALLOWED_ORIGINS', ORIGIN);
  Deno.env.set('CRON_ROLE_KEY', options.cronKey ?? 'valid-cron-key');
  if (options.apiKey !== undefined) {
    Deno.env.set('GOOGLE_API_KEY', options.apiKey);
  } else {
    Deno.env.delete('GOOGLE_API_KEY');
    Deno.env.delete('GOOGLE_GENERATIVE_AI_API_KEY');
  }

  const defaultActivities = [
    {
      id: 'tx-1',
      application_id: 'app-1',
      step_number: 2,
      status: 'scheduled',
      scheduled_at: '2027-01-03T01:00:00.000Z', // 9:00 AM Manila
      assigned_reviewer_id: 'coach-1',
      assigned_reviewer_name: 'Pastor Joel',
      recruitment_applications: {
        id: 'app-1',
        auth_user_id: 'applicant-auth-1',
        access_token: 'tok-abc-123',
        email: 'juan@example.com',
        full_name: 'Juan Dela Cruz',
        desired_role: 'Prayer Coach',
        confirmed_role: null,
        status: 'active',
      },
    },
    {
      id: 'tx-2',
      application_id: 'app-2',
      step_number: 3,
      status: 'scheduled',
      scheduled_at: '2027-01-03T03:00:00.000Z', // 11:00 AM Manila
      assigned_reviewer_id: 'coach-1',
      assigned_reviewer_name: 'Pastor Joel',
      recruitment_applications: {
        id: 'app-2',
        auth_user_id: null,
        access_token: null,
        email: 'maria@example.com',
        full_name: 'Maria Clara',
        desired_role: 'Usher',
        confirmed_role: 'Usher',
        status: 'active',
      },
    },
    {
      id: 'tx-3',
      application_id: 'app-3',
      step_number: 4,
      status: 'scheduled',
      scheduled_at: '2027-01-03T04:00:00.000Z', // 12:00 PM Manila
      assigned_reviewer_id: null,
      assigned_reviewer_name: null,
      recruitment_applications: {
        id: 'app-3',
        auth_user_id: 'applicant-auth-3',
        access_token: null,
        email: 'pedro@example.com',
        full_name: 'Pedro Penduko',
        desired_role: 'Backroom Support',
        confirmed_role: null,
        status: 'active',
      },
    },
  ];

  const activities = options.activities ?? defaultActivities;

  const originalFetch = globalThis.fetch;
  globalThis.fetch = (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input.toString());
    options.onFetch?.(url, init);

    if (url.pathname === '/rest/v1/app_settings') {
      const keyFilter = url.searchParams.get('key') ?? '';
      if (keyFilter === 'eq.recruitment') {
        return Promise.resolve(Response.json({ value: { survey_questions: [] } }));
      }
      return Promise.resolve(
        Response.json({
          value: {
            enabled: options.configEnabled ?? true,
            recipient_roles: options.recipientRoles ?? ['vmt', 'admin'],
          },
        }),
      );
    }

    if (url.pathname === '/rest/v1/recruitment_applications') {
      const idFilter = (url.searchParams.get('id') ?? '').replace(/^eq\./, '');
      return Promise.resolve(
        Response.json({
          id: idFilter || 'app-1',
          application_type: 'new',
          status: 'active',
          current_step: 2,
          desired_role: 'Prayer Coach',
          confirmed_role: null,
          source_member_role: null,
          life_stage: 'Young Professional',
          gender: 'Male',
          vmt_registered: false,
          full_name: 'Juan Dela Cruz',
          email: 'juan@example.com',
          phone: '09171234567',
          dgroup_approval_id: null,
          service_commitments: {},
          spiritual_background: {},
          dgroup_info: {},
          survey_answers: {},
          survey_score: 5,
          survey_total: 5,
        }),
      );
    }

    if (url.pathname === '/rest/v1/recruitment_step_notes') {
      return Promise.resolve(Response.json([]));
    }

    if (url.pathname === '/rest/v1/recruitment_interview_sheets') {
      return Promise.resolve(Response.json([]));
    }

    if (url.pathname === '/rest/v1/recruitment_evaluation_sheets') {
      return Promise.resolve(Response.json([]));
    }

    if (url.pathname === '/rest/v1/recruitment_ai_briefs') {
      const method = (init?.method ?? 'GET').toUpperCase();
      if (method === 'GET') {
        const appId = (url.searchParams.get('application_id') ?? '').replace(/^eq\./, '');
        const mode = (url.searchParams.get('mode') ?? '').replace(/^eq\./, '');
        const key = `${appId}:${mode}`;
        return Promise.resolve(Response.json(options.cachedBriefByKey?.[key] ?? null));
      }
      return Promise.resolve(Response.json([], { status: 201 }));
    }

    if (
      url.hostname === 'generativelanguage.googleapis.com' ||
      url.hostname.endsWith('.googleapis.com')
    ) {
      if (options.geminiStatus && options.geminiStatus >= 400) {
        return Promise.resolve(
          new Response(JSON.stringify({ error: { message: 'AI error' } }), { status: 500 }),
        );
      }
      return Promise.resolve(
        Response.json({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text:
                      options.geminiResponseText ??
                      JSON.stringify({
                        mode: 'interview_prep',
                        summary: 'Generated interview prep summary.',
                        highlights: ['Consistent attendance'],
                        surveyGapsToClarify: [],
                        suggestedQuestions: ['Why serve?'],
                        watchouts: ['Confirm Sunday slot'],
                      }),
                  },
                ],
              },
              finishReason: 'STOP',
            },
          ],
        }),
      );
    }

    if (url.pathname === '/rest/v1/recruitment_pipeline_transactions') {
      const select = url.searchParams.get('select') ?? '';
      if (select.includes('recruitment_applications!inner')) {
        return Promise.resolve(Response.json(activities));
      }
      return Promise.resolve(Response.json([]));
    }

    if (url.pathname === '/rest/v1/users') {
      const select = url.searchParams.get('select') ?? '';
      if (select.includes('auth_user_id')) {
        return Promise.resolve(
          Response.json([
            {
              id: 'coach-1',
              auth_user_id: 'coach-auth-1',
              email: 'joel@example.com',
              full_name: 'Pastor Joel',
            },
          ]),
        );
      }
      return Promise.resolve(Response.json([]));
    }

    if (url.pathname === '/rest/v1/admins') {
      return Promise.resolve(
        Response.json([
          { auth_user_id: '11111111-1111-4111-8111-111111111111' },
          { auth_user_id: '22222222-2222-4222-8222-222222222222' },
        ]),
      );
    }

    if (url.pathname.startsWith('/auth/v1/admin/users/')) {
      const id = url.pathname.split('/').pop();
      if (id === '11111111-1111-4111-8111-111111111111') {
        return Promise.resolve(
          Response.json({ id, email: 'admin@example.com', user_metadata: {} }),
        );
      }
      if (id === '22222222-2222-4222-8222-222222222222') {
        return Promise.resolve(Response.json({ id, email: 'vmt@example.com', user_metadata: {} }));
      }
      return Promise.resolve(Response.json({ id, email: null, user_metadata: {} }));
    }

    if (url.pathname === '/rest/v1/rpc/broadcast_app_notification') {
      return Promise.resolve(Response.json('notif-digest-1'));
    }

    if (url.pathname === '/rest/v1/app_notification_recipients') {
      return Promise.resolve(Response.json([]));
    }

    if (url.pathname === '/rest/v1/user_push_subscriptions') {
      return Promise.resolve(Response.json([]));
    }

    if (url.pathname === '/rest/v1/rpc/enqueue_email_notification') {
      return Promise.resolve(Response.json(1));
    }

    if (url.pathname === '/functions/v1/cron-process-email-queue') {
      return Promise.resolve(Response.json({ success: true }));
    }

    if (url.pathname === '/rest/v1/rpc/check_rate_limit') {
      return Promise.resolve(Response.json({ allowed: true, remaining: 9 }));
    }

    return Promise.resolve(Response.json({}));
  };

  try {
    const mod = await import('../handler.ts');
    await run(mod.handleCronUpcomingRecruitmentReminders);
  } finally {
    globalThis.fetch = originalFetch;
    for (const [name, value] of previous.entries()) {
      if (value === undefined) Deno.env.delete(name);
      else Deno.env.set(name, value);
    }
  }
}

Deno.test(
  'queries helpers resolve Manila Sunday, day bounds, step counts, and coach grouping',
  () => {
    // Friday 2027-01-01 09:00 Asia/Manila -> Sunday 2027-01-03
    const fridayManilaMs = Date.parse('2027-01-01T09:00:00+08:00');
    assertEquals(resolveUpcomingSundayDate(undefined, fridayManilaMs), '2027-01-03');
    assertEquals(resolveUpcomingSundayDate('2027-01-10', fridayManilaMs), '2027-01-10');

    const bounds = getManilaDayBoundsIso('2027-01-03');
    assertEquals(bounds.startIso, '2027-01-02T16:00:00.000Z');
    assertEquals(bounds.endIso, '2027-01-03T16:00:00.000Z');

    assertEquals(formatManilaDateLabel('2027-01-03'), 'Sunday, January 3, 2027');
    assertEquals(formatManilaTimeLabel('2027-01-03T01:00:00.000Z'), '9:00 AM');

    const sample: ScheduledRecruitmentActivity[] = [
      {
        transactionId: 'tx-1',
        applicationId: 'app-1',
        authUserId: null,
        accessToken: null,
        applicantEmail: 'a@example.com',
        applicantName: 'Alice',
        role: 'Usher',
        stepNumber: 2,
        stepLabel: 'Interview',
        scheduledAt: '2027-01-03T01:00:00.000Z',
        timeLabel: '9:00 AM',
        assignedReviewerId: 'coach-1',
        assignedReviewerName: 'Coach A',
      },
      {
        transactionId: 'tx-2',
        applicationId: 'app-2',
        authUserId: null,
        accessToken: null,
        applicantEmail: 'b@example.com',
        applicantName: 'Bob',
        role: 'Prayer Coach',
        stepNumber: 3,
        stepLabel: 'Orientation',
        scheduledAt: '2027-01-03T02:00:00.000Z',
        timeLabel: '10:00 AM',
        assignedReviewerId: 'coach-1',
        assignedReviewerName: 'Coach A',
      },
      {
        transactionId: 'tx-3',
        applicationId: 'app-3',
        authUserId: null,
        accessToken: null,
        applicantEmail: 'c@example.com',
        applicantName: 'Charlie',
        role: 'Usher',
        stepNumber: 2,
        stepLabel: 'Interview',
        scheduledAt: '2027-01-03T03:00:00.000Z',
        timeLabel: '11:00 AM',
        assignedReviewerId: null,
        assignedReviewerName: null,
      },
    ];

    const groups = groupActivitiesByCoach(sample);
    assertEquals(groups.length, 1);
    assertEquals(groups[0].coachId, 'coach-1');
    assertEquals(groups[0].activities.length, 2);

    const counts = computeStepCounts(sample);
    assertEquals(counts, [
      { stepLabel: 'Interview', count: 2 },
      { stepLabel: 'Orientation', count: 1 },
    ]);
  },
);

Deno.test('handler rejects unauthorized requests missing valid X-Cron-Key', async () => {
  await withEnv({}, async (handle) => {
    const req = new Request(
      'https://example.supabase.co/functions/v1/cron-upcoming-recruitment-reminders',
      {
        method: 'POST',
        headers: {
          Origin: ORIGIN,
          'Content-Type': 'application/json',
          'X-Cron-Key': 'wrong-key',
        },
        body: JSON.stringify({}),
      },
    );

    const res = await handle(req);
    assertEquals(res.status, 401);
  });
});

Deno.test('handler skips sending when disabled and force is not set', async () => {
  let enqueued = 0;

  await withEnv(
    {
      configEnabled: false,
      onFetch: (url) => {
        if (url.pathname === '/rest/v1/rpc/enqueue_email_notification') {
          enqueued += 1;
        }
      },
    },
    async (handle) => {
      const req = new Request(
        'https://example.supabase.co/functions/v1/cron-upcoming-recruitment-reminders',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Cron-Key': 'valid-cron-key',
          },
          body: JSON.stringify({ sunday_date: '2027-01-03' }),
        },
      );

      const res = await handle(req);
      assertEquals(res.status, 200);
      const body = await res.json();
      assertEquals(body.success, true);
      assertEquals(body.skipped, true);
      assertEquals(body.reason, 'disabled');
      assertEquals(enqueued, 0);
    },
  );
});

Deno.test('handler skips sending when there are no upcoming scheduled activities', async () => {
  let enqueued = 0;

  await withEnv(
    {
      activities: [],
      onFetch: (url) => {
        if (url.pathname === '/rest/v1/rpc/enqueue_email_notification') {
          enqueued += 1;
        }
      },
    },
    async (handle) => {
      const req = new Request(
        'https://example.supabase.co/functions/v1/cron-upcoming-recruitment-reminders',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Cron-Key': 'valid-cron-key',
          },
          body: JSON.stringify({ sunday_date: '2027-01-03', force: true }),
        },
      );

      const res = await handle(req);
      assertEquals(res.status, 200);
      const body = await res.json();
      assertEquals(body.success, true);
      assertEquals(body.skipped, true);
      assertEquals(body.reason, 'no_upcoming_activities');
      assertEquals(body.totalActivities, 0);
      assertEquals(enqueued, 0);
    },
  );
});

Deno.test(
  'handler dispatches applicant, consolidated coach, and admin digest emails and notifications',
  async () => {
    const enqueuedSlugs: string[] = [];
    const enqueuedActionUrls: string[] = [];
    let emailProcessorTriggered = false;

    await withEnv(
      {
        onFetch: (url, init) => {
          if (url.pathname === '/rest/v1/rpc/enqueue_email_notification' && init?.body) {
            const parsed = JSON.parse(String(init.body)) as {
              payload?: { template_slug?: string; metadata?: { action_url?: string } };
            };
            if (parsed.payload?.template_slug) {
              enqueuedSlugs.push(parsed.payload.template_slug);
            }
            if (parsed.payload?.metadata?.action_url) {
              enqueuedActionUrls.push(parsed.payload.metadata.action_url);
            }
          }
          if (url.pathname === '/functions/v1/cron-process-email-queue') {
            emailProcessorTriggered = true;
          }
        },
      },
      async (handle) => {
        const req = new Request(
          'https://example.supabase.co/functions/v1/cron-upcoming-recruitment-reminders',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Cron-Key': 'valid-cron-key',
            },
            body: JSON.stringify({ sunday_date: '2027-01-03' }),
          },
        );

        const res = await handle(req);
        assertEquals(res.status, 200);
        const body = await res.json();
        assertEquals(body.success, true);
        assertEquals(body.skipped, false);
        assertEquals(body.totalActivities, 3);
        assertEquals(body.unassignedCount, 1);
        // 3 applicants + 1 consolidated coach + 2 admin digest recipients = 6 total emails
        assertEquals(body.applicantEmails, 3);
        assertEquals(body.coachEmails, 1);
        assertEquals(body.digestEmails, 2);
        assertEquals(body.emailDeliveries, 6);
        assertEquals(emailProcessorTriggered, true);
        assertEquals(enqueuedSlugs.filter((s) => s === 'recruitment-activity-reminder').length, 3);
        assertEquals(enqueuedSlugs.filter((s) => s === 'recruitment-coach-reminder').length, 1);
        assertEquals(enqueuedSlugs.filter((s) => s === 'recruitment-upcoming-digest').length, 2);
        assertEquals(
          enqueuedActionUrls.some((url) => url.endsWith('/recruitment?token=tok-abc-123')),
          true,
        );
      },
    );
  },
);

Deno.test(
  'handler embeds Hub AI Prep Brief in coach reminder email for Step 2 and Step 5 sessions',
  async () => {
    let coachSessionsHtml = '';

    await withEnv(
      {
        activities: [
          {
            id: 'tx-interview',
            application_id: 'app-1',
            step_number: 2,
            status: 'scheduled',
            scheduled_at: '2027-01-03T01:00:00.000Z',
            assigned_reviewer_id: 'coach-1',
            assigned_reviewer_name: 'Pastor Joel',
            recruitment_applications: {
              id: 'app-1',
              auth_user_id: null,
              access_token: null,
              email: 'juan@example.com',
              full_name: 'Juan Dela Cruz',
              desired_role: 'Prayer Coach',
              confirmed_role: null,
              status: 'active',
            },
          },
          {
            id: 'tx-eval',
            application_id: 'app-2',
            step_number: 5,
            status: 'scheduled',
            scheduled_at: '2027-01-03T03:00:00.000Z',
            assigned_reviewer_id: 'coach-1',
            assigned_reviewer_name: 'Pastor Joel',
            recruitment_applications: {
              id: 'app-2',
              auth_user_id: null,
              access_token: null,
              email: 'maria@example.com',
              full_name: 'Maria Clara',
              desired_role: 'Usher',
              confirmed_role: 'Usher',
              status: 'active',
            },
          },
        ],
        cachedBriefByKey: {
          'app-1:interview_prep': {
            brief_data: {
              mode: 'interview_prep',
              summary: 'Strong ministry readiness with one survey point to clarify.',
              highlights: ['Consistent DGroup attendance'],
              surveyGapsToClarify: [
                {
                  topic: 'Salvation by Grace',
                  questionRef: 'Q1',
                  guidance: 'Review Ephesians 2:8-9.',
                },
              ],
              suggestedQuestions: ['Share your testimony.'],
              watchouts: ['Verify 9:00 AM availability'],
              generatedAt: '2027-01-01T00:00:00.000Z',
            },
            source_hash: 'cached-hash-1',
            generated_at: '2027-01-01T00:00:00.000Z',
          },
          'app-2:evaluation_prep': {
            brief_data: {
              mode: 'evaluation_prep',
              summary: 'Warm hospitality observed during interview.',
              strengths: ['Welcoming presence'],
              areasToObserve: ['Greeting flow during peak entry'],
              suggestedFocusPoints: ['Observe seating guidance'],
              readinessSignal: 'strong',
              generatedAt: '2027-01-01T00:00:00.000Z',
            },
            source_hash: 'cached-hash-2',
            generated_at: '2027-01-01T00:00:00.000Z',
          },
        },
        onFetch: (url, init) => {
          if (url.pathname === '/rest/v1/rpc/enqueue_email_notification' && init?.body) {
            const parsed = JSON.parse(String(init.body)) as {
              payload?: { template_slug?: string; metadata?: { sessions_html?: string } };
            };
            if (parsed.payload?.template_slug === 'recruitment-coach-reminder') {
              coachSessionsHtml = parsed.payload.metadata?.sessions_html ?? '';
            }
          }
        },
      },
      async (handle) => {
        const req = new Request(
          'https://example.supabase.co/functions/v1/cron-upcoming-recruitment-reminders',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Cron-Key': 'valid-cron-key',
            },
            body: JSON.stringify({ sunday_date: '2027-01-03' }),
          },
        );

        const res = await handle(req);
        assertEquals(res.status, 200);
        const body = await res.json();
        assertEquals(body.coachEmails, 1);
        assertEquals(coachSessionsHtml.includes('Hub AI Interview Prep Brief'), true);
        assertEquals(
          coachSessionsHtml.includes('Strong ministry readiness with one survey point to clarify.'),
          true,
        );
        assertEquals(coachSessionsHtml.includes('Hub AI Evaluation Prep Brief'), true);
        assertEquals(
          coachSessionsHtml.includes('Warm hospitality observed during interview.'),
          true,
        );
      },
    );
  },
);

Deno.test('handler still sends coach reminder email when AI brief generation fails', async () => {
  let coachSessionsHtml = '';

  await withEnv(
    {
      apiKey: 'fake-key',
      geminiStatus: 500,
      onFetch: (url, init) => {
        if (url.pathname === '/rest/v1/rpc/enqueue_email_notification' && init?.body) {
          const parsed = JSON.parse(String(init.body)) as {
            payload?: { template_slug?: string; metadata?: { sessions_html?: string } };
          };
          if (parsed.payload?.template_slug === 'recruitment-coach-reminder') {
            coachSessionsHtml = parsed.payload.metadata?.sessions_html ?? '';
          }
        }
      },
    },
    async (handle) => {
      const req = new Request(
        'https://example.supabase.co/functions/v1/cron-upcoming-recruitment-reminders',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Cron-Key': 'valid-cron-key',
          },
          body: JSON.stringify({ sunday_date: '2027-01-03' }),
        },
      );

      const res = await handle(req);
      assertEquals(res.status, 200);
      const body = await res.json();
      assertEquals(body.coachEmails, 1);
      assertEquals(coachSessionsHtml.includes('Juan Dela Cruz'), true);
      assertEquals(coachSessionsHtml.includes('Hub AI Interview Prep Brief'), false);
    },
  );
});
