import { assertEquals } from '@std/assert';

import {
  createChatTools,
  createGetRecruitmentApplicantLookupTool,
  createGetRecruitmentPipelineSummaryTool,
  createGetUpcomingRecruitmentSessionsTool,
  resolveToolDomains,
} from '../index.ts';
import { MOCK_TOOL_OPTIONS, createMockClient, jsonResponse, withMockFetch } from './testHelpers.ts';

function assertObjectResult(result: unknown): Record<string, unknown> {
  if (!result || typeof result !== 'object' || Symbol.asyncIterator in result) {
    throw new Error('Expected plain object result');
  }
  return result as Record<string, unknown>;
}

Deno.test(
  'resolveToolDomains detects recruitment keywords and includes recruitment in default fallback',
  () => {
    const recruitmentQueries = [
      'Show me the recruitment pipeline summary',
      'Who has an interview this Sunday?',
      'List stalled applicants waiting on dgroup endorsement',
      'Any orientation or observation sessions unassigned?',
      'Check VMT and RFID onboarding bottleneck',
    ];

    for (const content of recruitmentQueries) {
      const domains = resolveToolDomains([{ role: 'user', content }]);
      assertEquals(
        domains.has('recruitment'),
        true,
        `Expected recruitment domain for: "${content}"`,
      );
    }

    const fallbackDomains = resolveToolDomains([{ role: 'user', content: 'Hello, help me out' }]);
    assertEquals(fallbackDomains.has('recruitment'), true);
    assertEquals(fallbackDomains.has('attendance'), true);
    assertEquals(fallbackDomains.has('events'), true);
    assertEquals(fallbackDomains.has('demographics'), true);

    const emptyDomains = resolveToolDomains([]);
    assertEquals(emptyDomains.has('recruitment'), true);
  },
);

Deno.test(
  'createChatTools registers recruitment tools only when recruitment domain is active',
  () => {
    const client = createMockClient();

    const defaultTools = createChatTools({ client, requestId: 'req-tools-1' });
    assertEquals('getRecruitmentPipelineSummary' in defaultTools, true);
    assertEquals('getUpcomingRecruitmentSessions' in defaultTools, true);
    assertEquals('getRecruitmentApplicantLookup' in defaultTools, true);
    assertEquals('getRecruitmentAgentQueue' in defaultTools, true);
    assertEquals('runRecruitmentAgentScan' in defaultTools, true);

    const recruitmentOnlyTools = createChatTools(
      { client, requestId: 'req-tools-2' },
      { domains: new Set(['recruitment']), includeCreationTools: false },
    );
    assertEquals(Object.keys(recruitmentOnlyTools).sort(), [
      'getRecruitmentAgentQueue',
      'getRecruitmentApplicantLookup',
      'getRecruitmentPipelineSummary',
      'getUpcomingRecruitmentSessions',
      'runRecruitmentAgentScan',
    ]);

    const eventsOnlyTools = createChatTools(
      { client, requestId: 'req-tools-3' },
      { domains: new Set(['events']), includeCreationTools: false },
    );
    assertEquals('getRecruitmentPipelineSummary' in eventsOnlyTools, false);
    assertEquals('getUpcomingRecruitmentSessions' in eventsOnlyTools, false);
    assertEquals('getRecruitmentApplicantLookup' in eventsOnlyTools, false);
    assertEquals('getRecruitmentAgentQueue' in eventsOnlyTools, false);
    assertEquals('runRecruitmentAgentScan' in eventsOnlyTools, false);
  },
);

