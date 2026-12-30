import { assertEquals, assertMatch, assertStringIncludes } from '@std/assert';

import {
  getSystemPrompt,
  getUserPrompt,
  parseBriefResponse,
  sanitizeRecruitmentContext,
  scrubPiiText,
} from '../prompt.ts';
import { computeSourceHash } from '../service.ts';
import { type RecruitmentBrief, generateRecruitmentBriefPayloadSchema } from '../types.ts';

const ORIGIN = 'https://app.example.com';
const SAMPLE_APP_ID = '11111111-1111-4111-8111-111111111111';

function isHostnameAllowed(hostname: string, domain: string): boolean {
  return hostname === domain || hostname.endsWith(`.${domain}`);
}

function makeRawRecruitmentData() {
  return {
    application: {
      application_type: 'new',
      status: 'active',
      current_step: 2,
      desired_role: 'Prayer Coach',
      confirmed_role: null,
      source_member_role: null,
      life_stage: 'Young Professional',
      gender: 'Female',
      vmt_registered: false,
      full_name: 'Maria Clara Santos',
      first_name: 'Maria',
      last_name: 'Santos',
      middle_name: 'Clara',
      nickname: 'Ria',
      email: 'maria.santos@example.com',
      phone: '+63 917 555 1234',
      date_of_birth: '1995-05-14',
      dgroup_approval_id: '22222222-2222-4222-8222-222222222222',
      service_commitments: {
        first_sunday: '9:00 AM',
        second_sunday: '9:00 AM',
        emergency_contact_name: 'Jose Santos',
      },
      spiritual_background: {
        glc1_completed: true,
        other_ministries: 'Ushering at previous church',
        home_address: '123 Katipunan Ave, Quezon City',
      },
      dgroup_info: {
        is_member: true,
        consistent: true,
        duration: '2 years',
        leader_name: 'Pastor Juan Dela Cruz',
        leader_email: 'juan.delacruz@example.com',
        leader_phone: '09181234567',
      },
      survey_answers: {
        q_salvation: 'false',
        q_grace: 'true',
      },
      survey_score: 1,
      survey_total: 2,
    },
    transactions: [
      {
        step_number: 1,
        step_key: 'application',
        attempt_number: 1,
        status: 'completed',
        notes: 'Contacted Maria at maria.santos@example.com or 0917-555-1234.',
      },
    ],
    stepNotes: [
      {
        step_number: 2,
        author_role: 'slod',
        content: 'Ria seems eager to serve. Reach her at 09175551234 if rescheduled.',
      },
    ],
    interviewSheets: [
      {
        attempt_number: 1,
        status: 'submitted',
        recommendation: 'recommended',
        overall_remarks: 'Maria Clara Santos showed strong compassion and clarity.',
        checklist_responses: {
          glc1: { answer: 'yes', remarks: 'Completed GLC1 last year' },
        },
        question_responses: {
          testimony: { notes: 'Clear gospel testimony', selected_methods: ['Direct Sharing'] },
        },
      },
    ],
    evaluationSheets: [
      {
        attempt_number: 1,
        role: 'Prayer Coach',
        status: 'submitted',
        computed_rating: 3.7,
        computed_recommendation: 'passed',
        recommendation: 'passed',
        comments: 'Handled prayer session gently and biblically.',
        rated_items_count: 10,
      },
    ],
    endorsement: {
      status: 'approved',
      decision_notes: 'Maria is faithful in DGroup. Email me at leader@example.com.',
      metadata: {
        overridden_by_admin: false,
        attestation_answers: {
          consistent_attendance: true,
          leader_phone: '09181234567',
        },
      },
    },
    recruitmentSettings: {
      survey_questions: [
        {
          field_key: 'q_salvation',
          label: 'Salvation is by grace through faith alone.',
          correct_answer: 'true',
          explanation: 'Ephesians 2:8-9 affirms salvation is a gift of grace.',
        },
        {
          field_key: 'q_grace',
          label: 'Good works are the fruit of salvation.',
          correct_answer: 'true',
        },
      ],
    },
  };
}

