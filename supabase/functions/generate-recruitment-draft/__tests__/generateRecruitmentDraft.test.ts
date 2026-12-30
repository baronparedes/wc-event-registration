import { assertEquals, assertMatch, assertStringIncludes, assertThrows } from '@std/assert';

import { getSystemPrompt, getUserPrompt, parseDraftResponse } from '../prompt.ts';
import {
  type AnonymizedRecruitmentContext,
  generateRecruitmentDraftPayloadSchema,
} from '../types.ts';

const ORIGIN = 'https://app.example.com';
const SAMPLE_APP_ID = '11111111-2222-4333-8444-555555555555';
const SAMPLE_APPROVAL_ID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

function isHostnameAllowed(hostname: string, domain: string): boolean {
  return hostname === domain || hostname.endsWith(`.${domain}`);
}

interface MockEnvOptions {
  apiKey?: string;
  userId?: string;
  userEmail?: string;
  adminRole?: string | null;
  permissions?: string[];
  applicationExists?: boolean;
  assignedReviewerId?: string | null;
  transactionStatus?: string;
  memberRowId?: string | null;
  geminiResponsePayload?: Record<string, unknown>;
  onGeminiRequestBody?: (bodyText: string) => void;
}

async function withEnv(
  options: MockEnvOptions,
  run: (handle: (req: Request) => Promise<Response>) => Promise<void>,
) {
  const userId = options.userId ?? crypto.randomUUID();
  const userEmail = options.userEmail ?? 'reviewer@example.com';
  const names = [
    'SUPABASE_URL',
    'SUPABASE_SERVICE_ROLE_KEY',
    'ALLOWED_ORIGINS',
    'GOOGLE_API_KEY',
    'GOOGLE_GENERATIVE_AI_API_KEY',
  ];
  const previous = new Map(names.map((name) => [name, Deno.env.get(name)]));

  Deno.env.set('SUPABASE_URL', 'https://example.supabase.co');
  Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'test-service-role-key');
  Deno.env.set('ALLOWED_ORIGINS', ORIGIN);

  if (options.apiKey !== undefined) {
    Deno.env.set('GOOGLE_API_KEY', options.apiKey);
  } else {
    Deno.env.delete('GOOGLE_API_KEY');
    Deno.env.delete('GOOGLE_GENERATIVE_AI_API_KEY');
  }

  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const reqUrl = input instanceof Request ? input.url : input.toString();
    const url = new URL(reqUrl);

    if (url.pathname === '/auth/v1/user') {
      return Response.json({ id: userId, email: userEmail });
    }

    if (url.pathname === `/auth/v1/admin/users/${userId}`) {
      return Response.json({ id: userId, email: userEmail });
    }

    if (url.pathname === '/rest/v1/admins') {
      if (!options.adminRole) {
        return Response.json(null);
      }
      return Response.json({ role: options.adminRole });
    }

    if (url.pathname === '/rest/v1/admin_role_permissions') {
      const perms = (options.permissions ?? []).map((permission) => ({ permission }));
      return Response.json(perms);
    }

    if (url.pathname === '/rest/v1/recruitment_applications') {
      if (options.applicationExists === false) {
        return Response.json(null);
      }
      const fiveDaysAgo = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString();
      return Response.json({
        id: SAMPLE_APP_ID,
        current_step: 4,
        status: 'active',
        confirmed_role: 'Prayer Coach',
        desired_role: 'Prayer Coach',
        application_type: 'new',
        dgroup_approval_id: SAMPLE_APPROVAL_ID,
        survey_score: 9,
        survey_total: 10,
        created_at: fiveDaysAgo,
        updated_at: fiveDaysAgo,
      });
    }

    if (url.pathname === '/rest/v1/recruitment_pipeline_transactions') {
      const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();
      return Response.json([
        {
          step_number: 4,
          step_key: 'observation',
          status: options.transactionStatus ?? 'scheduled',
          attempt_number: 1,
          assigned_reviewer_id: options.assignedReviewerId ?? null,
          scheduled_at: '2026-06-14T09:00:00Z',
          completed_at: null,
          created_at: threeDaysAgo,
        },
      ]);
    }

    if (url.pathname === '/rest/v1/users') {
      if (options.memberRowId) {
        return Response.json([{ id: options.memberRowId }]);
      }
      return Response.json([]);
    }

    if (url.pathname === '/rest/v1/recruitment_evaluation_sheets') {
      return Response.json({
        computed_rating: 3.4,
        computed_recommendation: 'passed',
        recommendation: 'passed',
        rated_items_count: 5,
        total_score: 17,
        attempt_number: 1,
        status: 'submitted',
      });
    }

    if (url.pathname === '/rest/v1/recruitment_interview_sheets') {
      return Response.json({
        recommendation: 'recommended',
        status: 'submitted',
        attempt_number: 1,
      });
    }

    if (url.pathname === '/rest/v1/approval_requests') {
      const sixDaysAgo = new Date(Date.now() - 6 * 24 * 60 * 60 * 1000).toISOString();
      return Response.json({
        status: 'pending',
        created_at: sixDaysAgo,
        decided_at: null,
      });
    }

    if (
      isHostnameAllowed(url.hostname, 'googleapis.com') ||
      isHostnameAllowed(url.hostname, 'generativelanguage.googleapis.com')
    ) {
      let bodyText = '';
      if (typeof init?.body === 'string') {
        bodyText = init.body;
      } else if (input instanceof Request) {
        bodyText = await input.clone().text();
      }
      options.onGeminiRequestBody?.(bodyText);

      const payload = options.geminiResponsePayload ?? {
        viber: 'Hi {{applicant_name}}, checking in on your Observation step!',
        sms: 'Hi {{applicant_name}}, quick follow-up on your Observation schedule.',
        email: {
          subject: 'Checking in on your Welcome Center application',
          body: 'Hi {{applicant_name}}, we wanted to follow up on your upcoming Observation step.',
        },
      };

      return Response.json({
        candidates: [
          {
            content: {
              parts: [{ text: JSON.stringify(payload) }],
            },
            finishReason: 'STOP',
          },
        ],
        usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 80, totalTokenCount: 180 },
      });
    }

    return new Response(`Not Found: ${url.pathname}`, { status: 404 });
  };

  try {
    const { handleGenerateRecruitmentDraft } = await import('../handler.ts');
    await run(handleGenerateRecruitmentDraft);
  } finally {
    globalThis.fetch = originalFetch;
    for (const [name, value] of previous) {
      if (value === undefined) Deno.env.delete(name);
      else Deno.env.set(name, value);
    }
  }
}

