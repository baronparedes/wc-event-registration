import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  extractReviewerGender,
  fetchAgentReviewers,
  fetchRecruitmentAgentQueue,
  resolveRecruitmentAgentProposals,
  runRecruitmentAgentScan,
} from '../agentApi';

const { mockCallRun, mockCallResolve, mockFrom } = vi.hoisted(() => ({
  mockCallRun: vi.fn(),
  mockCallResolve: vi.fn(),
  mockFrom: vi.fn(),
}));

vi.mock('@/lib/infrastructure', () => ({
  createEdgeFunctionCaller: (fnName: string) => {
    if (fnName === 'run-recruitment-agent') return mockCallRun;
    if (fnName === 'resolve-recruitment-agent-proposal') return mockCallResolve;
    return vi.fn();
  },
  supabase: {
    from: (...args: unknown[]) => mockFrom(...args),
  },
}));

describe('recruitment agentApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('fetchRecruitmentAgentQueue loads latest run, pending count, and normalized proposals sorted by priority', async () => {
    const proposalsData = [
      {
        id: 'p-low',
        run_id: 'r-1',
        application_id: null,
        category: 'scheduling',
        action_type: 'batch_schedule_orientation',
        priority: 'low',
        status: 'pending',
        title: 'Batch Orientation',
        rationale: 'Ready cohort',
        proposed_payload: {
          applicant_names: ['TEST ALPHA', 'TEST BETA'],
          assigned_reviewer_name: 'TEST COACH',
        },
        edited_payload: null,
        dedupe_key: 'batch:1',
        required_permission: 'canManageRecruitment',
        reviewed_by: null,
        reviewed_at: null,
        execution_result: null,
        execution_error: null,
        created_at: '2026-12-30T09:00:00Z',
        updated_at: '2026-12-30T09:00:00Z',
      },
      {
        id: 'p-high',
        run_id: 'r-1',
        application_id: 'app-1',
        category: 'follow_up',
        action_type: 'send_follow_up_email',
        priority: 'high',
        status: 'pending',
        title: 'Follow up',
        rationale: 'Stalled',
        proposed_payload: null,
        edited_payload: { subject: 'Edited', assigned_reviewer_name: null },
        dedupe_key: 'app-1:follow_up:2',
        required_permission: 'canReviewRecruitment',
        reviewed_by: null,
        reviewed_at: null,
        execution_result: null,
        execution_error: null,
        created_at: '2026-12-30T08:00:00Z',
        updated_at: '2026-12-30T08:00:00Z',
      },
    ];

    let proposalCallCount = 0;
    mockFrom.mockImplementation((table: string) => {
      if (table === 'recruitment_agent_runs') {
        return {
          select: () => ({
            order: () => ({
              limit: () => ({
                maybeSingle: () =>
                  Promise.resolve({
                    data: {
                      id: 'r-1',
                      status: 'completed',
                      executive_summary: 'Summary',
                      applicants_scanned: 5,
                      proposals_created: 2,
                    },
                    error: null,
                  }),
              }),
            }),
          }),
        };
      }
      if (table === 'recruitment_agent_proposals') {
        proposalCallCount += 1;
        if (proposalCallCount === 1) {
          return {
            select: () => ({
              eq: () => Promise.resolve({ count: 2, error: null }),
            }),
          };
        }
        return {
          select: () => ({
            eq: () => ({
              order: () => ({
                limit: () => ({
                  eq: () => Promise.resolve({ data: proposalsData, error: null }),
                  then: (resolve: (val: unknown) => void) =>
                    resolve({ data: proposalsData, error: null }),
                }),
              }),
            }),
          }),
        };
      }
      if (table === 'recruitment_applications') {
        return {
          select: () => ({
            in: () =>
              Promise.resolve({
                data: [
                  {
                    id: 'app-1',
                    full_name: 'Test JUAN DELA CRUZ',
                    nickname: 'Test JUAN',
                    email: 'test@example.com',
                    phone: '09171234567',
                    desired_role: 'Usher',
                    confirmed_role: null,
                    current_step: 2,
                    avatar_object_key: null,
                  },
                ],
                error: null,
              }),
          }),
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    });

    const result = await fetchRecruitmentAgentQueue({ status: 'pending', category: 'follow_up' });
    expect(result.pendingCount).toBe(2);
    expect(result.latestRun?.id).toBe('r-1');
    expect(result.proposals[0].id).toBe('p-high');
    expect(result.proposals[0].applicant?.full_name).toBe('Test Juan Dela Cruz');
    expect(result.proposals[1].proposed_payload.applicant_names).toEqual([
      'Test Alpha',
      'Test Beta',
    ]);
    expect(result.proposals[1].proposed_payload.assigned_reviewer_name).toBe('Test Coach');
  });

  it('fetchRecruitmentAgentQueue throws when proposals query fails', async () => {
    let proposalCallCount = 0;
    mockFrom.mockImplementation((table: string) => {
      if (table === 'recruitment_agent_runs') {
        return {
          select: () => ({
            order: () => ({
              limit: () => ({
                maybeSingle: () => Promise.resolve({ data: null, error: null }),
              }),
            }),
          }),
        };
      }
      if (table === 'recruitment_agent_proposals') {
        proposalCallCount += 1;
        if (proposalCallCount === 1) {
          return {
            select: () => ({
              eq: () => Promise.resolve({ count: 0, error: null }),
            }),
          };
        }
        return {
          select: () => ({
            eq: () => ({
              order: () => ({
                limit: () => Promise.resolve({ data: null, error: { message: 'DB error' } }),
              }),
            }),
          }),
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    });

    await expect(fetchRecruitmentAgentQueue()).rejects.toThrow(
      'Failed to load recruitment agent queue: DB error',
    );
  });

  it('runRecruitmentAgentScan returns response on success and throws on error', async () => {
    mockCallRun.mockResolvedValueOnce({ success: true, run: { id: 'r-1' }, proposals: [] });
    const res = await runRecruitmentAgentScan({ category: 'scheduling' });
    expect(res.success).toBe(true);
    expect(mockCallRun).toHaveBeenCalledWith({ triggerSource: 'ui_scan', category: 'scheduling' });

    mockCallRun.mockResolvedValueOnce({ success: false, error: 'Rate limited' });
    await expect(runRecruitmentAgentScan()).rejects.toThrow('Rate limited');

    mockCallRun.mockResolvedValueOnce({ success: false });
    await expect(runRecruitmentAgentScan()).rejects.toThrow(
      'Failed to run Hub AI Recruitment Agent scan',
    );
  });

  it('resolveRecruitmentAgentProposals returns response and throws when empty', async () => {
    mockCallResolve.mockResolvedValueOnce({
      success: true,
      succeededCount: 1,
      failedCount: 0,
      outcomes: [{ proposalId: 'p-1', status: 'executed', message: 'Done' }],
    });
    const res = await resolveRecruitmentAgentProposals({
      decision: 'approve',
      proposalIds: ['p-1'],
    });
    expect(res.succeededCount).toBe(1);

    mockCallResolve.mockResolvedValueOnce(null);
    await expect(
      resolveRecruitmentAgentProposals({ decision: 'dismiss', proposalIds: ['p-1'] }),
    ).rejects.toThrow('Failed to resolve recruitment agent proposal(s)');
  });

  it('extractReviewerGender and fetchAgentReviewers normalize gender and names', async () => {
    expect(extractReviewerGender({ gender: 'Male' })).toBe('Male');
    expect(extractReviewerGender({ sex: 'female' })).toBe('Female');
    expect(extractReviewerGender(null, 'Men')).toBe('Male');
    expect(extractReviewerGender(null, 'Ladies')).toBe('Female');
    expect(extractReviewerGender({}, null)).toBeNull();

    mockFrom.mockImplementationOnce(() => ({
      select: () => ({
        eq: () => ({
          order: () => ({
            limit: () =>
              Promise.resolve({
                data: [
                  {
                    id: 'u-1',
                    full_name: 'Test OIC ONE',
                    nickname: 'Test Nick',
                    email: 'oic@example.com',
                    role: 'OIC',
                    category: 'Men',
                    metadata: { gender: 'Male' },
                    avatar_object_key: null,
                  },
                  {
                    id: 'u-2',
                    full_name: 'Test OIC TWO',
                    nickname: null,
                    email: 'oic2@example.com',
                    role: 'OIC',
                    category: 'Ladies',
                    metadata: null,
                    avatar_object_key: null,
                  },
                ],
                error: null,
              }),
          }),
        }),
      }),
    }));

    const reviewers = await fetchAgentReviewers();
    expect(reviewers).toHaveLength(2);
    expect(reviewers[0].gender).toBe('Male');
    expect(reviewers[0].name).toBe('Test Oic One (Test Nick)');
    expect(reviewers[1].gender).toBe('Female');
    expect(reviewers[1].name).toBe('Test Oic Two');

    mockFrom.mockImplementationOnce(() => ({
      select: () => ({
        eq: () => ({
          order: () => ({
            limit: () => Promise.resolve({ data: null, error: { message: 'boom' } }),
          }),
        }),
      }),
    }));
    await expect(fetchAgentReviewers()).rejects.toThrow(
      'Failed to fetch recruitment reviewers: boom',
    );
  });
});