interface EnvOptions {
  apiKey?: string;
  userId?: string;
  adminRole?: string | null;
  permissions?: string[];
  applicationExists?: boolean;
  assignedReviewerId?: string | null;
  assignedTxStatus?: string;
  memberRowId?: string | null;
  geminiResponseText?: string;
  geminiStatus?: number;
  cachedBriefRow?: {
    brief_data: RecruitmentBrief;
    source_hash: string;
    generated_at: string;
  } | null;
  onGeminiCall?: () => void;
  onBriefUpsert?: (body: unknown) => void;
}

async function withEnv(
  options: EnvOptions = {},
  run: (handle: (req: Request) => Promise<Response>) => Promise<void>,
) {
  const userId = options.userId ?? crypto.randomUUID();
  const names = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'ALLOWED_ORIGINS', 'GOOGLE_API_KEY'];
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

  const raw = makeRawRecruitmentData();

  const defaultGeminiText = JSON.stringify({
    mode: 'interview_prep',
    summary:
      'The applicant has a consistent DGroup background and missed one biblical survey item.',
    highlights: ['Consistent DGroup member for 2 years', 'Completed GLC 1'],
    surveyGapsToClarify: [
      {
        topic: 'Salvation by Grace',
        questionRef: 'Q1 (q_salvation)',
        guidance: 'Gently clarify Ephesians 2:8-9 during the interview.',
      },
    ],
    suggestedQuestions: ['How did you come to understand salvation by grace through faith?'],
    watchouts: ['Confirm Sunday 9:00 AM availability across all Sundays.'],
  });

  const originalFetch = globalThis.fetch;
  globalThis.fetch = (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input.toString());
    const method = (
      init?.method ?? (input instanceof Request ? input.method : 'GET')
    ).toUpperCase();

    if (url.pathname === '/auth/v1/user') {
      return Promise.resolve(Response.json({ id: userId, email: 'reviewer@example.com' }));
    }
    if (url.pathname.startsWith('/auth/v1/admin/users/')) {
      return Promise.resolve(Response.json({ id: userId, email: 'reviewer@example.com' }));
    }
    if (url.pathname === '/rest/v1/admins') {
      if (options.adminRole === null) {
        return Promise.resolve(Response.json(null));
      }
      return Promise.resolve(Response.json({ role: options.adminRole ?? 'admin' }));
    }
    if (url.pathname === '/rest/v1/admin_role_permissions') {
      const perms = options.permissions ?? ['canReviewRecruitment'];
      return Promise.resolve(Response.json(perms.map((permission) => ({ permission }))));
    }
    if (url.pathname === '/rest/v1/users') {
      if (options.memberRowId) {
        return Promise.resolve(Response.json([{ id: options.memberRowId }]));
      }
      return Promise.resolve(Response.json([]));
    }
    if (url.pathname === '/rest/v1/recruitment_applications') {
      if (options.applicationExists === false) {
        return Promise.resolve(Response.json(null));
      }
      return Promise.resolve(Response.json({ id: SAMPLE_APP_ID, ...raw.application }));
    }
    if (url.pathname === '/rest/v1/recruitment_pipeline_transactions') {
      return Promise.resolve(
        Response.json([
          {
            step_number: 2,
            step_key: 'interview',
            attempt_number: 1,
            status: options.assignedTxStatus ?? 'scheduled',
            notes: 'Scheduled for Sunday',
            assigned_reviewer_id: options.assignedReviewerId ?? null,
            created_at: '2026-01-01T00:00:00Z',
          },
        ]),
      );
    }
    if (url.pathname === '/rest/v1/recruitment_step_notes') {
      return Promise.resolve(Response.json(raw.stepNotes));
    }
    if (url.pathname === '/rest/v1/recruitment_interview_sheets') {
      return Promise.resolve(Response.json(raw.interviewSheets));
    }
    if (url.pathname === '/rest/v1/recruitment_evaluation_sheets') {
      return Promise.resolve(Response.json(raw.evaluationSheets));
    }
    if (url.pathname === '/rest/v1/approval_requests') {
      return Promise.resolve(Response.json(raw.endorsement));
    }
    if (url.pathname === '/rest/v1/app_settings') {
      return Promise.resolve(Response.json({ value: raw.recruitmentSettings }));
    }
    if (url.pathname === '/rest/v1/recruitment_ai_briefs') {
      if (method === 'GET') {
        return Promise.resolve(Response.json(options.cachedBriefRow ?? null));
      }
      if (method === 'POST' || method === 'PATCH') {
        if (options.onBriefUpsert && init?.body) {
          try {
            options.onBriefUpsert(JSON.parse(String(init.body)));
          } catch {
            options.onBriefUpsert(init.body);
          }
        }
        return Promise.resolve(Response.json([], { status: 201 }));
      }
    }
    if (
      isHostnameAllowed(url.hostname, 'googleapis.com') ||
      isHostnameAllowed(url.hostname, 'generativelanguage.googleapis.com')
    ) {
      options.onGeminiCall?.();
      if (options.geminiStatus && options.geminiStatus >= 400) {
        return Promise.resolve(
          new Response(JSON.stringify({ error: { message: 'Upstream AI error' } }), {
            status: options.geminiStatus,
            headers: { 'content-type': 'application/json' },
          }),
        );
      }
      return Promise.resolve(
        Response.json({
          candidates: [
            {
              content: {
                parts: [{ text: options.geminiResponseText ?? defaultGeminiText }],
              },
              finishReason: 'STOP',
            },
          ],
          usageMetadata: {
            promptTokenCount: 100,
            candidatesTokenCount: 120,
            totalTokenCount: 220,
          },
        }),
      );
    }

    return Promise.resolve(new Response('Not Found', { status: 404 }));
  };

  try {
    const { handleGenerateRecruitmentBrief } = await import('../handler.ts');
    await run(handleGenerateRecruitmentBrief);
  } finally {
    globalThis.fetch = originalFetch;
    for (const [name, value] of previous) {
      if (value === undefined) Deno.env.delete(name);
      else Deno.env.set(name, value);
    }
  }
}