Deno.test(
  'getRecruitmentPipelineSummary computes funnel metrics, stalled applicants, and excludes PII',
  async () => {
    const client = createMockClient();
    const tool = createGetRecruitmentPipelineSummaryTool({ client, requestId: 'req-summary-1' });

    const nowMs = Date.now();
    const twentyDaysAgo = new Date(nowMs - 20 * 86_400_000).toISOString();
    const sixteenDaysAgo = new Date(nowMs - 16 * 86_400_000).toISOString();
    const twoDaysAgo = new Date(nowMs - 2 * 86_400_000).toISOString();

    const mockApps = [
      {
        id: 'app-1',
        first_name: 'Maria',
        nickname: 'Ria',
        last_name: 'Santos',
        email: 'maria@example.com',
        phone: '09171234567',
        status: 'active',
        application_type: 'new',
        current_step: 2,
        desired_role: 'Usher',
        confirmed_role: null,
        dgroup_approval_id: 'apr-1',
        created_at: twentyDaysAgo,
        updated_at: twoDaysAgo,
        deployed_at: null,
      },
      {
        id: 'app-2',
        first_name: 'Juan',
        nickname: 'Juan',
        last_name: 'Dela Cruz',
        email: 'juan@example.com',
        phone: '09179998888',
        status: 'active',
        application_type: 'new',
        current_step: 4,
        desired_role: 'Prayer Coach',
        confirmed_role: 'Prayer Coach',
        dgroup_approval_id: null,
        created_at: twentyDaysAgo,
        updated_at: sixteenDaysAgo,
        deployed_at: null,
      },
      {
        id: 'app-3',
        first_name: 'Grace',
        nickname: '',
        status: 'deployed',
        application_type: 'new',
        current_step: 9,
        desired_role: 'Usher',
        confirmed_role: 'Usher',
        dgroup_approval_id: null,
        created_at: twentyDaysAgo,
        updated_at: twoDaysAgo,
        deployed_at: twoDaysAgo,
      },
      {
        id: 'app-4',
        first_name: 'Luke',
        nickname: 'Lukey',
        status: 'declined',
        application_type: 'new',
        current_step: 2,
        desired_role: 'IMT Support',
        confirmed_role: null,
        dgroup_approval_id: null,
        created_at: twentyDaysAgo,
        updated_at: twentyDaysAgo,
        deployed_at: null,
      },
    ];

    const mockApprovals = [
      {
        id: 'apr-1',
        entity_id: 'app-1',
        status: 'pending',
        created_at: twentyDaysAgo,
        updated_at: twentyDaysAgo,
      },
    ];

    await withMockFetch(
      (input) => {
        const url = new URL(input instanceof Request ? input.url : input.toString());
        if (url.pathname.includes('/recruitment_applications')) {
          return jsonResponse(mockApps);
        }
        if (url.pathname.includes('/approval_requests')) {
          return jsonResponse(mockApprovals);
        }
        return jsonResponse([], 404);
      },
      async () => {
        const result = assertObjectResult(await tool.execute({ staleDays: 14 }, MOCK_TOOL_OPTIONS));

        assertEquals(result.totalApplications, 4);
        assertEquals(result.deployedCount, 1);
        assertEquals(result.conversionRate, 25);
        assertEquals(result.pendingEndorsementsCount, 1);
        assertEquals(result.stalledCount, 2);

        const countsByStatus = result.countsByStatus as Record<string, number>;
        assertEquals(countsByStatus.active, 2);
        assertEquals(countsByStatus.deployed, 1);
        assertEquals(countsByStatus.declined, 1);

        const countsByStep = result.countsByStep as Array<{
          stepNumber: number;
          stepLabel: string;
          count: number;
        }>;
        assertEquals(countsByStep.length, 9);
        assertEquals(countsByStep[1], { stepNumber: 2, stepLabel: 'Interview', count: 2 });
        assertEquals(countsByStep[8], { stepNumber: 9, stepLabel: 'Deployment', count: 1 });

        const stalled = result.stalledApplicants as Array<Record<string, unknown>>;
        assertEquals(stalled[0]?.applicationId, 'app-1');
        assertEquals(stalled[0]?.displayLabel, 'Maria (Ria)');
        assertEquals(stalled[0]?.bottleneckReason, 'Pending DGroup Leader endorsement');
        assertEquals(stalled[0]?.link, '/admin/recruitment?applicationId=app-1');

        assertEquals(stalled[1]?.applicationId, 'app-2');
        assertEquals(stalled[1]?.displayLabel, 'Juan');
        assertEquals(stalled[1]?.bottleneckReason, 'No pipeline activity on Step 4 (Observation)');

        // Verify zero PII in serialized output
        const serialized = JSON.stringify(result);
        assertEquals(serialized.includes('maria@example.com'), false);
        assertEquals(serialized.includes('09171234567'), false);
        assertEquals(serialized.includes('Santos'), false);
        assertEquals(serialized.includes('Dela Cruz'), false);
      },
    );
  },
);

Deno.test('getRecruitmentPipelineSummary supports role filter and handles DB errors', async () => {
  const client = createMockClient();
  const tool = createGetRecruitmentPipelineSummaryTool({ client, requestId: 'req-summary-2' });

  await withMockFetch(
    () => jsonResponse({ message: 'Summary DB failure' }, 500),
    async () => {
      const result = await tool.execute({ staleDays: 14 }, MOCK_TOOL_OPTIONS);
      assertEquals(result, { error: 'Summary DB failure' });
    },
  );

  await withMockFetch(
    (input) => {
      const url = new URL(input instanceof Request ? input.url : input.toString());
      if (url.pathname.includes('/recruitment_applications')) {
        return jsonResponse([
          {
            id: 'app-usher',
            first_name: 'Ana',
            nickname: 'Annie',
            status: 'deployed',
            application_type: 'new',
            current_step: 9,
            desired_role: 'Usher',
            confirmed_role: 'Usher',
            dgroup_approval_id: null,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            deployed_at: new Date().toISOString(),
          },
          {
            id: 'app-pc',
            first_name: 'Mark',
            nickname: 'Marky',
            status: 'active',
            application_type: 'new',
            current_step: 3,
            desired_role: 'Prayer Coach',
            confirmed_role: null,
            dgroup_approval_id: null,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            deployed_at: null,
          },
        ]);
      }
      if (url.pathname.includes('/approval_requests')) {
        return jsonResponse([]);
      }
      return jsonResponse([], 404);
    },
    async () => {
      const result = assertObjectResult(
        await tool.execute({ role: 'usher', staleDays: 14 }, MOCK_TOOL_OPTIONS),
      );
      assertEquals(result.totalApplications, 1);
      assertEquals(result.deployedCount, 1);
      assertEquals(result.conversionRate, 100);
    },
  );
});