function makeRequest(body: unknown, authenticated = true): Request {
  const headers = new Headers({
    origin: ORIGIN,
    'content-type': 'application/json',
    'x-forwarded-for': `198.51.100.${Math.floor(Math.random() * 200) + 1}`,
  });
  if (authenticated) {
    headers.set('authorization', 'Bearer test-access-token');
  }
  return new Request('https://example.functions/generate-recruitment-draft', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
}

// 1. Schema Validation Tests
Deno.test('generateRecruitmentDraftPayloadSchema validates defaults and bounds', () => {
  const parsed = generateRecruitmentDraftPayloadSchema.parse({
    applicationId: SAMPLE_APP_ID,
    mode: 'applicant_nudge',
  });
  assertEquals(parsed.tone, 'encouraging');
  assertEquals(parsed.stepNumber, undefined);

  const invalidUuid = generateRecruitmentDraftPayloadSchema.safeParse({
    applicationId: 'not-a-uuid',
    mode: 'applicant_nudge',
  });
  assertEquals(invalidUuid.success, false);

  const invalidStep = generateRecruitmentDraftPayloadSchema.safeParse({
    applicationId: SAMPLE_APP_ID,
    mode: 'coaching_feedback',
    stepNumber: 10,
  });
  assertEquals(invalidStep.success, false);

  const tooLongNotes = generateRecruitmentDraftPayloadSchema.safeParse({
    applicationId: SAMPLE_APP_ID,
    mode: 'coaching_feedback',
    rawNotes: 'a'.repeat(2001),
  });
  assertEquals(tooLongNotes.success, false);
});

// 2. Prompt & PII Exclusion Tests
Deno.test('getSystemPrompt enforces placeholders and zero PII for all modes', () => {
  const nudgePrompt = getSystemPrompt('applicant_nudge');
  assertStringIncludes(nudgePrompt, '{{applicant_name}}');
  assertMatch(nudgePrompt, /Zero PII Leakage/);

  const endorsementPrompt = getSystemPrompt('endorsement_reminder');
  assertStringIncludes(endorsementPrompt, '{{leader_name}}');
  assertStringIncludes(endorsementPrompt, '{{applicant_name}}');
  assertMatch(endorsementPrompt, /Zero PII Leakage/);

  const coachingPrompt = getSystemPrompt('coaching_feedback');
  assertStringIncludes(coachingPrompt, '"feedback"');
  assertStringIncludes(coachingPrompt, '"keyPoints"');
  assertMatch(coachingPrompt, /Zero PII Leakage/);
});

Deno.test('getUserPrompt formats anonymized recruitment context without PII', () => {
  const context: AnonymizedRecruitmentContext = {
    role: 'Prayer Coach',
    applicationType: 'new',
    applicationStatus: 'active',
    currentStepNumber: 5,
    currentStepTitle: 'Evaluation',
    targetStepNumber: 5,
    targetStepTitle: 'Evaluation',
    daysStalled: 7,
    latestStepStatus: 'in_progress',
    scheduledAt: '2026-06-14T09:00:00Z',
    attemptNumber: 1,
    endorsementStatus: 'pending',
    endorsementPendingDays: 6,
    surveyScoreSummary: '9/10',
    evaluationSummary: {
      computedRating: 3.5,
      computedRecommendation: 'passed',
      recommendation: 'passed',
      ratedItemsCount: 4,
      totalScore: 14,
      attemptNumber: 1,
      status: 'submitted',
    },
    interviewSummary: {
      recommendation: 'recommended',
      status: 'submitted',
      attemptNumber: 1,
    },
    outcomeIntent: 'complete',
    rawNotes: 'Warm greeting, strong listening skills, needs slightly louder voice in lobby.',
  };

  const prompt = getUserPrompt({
    mode: 'coaching_feedback',
    tone: 'pastoral',
    context,
  });

  assertStringIncludes(prompt, 'Prayer Coach');
  assertStringIncludes(prompt, 'Step 5 — Evaluation');
  assertStringIncludes(prompt, 'Days Since Last Pipeline Activity: 7');
  assertStringIncludes(prompt, 'rating=3.5/4');
  assertStringIncludes(prompt, 'pending 6 days');
  assertStringIncludes(prompt, 'Warm greeting, strong listening skills');
});

// 3. Parser Tests
Deno.test(
  'parseDraftResponse parses outreach and coaching feedback JSON including fenced blocks',
  () => {
    const fencedOutreach =
      '```json\n{"viber":"Hi {{applicant_name}}!","sms":"Hi {{applicant_name}}","email":{"subject":"Follow-up","body":"Hello {{applicant_name}}"}}\n```';
    const outreach = parseDraftResponse(fencedOutreach, 'applicant_nudge');
    assertEquals(outreach.mode, 'applicant_nudge');
    if (outreach.mode === 'applicant_nudge') {
      assertEquals(outreach.viber, 'Hi {{applicant_name}}!');
      assertEquals(outreach.sms, 'Hi {{applicant_name}}');
      assertEquals(outreach.email.subject, 'Follow-up');
    }

    const coachingRaw = JSON.stringify({
      feedback: 'Great warmth and attentiveness during observation.',
      keyPoints: ['Welcoming presence', 'Continue practicing clear handoffs'],
    });
    const coaching = parseDraftResponse(coachingRaw, 'coaching_feedback');
    assertEquals(coaching.mode, 'coaching_feedback');
    if (coaching.mode === 'coaching_feedback') {
      assertEquals(coaching.feedback, 'Great warmth and attentiveness during observation.');
      assertEquals(coaching.keyPoints.length, 2);
    }

    assertThrows(() => parseDraftResponse('not json at all', 'applicant_nudge'));
    assertThrows(() => parseDraftResponse('{"viber":""}', 'applicant_nudge'));
  },
);

// 4. Handler Auth & End-to-End Tests
Deno.test('handler returns 401 when unauthenticated', async () => {
  await withEnv({ apiKey: 'test-key' }, async (handle) => {
    const res = await handle(
      makeRequest({ applicationId: SAMPLE_APP_ID, mode: 'applicant_nudge' }, false),
    );
    assertEquals(res.status, 401);
  });
});

Deno.test(
  'handler allows admin with canManageRecruitment and sends zero PII to Gemini',
  async () => {
    let capturedGeminiBody = '';
    await withEnv(
      {
        apiKey: 'test-key',
        adminRole: 'admin',
        permissions: ['canManageRecruitment'],
        onGeminiRequestBody: (body) => {
          capturedGeminiBody = body;
        },
      },
      async (handle) => {
        const res = await handle(
          makeRequest({
            applicationId: SAMPLE_APP_ID,
            mode: 'applicant_nudge',
            tone: 'encouraging',
          }),
        );
        assertEquals(res.status, 200);
        const data = await res.json();
        assertEquals(data.success, true);
        assertEquals(data.draft.mode, 'applicant_nudge');
        assertStringIncludes(data.draft.viber, '{{applicant_name}}');
        assertStringIncludes(capturedGeminiBody, 'Prayer Coach');
        assertEquals(capturedGeminiBody.includes('reviewer@example.com'), false);
      },
    );
  },
);

Deno.test('handler allows admin with canReviewRecruitment for endorsement_reminder', async () => {
  await withEnv(
    {
      apiKey: 'test-key',
      adminRole: 'slod',
      permissions: ['canReviewRecruitment'],
      geminiResponsePayload: {
        viber: 'Hi {{leader_name}}, gentle reminder on {{applicant_name}} endorsement.',
        sms: 'Hi {{leader_name}}, reminder for {{applicant_name}} endorsement.',
        email: {
          subject: 'DGroup Endorsement Reminder',
          body: 'Hi {{leader_name}}, please review the endorsement for {{applicant_name}}.',
        },
      },
    },
    async (handle) => {
      const res = await handle(
        makeRequest({
          applicationId: SAMPLE_APP_ID,
          mode: 'endorsement_reminder',
          tone: 'pastoral',
        }),
      );
      assertEquals(res.status, 200);
      const data = await res.json();
      assertEquals(data.success, true);
      assertEquals(data.draft.mode, 'endorsement_reminder');
      assertStringIncludes(data.draft.viber, '{{leader_name}}');
    },
  );
});

Deno.test('handler allows non-admin assigned reviewer for coaching_feedback only', async () => {
  const reviewerAuthId = crypto.randomUUID();
  const reviewerMemberId = crypto.randomUUID();

  await withEnv(
    {
      apiKey: 'test-key',
      userId: reviewerAuthId,
      adminRole: null,
      permissions: [],
      memberRowId: reviewerMemberId,
      assignedReviewerId: reviewerMemberId,
      transactionStatus: 'scheduled',
      geminiResponsePayload: {
        feedback: 'Thank you for your heart to serve. Keep practicing clear welcome greetings.',
        keyPoints: ['Strong hospitality', 'Clearer handoff instructions'],
      },
    },
    async (handle) => {
      // Allowed for coaching_feedback
      const coachingRes = await handle(
        makeRequest({
          applicationId: SAMPLE_APP_ID,
          mode: 'coaching_feedback',
          stepNumber: 4,
          outcomeIntent: 'complete',
          rawNotes: 'Very welcoming, slight hesitation on handoff.',
        }),
      );
      assertEquals(coachingRes.status, 200);
      const coachingData = await coachingRes.json();
      assertEquals(coachingData.success, true);
      assertEquals(coachingData.draft.mode, 'coaching_feedback');

      // Forbidden for applicant_nudge
      const nudgeRes = await handle(
        makeRequest({
          applicationId: SAMPLE_APP_ID,
          mode: 'applicant_nudge',
        }),
      );
      assertEquals(nudgeRes.status, 403);
    },
  );
});

Deno.test('handler rejects non-admin who is not an assigned reviewer with 403', async () => {
  await withEnv(
    {
      apiKey: 'test-key',
      adminRole: null,
      permissions: [],
      assignedReviewerId: crypto.randomUUID(),
    },
    async (handle) => {
      const res = await handle(
        makeRequest({
          applicationId: SAMPLE_APP_ID,
          mode: 'coaching_feedback',
        }),
      );
      assertEquals(res.status, 403);
    },
  );
});

Deno.test(
  'handler returns 404 when application does not exist and 500 when API key missing',
  async () => {
    await withEnv(
      {
        apiKey: 'test-key',
        adminRole: 'admin',
        permissions: ['canManageRecruitment'],
        applicationExists: false,
      },
      async (handle) => {
        const res = await handle(
          makeRequest({ applicationId: SAMPLE_APP_ID, mode: 'applicant_nudge' }),
        );
        assertEquals(res.status, 404);
      },
    );

    await withEnv(
      {
        apiKey: undefined,
        adminRole: 'admin',
        permissions: ['canManageRecruitment'],
      },
      async (handle) => {
        const res = await handle(
          makeRequest({ applicationId: SAMPLE_APP_ID, mode: 'applicant_nudge' }),
        );
        assertEquals(res.status, 500);
      },
    );
  },
);