function makeRequest(body: unknown, authenticated = true): Request {
  const headers = new Headers({ origin: ORIGIN, 'content-type': 'application/json' });
  if (authenticated) headers.set('authorization', 'Bearer test-token');
  return new Request('https://example.functions/generate-recruitment-brief', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
}

// 1. Schema validation tests
Deno.test(
  'generateRecruitmentBriefPayloadSchema validates valid payloads and rejects invalid ones',
  () => {
    const valid = generateRecruitmentBriefPayloadSchema.safeParse({
      applicationId: SAMPLE_APP_ID,
      mode: 'interview_prep',
    });
    assertEquals(valid.success, true);

    const invalidUuid = generateRecruitmentBriefPayloadSchema.safeParse({
      applicationId: 'not-a-uuid',
      mode: 'interview_prep',
    });
    assertEquals(invalidUuid.success, false);

    const invalidMode = generateRecruitmentBriefPayloadSchema.safeParse({
      applicationId: SAMPLE_APP_ID,
      mode: 'unknown_mode',
    });
    assertEquals(invalidMode.success, false);
  },
);

// 2. PII stripping tests
Deno.test('scrubPiiText redacts emails, phone numbers, and blocked name tokens', () => {
  const result = scrubPiiText(
    'Reach Maria Santos at maria.santos@example.com or +63 917 555 1234.',
    ['Maria', 'Santos', 'Maria Santos'],
  );
  assertEquals(result.includes('maria.santos@example.com'), false);
  assertEquals(result.includes('917'), false);
  assertEquals(result.includes('Maria'), false);
  assertEquals(result.includes('Santos'), false);
  assertStringIncludes(result, '[REDACTED]');
});

Deno.test('sanitizeRecruitmentContext strips all PII from context and user prompt', () => {
  const raw = makeRawRecruitmentData();
  const sanitized = sanitizeRecruitmentContext(raw);
  const serialized = JSON.stringify(sanitized);
  const userPrompt = getUserPrompt('interview_prep', sanitized);

  for (const sensitiveValue of [
    'Maria Clara Santos',
    'Maria',
    'Santos',
    'Ria',
    'maria.santos@example.com',
    '+63 917 555 1234',
    '09175551234',
    '1995-05-14',
    'Jose Santos',
    '123 Katipunan Ave',
    'Pastor Juan Dela Cruz',
    'juan.delacruz@example.com',
    '09181234567',
    'leader@example.com',
  ]) {
    assertEquals(
      serialized.includes(sensitiveValue),
      false,
      `Sanitized context leaked PII: ${sensitiveValue}`,
    );
    assertEquals(
      userPrompt.includes(sensitiveValue),
      false,
      `User prompt leaked PII: ${sensitiveValue}`,
    );
  }

  // Verify non-PII domain signals are preserved
  assertEquals(sanitized.desiredRole, 'Prayer Coach');
  assertEquals(sanitized.survey.score, 1);
  assertEquals(sanitized.survey.total, 2);
  assertEquals(sanitized.survey.missedItems.length, 1);
  assertEquals(sanitized.survey.missedItems[0]?.questionRef, 'Q1 (q_salvation)');
  assertEquals(sanitized.dgroupSummary.isMember, true);
  assertEquals(sanitized.endorsement?.status, 'approved');
});

// 3. Prompt construction per mode
Deno.test('getSystemPrompt and getUserPrompt tailor instructions for all 3 modes', () => {
  const sanitized = sanitizeRecruitmentContext(makeRawRecruitmentData());

  const interviewSys = getSystemPrompt('interview_prep');
  assertMatch(interviewSys, /INTERVIEW PREPARATION BRIEF/);
  assertMatch(interviewSys, /surveyGapsToClarify/);
  assertMatch(interviewSys, /the applicant/);
  assertMatch(getUserPrompt('interview_prep', sanitized), /Interview Prep Brief/);

  const evalSys = getSystemPrompt('evaluation_prep');
  assertMatch(evalSys, /EVALUATION PREPARATION BRIEF/);
  assertMatch(evalSys, /readinessSignal/);
  assertMatch(getUserPrompt('evaluation_prep', sanitized), /Evaluation Prep Brief/);

  const handoffSys = getSystemPrompt('deployment_handoff');
  assertMatch(handoffSys, /DEPLOYMENT HANDOFF BRIEF/);
  assertMatch(handoffSys, /onboardingHighlights/);
  assertMatch(getUserPrompt('deployment_handoff', sanitized), /Deployment Handoff Brief/);
});

// 4. parseBriefResponse tests (valid, fenced, malformed)
Deno.test('parseBriefResponse parses valid JSON and markdown-fenced JSON across all modes', () => {
  const fixedTime = '2026-12-30T06:00:00.000Z';

  const interviewRaw =
    '```json\n' +
    JSON.stringify({
      mode: 'interview_prep',
      summary: 'Ready for interview with one survey item to clarify.',
      highlights: ['Consistent DGroup'],
      surveyGapsToClarify: [
        { topic: 'Grace', questionRef: 'Q1', guidance: 'Discuss Ephesians 2:8-9.' },
      ],
      suggestedQuestions: ['Share your testimony.'],
      watchouts: ['Verify Sunday schedule.'],
    }) +
    '\n```';

  const interviewParsed = parseBriefResponse('interview_prep', interviewRaw, fixedTime);
  assertEquals(interviewParsed.mode, 'interview_prep');
  if (interviewParsed.mode === 'interview_prep') {
    assertEquals(interviewParsed.summary, 'Ready for interview with one survey item to clarify.');
    assertEquals(interviewParsed.surveyGapsToClarify.length, 1);
    assertEquals(interviewParsed.generatedAt, fixedTime);
  }

  const evalRaw =
    '```\n' +
    JSON.stringify({
      mode: 'evaluation_prep',
      summary: 'Strong interview performance.',
      strengths: ['Empathetic listener'],
      areasToObserve: ['Time management'],
      suggestedFocusPoints: ['Role-play prayer session'],
      readinessSignal: 'strong',
    }) +
    '\n```';

  const evalParsed = parseBriefResponse('evaluation_prep', evalRaw, fixedTime);
  assertEquals(evalParsed.mode, 'evaluation_prep');
  if (evalParsed.mode === 'evaluation_prep') {
    assertEquals(evalParsed.readinessSignal, 'strong');
    assertEquals(evalParsed.strengths, ['Empathetic listener']);
  }

  const handoffRaw = JSON.stringify({
    mode: 'deployment_handoff',
    summary: 'Ready for Sunday deployment.',
    roleFitNotes: ['Strong fit for Prayer Coach'],
    onboardingHighlights: ['Passed evaluation'],
    followUpItems: ['Check in after first Sunday'],
  });

  const handoffParsed = parseBriefResponse('deployment_handoff', handoffRaw, fixedTime);
  assertEquals(handoffParsed.mode, 'deployment_handoff');
  if (handoffParsed.mode === 'deployment_handoff') {
    assertEquals(handoffParsed.roleFitNotes, ['Strong fit for Prayer Coach']);
    assertEquals(handoffParsed.followUpItems, ['Check in after first Sunday']);
  }
});

Deno.test('parseBriefResponse returns resilient fallback brief on malformed JSON', () => {
  const fixedTime = '2026-12-30T06:00:00.000Z';

  const interviewFallback = parseBriefResponse('interview_prep', 'not valid json {{{', fixedTime);
  assertEquals(interviewFallback.mode, 'interview_prep');
  assertMatch(interviewFallback.summary, /Unable to synthesize/);
  assertEquals(interviewFallback.generatedAt, fixedTime);

  const evalFallback = parseBriefResponse('evaluation_prep', '{}', fixedTime);
  assertEquals(evalFallback.mode, 'evaluation_prep');
  if (evalFallback.mode === 'evaluation_prep') {
    assertEquals(evalFallback.readinessSignal, 'moderate');
  }

  const handoffFallback = parseBriefResponse('deployment_handoff', 'oops', fixedTime);
  assertEquals(handoffFallback.mode, 'deployment_handoff');
  if (handoffFallback.mode === 'deployment_handoff') {
    assertEquals(handoffFallback.followUpItems.length > 0, true);
  }
});

// 5. Handler auth, RBAC, assigned reviewer, error & rate-limit tests
Deno.test('generate-recruitment-brief handles OPTIONS preflight', async () => {
  await withEnv({}, async (handle) => {
    const preflight = new Request('https://example.functions/generate-recruitment-brief', {
      method: 'OPTIONS',
      headers: new Headers({ origin: ORIGIN }),
    });
    const res = await handle(preflight);
    assertEquals(res.status, 200);
    assertEquals(res.headers.get('access-control-allow-origin'), ORIGIN);
  });
});

Deno.test('generate-recruitment-brief rejects unauthenticated and invalid payloads', async () => {
  await withEnv({ apiKey: 'fake-key' }, async (handle) => {
    const badRes = await handle(makeRequest({ applicationId: 'bad', mode: 'interview_prep' }));
    assertEquals(badRes.status, 400);

    const unauthRes = await handle(
      makeRequest({ applicationId: SAMPLE_APP_ID, mode: 'interview_prep' }, false),
    );
    assertEquals(unauthRes.status, 401);
  });
});

Deno.test(
  'generate-recruitment-brief rejects unauthorized non-admin who is not assigned reviewer',
  async () => {
    await withEnv(
      {
        apiKey: 'fake-key',
        adminRole: null,
        assignedReviewerId: '99999999-9999-4999-8999-999999999999',
      },
      async (handle) => {
        const res = await handle(
          makeRequest({ applicationId: SAMPLE_APP_ID, mode: 'interview_prep' }),
        );
        assertEquals(res.status, 403);
      },
    );
  },
);

Deno.test(
  'generate-recruitment-brief allows assigned reviewer on active/scheduled transaction',
  async () => {
    const reviewerAuthId = crypto.randomUUID();
    const reviewerMemberId = crypto.randomUUID();
    await withEnv(
      {
        apiKey: 'fake-key',
        userId: reviewerAuthId,
        adminRole: null,
        memberRowId: reviewerMemberId,
        assignedReviewerId: reviewerMemberId,
        assignedTxStatus: 'scheduled',
      },
      async (handle) => {
        const res = await handle(
          makeRequest({ applicationId: SAMPLE_APP_ID, mode: 'interview_prep' }),
        );
        assertEquals(res.status, 200);
        const body = await res.json();
        assertEquals(body.success, true);
        assertEquals(body.brief.mode, 'interview_prep');
      },
    );
  },
);

Deno.test(
  'generate-recruitment-brief allows callers with canDeployRecruitment or canManageRecruitment',
  async () => {
    await withEnv(
      {
        apiKey: 'fake-key',
        adminRole: 'slod',
        permissions: ['canDeployRecruitment'],
        geminiResponseText: JSON.stringify({
          mode: 'deployment_handoff',
          summary: 'Ready for onboarding.',
          roleFitNotes: ['Confirmed Prayer Coach'],
          onboardingHighlights: ['Completed all steps'],
          followUpItems: ['Assign Sunday mentor'],
        }),
      },
      async (handle) => {
        const res = await handle(
          makeRequest({ applicationId: SAMPLE_APP_ID, mode: 'deployment_handoff' }),
        );
        assertEquals(res.status, 200);
        const body = await res.json();
        assertEquals(body.success, true);
        assertEquals(body.brief.mode, 'deployment_handoff');
      },
    );
  },
);

Deno.test('generate-recruitment-brief returns 404 when application does not exist', async () => {
  await withEnv({ apiKey: 'fake-key', applicationExists: false }, async (handle) => {
    const res = await handle(makeRequest({ applicationId: SAMPLE_APP_ID, mode: 'interview_prep' }));
    assertEquals(res.status, 404);
  });
});

Deno.test('generate-recruitment-brief returns 500 when GOOGLE_API_KEY is missing', async () => {
  await withEnv({ apiKey: undefined }, async (handle) => {
    const res = await handle(makeRequest({ applicationId: SAMPLE_APP_ID, mode: 'interview_prep' }));
    assertEquals(res.status, 500);
    const body = await res.json();
    assertEquals(body.error, 'AI brief service is not configured');
  });
});

Deno.test('generate-recruitment-brief handles upstream Gemini error gracefully', async () => {
  await withEnv({ apiKey: 'fake-key', geminiStatus: 400 }, async (handle) => {
    const res = await handle(makeRequest({ applicationId: SAMPLE_APP_ID, mode: 'interview_prep' }));
    assertEquals(res.status, 500);
    const body = await res.json();
    assertMatch(body.error, /Failed to generate recruitment brief/);
  });
});

Deno.test('generate-recruitment-brief enforces 20/min per-user rate limit', async () => {
  const rateLimitedUserId = crypto.randomUUID();
  await withEnv({ apiKey: 'fake-key', userId: rateLimitedUserId }, async (handle) => {
    for (let i = 0; i < 20; i++) {
      const res = await handle(
        makeRequest({ applicationId: SAMPLE_APP_ID, mode: 'interview_prep' }),
      );
      assertEquals(res.status, 200);
    }

    const limitedRes = await handle(
      makeRequest({ applicationId: SAMPLE_APP_ID, mode: 'interview_prep' }),
    );
    assertEquals(limitedRes.status, 429);
    const body = await limitedRes.json();
    assertEquals(body.error_code, 'RATE_LIMITED');
  });
});

// 6. Caching, staleness detection, forceRefresh, and readOnly tests
Deno.test('computeSourceHash is deterministic and detects context changes', async () => {
  const rawA = makeRawRecruitmentData();
  const rawB = makeRawRecruitmentData();
  // Reorder keys in service_commitments
  rawB.application.service_commitments = {
    second_sunday: '9:00 AM',
    emergency_contact_name: 'Jose Santos',
    first_sunday: '9:00 AM',
  };

  const hashA = await computeSourceHash(sanitizeRecruitmentContext(rawA));
  const hashB = await computeSourceHash(sanitizeRecruitmentContext(rawB));
  assertEquals(hashA, hashB);
  assertEquals(hashA.length, 64);

  const rawChanged = makeRawRecruitmentData();
  rawChanged.application.survey_score = 2;
  const hashChanged = await computeSourceHash(sanitizeRecruitmentContext(rawChanged));
  assertEquals(hashChanged !== hashA, true);
});

Deno.test(
  'generate-recruitment-brief returns cached brief without calling Gemini when hash matches',
  async () => {
    const raw = makeRawRecruitmentData();
    const expectedContext = sanitizeRecruitmentContext({
      ...raw,
      transactions: [
        {
          step_number: 2,
          step_key: 'interview',
          attempt_number: 1,
          status: 'scheduled',
          notes: 'Scheduled for Sunday',
        },
      ],
    });
    const currentHash = await computeSourceHash(expectedContext);

    const cachedBrief: RecruitmentBrief = {
      mode: 'interview_prep',
      summary: 'Cached interview summary.',
      highlights: ['Cached highlight'],
      surveyGapsToClarify: [],
      suggestedQuestions: ['Cached question?'],
      watchouts: [],
      generatedAt: '2026-12-30T05:00:00.000Z',
    };

    let geminiCalls = 0;

    await withEnv(
      {
        apiKey: undefined, // Cache hit should succeed even without API key
        cachedBriefRow: {
          brief_data: cachedBrief,
          source_hash: currentHash,
          generated_at: cachedBrief.generatedAt,
        },
        onGeminiCall: () => {
          geminiCalls += 1;
        },
      },
      async (handle) => {
        const res = await handle(
          makeRequest({ applicationId: SAMPLE_APP_ID, mode: 'interview_prep' }),
        );
        assertEquals(res.status, 200);
        const body = await res.json();
        assertEquals(body.success, true);
        assertEquals(body.cached, true);
        assertEquals(body.isStale, false);
        assertEquals(body.brief.summary, 'Cached interview summary.');
        assertEquals(geminiCalls, 0);
      },
    );
  },
);

Deno.test(
  'generate-recruitment-brief marks cached brief as stale when source hash differs without calling Gemini',
  async () => {
    const cachedBrief: RecruitmentBrief = {
      mode: 'interview_prep',
      summary: 'Older cached interview summary.',
      highlights: ['Old highlight'],
      surveyGapsToClarify: [],
      suggestedQuestions: [],
      watchouts: [],
      generatedAt: '2026-12-29T05:00:00.000Z',
    };

    let geminiCalls = 0;

    await withEnv(
      {
        apiKey: 'fake-key',
        cachedBriefRow: {
          brief_data: cachedBrief,
          source_hash: 'outdated-source-hash',
          generated_at: cachedBrief.generatedAt,
        },
        onGeminiCall: () => {
          geminiCalls += 1;
        },
      },
      async (handle) => {
        const res = await handle(
          makeRequest({ applicationId: SAMPLE_APP_ID, mode: 'interview_prep' }),
        );
        assertEquals(res.status, 200);
        const body = await res.json();
        assertEquals(body.success, true);
        assertEquals(body.cached, true);
        assertEquals(body.isStale, true);
        assertEquals(body.brief.summary, 'Older cached interview summary.');
        assertEquals(geminiCalls, 0);
      },
    );
  },
);

Deno.test(
  'generate-recruitment-brief bypasses cache and upserts when forceRefresh is true',
  async () => {
    const cachedBrief: RecruitmentBrief = {
      mode: 'interview_prep',
      summary: 'Old cached brief.',
      highlights: [],
      surveyGapsToClarify: [],
      suggestedQuestions: [],
      watchouts: [],
      generatedAt: '2026-12-29T05:00:00.000Z',
    };

    let geminiCalls = 0;
    const upsertedPayloads: unknown[] = [];

    await withEnv(
      {
        apiKey: 'fake-key',
        cachedBriefRow: {
          brief_data: cachedBrief,
          source_hash: 'any-hash',
          generated_at: cachedBrief.generatedAt,
        },
        onGeminiCall: () => {
          geminiCalls += 1;
        },
        onBriefUpsert: (body) => {
          upsertedPayloads.push(body);
        },
      },
      async (handle) => {
        const res = await handle(
          makeRequest({
            applicationId: SAMPLE_APP_ID,
            mode: 'interview_prep',
            forceRefresh: true,
          }),
        );
        assertEquals(res.status, 200);
        const body = await res.json();
        assertEquals(body.success, true);
        assertEquals(body.cached, false);
        assertEquals(body.isStale, false);
        assertEquals(geminiCalls, 1);
        assertEquals(upsertedPayloads.length, 1);
      },
    );
  },
);

Deno.test(
  'generate-recruitment-brief returns brief: null without calling Gemini when readOnly is true and no cache exists',
  async () => {
    let geminiCalls = 0;

    await withEnv(
      {
        apiKey: undefined,
        cachedBriefRow: null,
        onGeminiCall: () => {
          geminiCalls += 1;
        },
      },
      async (handle) => {
        const res = await handle(
          makeRequest({
            applicationId: SAMPLE_APP_ID,
            mode: 'interview_prep',
            readOnly: true,
          }),
        );
        assertEquals(res.status, 200);
        const body = await res.json();
        assertEquals(body.success, true);
        assertEquals(body.brief, null);
        assertEquals(body.cached, false);
        assertEquals(body.isStale, false);
        assertEquals(geminiCalls, 0);
      },
    );
  },
);