Deno.test(
  'getUpcomingRecruitmentSessions resolves coach tokens, flags unassigned, filters archived apps, and excludes PII',
  async () => {
    const client = createMockClient();
    const tool = createGetUpcomingRecruitmentSessionsTool({ client, requestId: 'req-sessions-1' });

    const mockTransactions = [
      {
        id: 'tx-1',
        application_id: 'app-1',
        step_number: 2,
        step_key: 'interview',
        status: 'scheduled',
        scheduled_at: '2026-10-18T09:00:00+08:00',
        assigned_reviewer_id: 'coach-user-1',
        attempt_number: 1,
        recruitment_applications: {
          id: 'app-1',
          first_name: 'Hannah',
          nickname: 'Han',
          desired_role: 'Usher',
          confirmed_role: null,
          status: 'active',
          application_type: 'new',
        },
      },
      {
        id: 'tx-2',
        application_id: 'app-2',
        step_number: 4,
        step_key: 'observation',
        status: 'scheduled',
        scheduled_at: '2026-10-18T12:00:00+08:00',
        assigned_reviewer_id: null,
        attempt_number: 1,
        recruitment_applications: {
          id: 'app-2',
          first_name: 'David',
          nickname: 'Dave',
          desired_role: 'Prayer Coach',
          confirmed_role: 'Prayer Coach',
          status: 'active',
          application_type: 'role_upgrade',
        },
      },
      {
        id: 'tx-3',
        application_id: 'app-archived',
        step_number: 2,
        step_key: 'interview',
        status: 'scheduled',
        scheduled_at: '2026-10-18T15:00:00+08:00',
        assigned_reviewer_id: null,
        attempt_number: 1,
        recruitment_applications: {
          id: 'app-archived',
          first_name: 'Archived',
          nickname: 'Arch',
          desired_role: 'Usher',
          confirmed_role: null,
          status: 'archived',
          application_type: 'new',
        },
      },
    ];

    await withMockFetch(
      (input) => {
        const url = new URL(input instanceof Request ? input.url : input.toString());
        if (url.pathname.includes('/recruitment_pipeline_transactions')) {
          return jsonResponse(mockTransactions);
        }
        if (url.pathname.includes('/user_tokens')) {
          return jsonResponse([{ user_id: 'coach-user-1', token: 'USR_000042' }]);
        }
        return jsonResponse([], 404);
      },
      async () => {
        const allResult = assertObjectResult(
          await tool.execute(
            {
              targetStartDate: '2026-10-18',
              targetEndDate: '2026-10-18',
            },
            MOCK_TOOL_OPTIONS,
          ),
        );

        assertEquals(allResult.totalSessions, 2);
        assertEquals(allResult.unassignedCount, 1);

        const sessions = allResult.sessions as Array<Record<string, unknown>>;
        assertEquals(sessions[0]?.displayLabel, 'Hannah (Han)');
        assertEquals(sessions[0]?.coach, 'USR_000042');
        assertEquals(sessions[0]?.isUnassigned, false);
        assertEquals(sessions[0]?.link, '/admin/recruitment?applicationId=app-1');

        assertEquals(sessions[1]?.displayLabel, 'David (Dave)');
        assertEquals(sessions[1]?.coach, 'Unassigned');
        assertEquals(sessions[1]?.isUnassigned, true);

        const unassignedOnlyResult = assertObjectResult(
          await tool.execute(
            {
              targetStartDate: '2026-10-18',
              targetEndDate: '2026-10-18',
              onlyUnassigned: true,
            },
            MOCK_TOOL_OPTIONS,
          ),
        );

        assertEquals(unassignedOnlyResult.totalSessions, 1);
        assertEquals(unassignedOnlyResult.unassignedCount, 1);
      },
    );
  },
);

Deno.test('getUpcomingRecruitmentSessions handles DB errors', async () => {
  const client = createMockClient();
  const tool = createGetUpcomingRecruitmentSessionsTool({ client, requestId: 'req-sessions-2' });

  await withMockFetch(
    () => jsonResponse({ message: 'Sessions query failed' }, 500),
    async () => {
      const result = await tool.execute(
        { targetStartDate: '2026-10-18', targetEndDate: '2026-10-18' },
        MOCK_TOOL_OPTIONS,
      );
      assertEquals(result, { error: 'Sessions query failed' });
    },
  );
});

Deno.test(
  'getRecruitmentApplicantLookup returns non-PII applicant summary with next session and endorsement status',
  async () => {
    const client = createMockClient();
    const tool = createGetRecruitmentApplicantLookupTool({ client, requestId: 'req-lookup-1' });

    const appUuid = '11111111-2222-3333-4444-555555555555';

    await withMockFetch(
      (input) => {
        const url = new URL(input instanceof Request ? input.url : input.toString());
        if (url.pathname.includes('/recruitment_applications')) {
          return jsonResponse([
            {
              id: appUuid,
              first_name: 'Esther',
              nickname: 'Essie',
              last_name: 'Reyes',
              email: 'esther@example.com',
              phone: '09180001111',
              status: 'active',
              application_type: 'new',
              current_step: 4,
              desired_role: 'Prayer Coach',
              confirmed_role: 'Prayer Coach',
              dgroup_approval_id: 'apr-99',
              survey_score: 9,
              survey_total: 10,
              created_at: '2026-10-01T00:00:00Z',
              updated_at: '2026-10-10T00:00:00Z',
              deployed_at: null,
            },
          ]);
        }
        if (url.pathname.includes('/recruitment_pipeline_transactions')) {
          return jsonResponse([
            {
              id: 'tx-obs-1',
              application_id: appUuid,
              step_number: 4,
              step_key: 'observation',
              status: 'completed',
              scheduled_at: '2026-10-11T09:00:00+08:00',
              attempt_number: 1,
            },
            {
              id: 'tx-obs-2',
              application_id: appUuid,
              step_number: 4,
              step_key: 'observation',
              status: 'scheduled',
              scheduled_at: '2026-10-18T12:00:00+08:00',
              attempt_number: 2,
            },
          ]);
        }
        if (url.pathname.includes('/approval_requests')) {
          return jsonResponse([
            {
              id: 'apr-99',
              entity_id: appUuid,
              status: 'approved',
              decided_at: '2026-10-05T00:00:00Z',
              created_at: '2026-10-01T00:00:00Z',
            },
          ]);
        }
        return jsonResponse([], 404);
      },
      async () => {
        const result = assertObjectResult(
          await tool.execute({ query: appUuid }, MOCK_TOOL_OPTIONS),
        );

        assertEquals(result.count, 1);
        const matches = result.matches as Array<Record<string, unknown>>;
        const match = matches[0];

        assertEquals(match?.applicationId, appUuid);
        assertEquals(match?.displayLabel, 'Esther (Essie)');
        assertEquals(match?.status, 'active');
        assertEquals(match?.currentStep, 4);
        assertEquals(match?.currentStepLabel, 'Observation');
        assertEquals(match?.endorsementStatus, 'approved');
        assertEquals(match?.surveyScore, 9);
        assertEquals(match?.surveyTotal, 10);
        assertEquals(match?.attemptCount, 2);
        assertEquals(match?.nextScheduledSession, {
          stepNumber: 4,
          stepLabel: 'Observation',
          scheduledAt: '2026-10-18T12:00:00+08:00',
          attemptNumber: 2,
        });
        assertEquals(match?.link, `/admin/recruitment?applicationId=${appUuid}`);

        const serialized = JSON.stringify(result);
        assertEquals(serialized.includes('esther@example.com'), false);
        assertEquals(serialized.includes('09180001111'), false);
        assertEquals(serialized.includes('Reyes'), false);
      },
    );
  },
);

Deno.test('getRecruitmentApplicantLookup handles empty matches and DB errors', async () => {
  const client = createMockClient();
  const tool = createGetRecruitmentApplicantLookupTool({ client, requestId: 'req-lookup-2' });

  await withMockFetch(
    () => jsonResponse([]),
    async () => {
      const result = assertObjectResult(await tool.execute({ query: 'Nobody' }, MOCK_TOOL_OPTIONS));
      assertEquals(result.count, 0);
      assertEquals(result.matches, []);
    },
  );

  await withMockFetch(
    () => jsonResponse({ message: 'Lookup DB error' }, 500),
    async () => {
      const result = await tool.execute({ query: 'Esther' }, MOCK_TOOL_OPTIONS);
      assertEquals(result, { error: 'Lookup DB error' });
    },
  );
});
