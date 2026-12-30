import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  fetchAdminRecruitmentOverridesPage,
  overrideRecruitmentDetails,
} from '@/lib/domain/recruitment/api';

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  rpc: vi.fn(),
  edge: vi.fn(),
  logError: vi.fn(),
}));

vi.mock('@/lib/infrastructure', () => ({
  supabase: { from: mocks.from, rpc: mocks.rpc },
  logger: { error: mocks.logError },
  createEdgeFunctionCaller: (name: string) => (input: unknown) => mocks.edge(name, input),
}));

type QueryResponse = { data: unknown; error: { message: string } | null; count?: number | null };

function queryFor(
  data: unknown,
  error: QueryResponse['error'] = null,
  count: number | null = null,
) {
  const response: QueryResponse = { data, error, count };
  const chain: Record<string, unknown> = {};
  const methods = ['select', 'eq', 'in', 'is', 'ilike', 'or', 'order', 'range'];
  for (const method of methods) {
    chain[method] = vi.fn().mockReturnValue(chain);
  }
  chain.then = (resolve: (value: QueryResponse) => unknown) =>
    Promise.resolve(response).then(resolve);
  return chain;
}

const APP_ID = '11111111-1111-4111-8111-111111111111';

const RAW_APP = {
  id: APP_ID,
  auth_user_id: null,
  application_type: 'new',
  email: 'test.applicant@example.com',
  first_name: 'Test First',
  middle_name: null,
  last_name: 'Test Last',
  full_name: 'Test Applicant',
  nickname: 'Test Nick',
  phone: '09171234567',
  date_of_birth: '1995-05-15',
  gender: 'Male',
  life_stage: 'Single',
  desired_role: 'Prayer Coach',
  confirmed_role: null,
  status: 'active',
  current_step: 3,
  avatar_object_key: null,
  ccf_vmt_id: null,
  ccf_vmt_date: null,
  vmt_registered: false,
  vmt_registered_at: null,
  vmt_verified_by: null,
  promoted_user_id: null,
  assigned_rfid_member_id: null,
  service_commitments: {},
  personal_details: { occupation: 'Engineer', company_name: null, wedding_anniversary: null },
  emergency_contact: { name: 'Test Contact', phone: '09179876543', relation: 'Parent' },
  application_history: { is_first_time_applicant: true, previous_application_notes: null },
  spiritual_background: {
    ccf_member_since: '2020 Jan',
    glc1_status: 'Completed',
    glc2_status: 'None',
    other_ministries: null,
  },
  dgroup_info: {
    is_constant_attendee: true,
    member_since: '2021 Jan',
    leader_name: 'Test Leader',
    leader_email: 'leader@example.com',
    leader_phone: '09181234567',
    is_dgroup_leader: false,
    leader_since: null,
    dgroup_member_count: null,
  },
  dgroup_approval_id: null,
  survey_answers: {},
  survey_score: 18,
  survey_total: 20,
  applicant_attested_at: '2026-10-01T00:00:00Z',
  deployed_at: null,
  created_at: '2026-10-01T00:00:00Z',
  updated_at: '2026-10-01T00:00:00Z',
};

const RAW_TX = {
  id: '22222222-2222-4222-8222-222222222222',
  application_id: APP_ID,
  step_number: 2,
  step_key: 'interview',
  attempt_number: 1,
  transaction_type: 'completed',
  from_step: null,
  to_step: null,
  status: 'completed',
  assigned_reviewer_id: null,
  assigned_reviewer_name: null,
  scheduled_at: '2026-10-01T01:00:00Z',
  completed_at: '2026-10-01T02:00:00Z',
  rubric_data: {},
  notes: 'Migrated from legacy application record',
  applicant_visible_notes: null,
  created_by_user_id: null,
  created_at: '2026-10-01T00:00:00Z',
};

describe('recruitment overrides API', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('fetches paginated override records enriched with transactions, endorsement status, legacy flag, and missing coach steps', async () => {
    const appWithApproval = {
      ...RAW_APP,
      dgroup_approval_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    };
    mocks.from
      .mockReturnValueOnce(queryFor([appWithApproval], null, 1))
      .mockReturnValueOnce(
        queryFor([{ id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', status: 'approved' }], null),
      )
      .mockReturnValueOnce(queryFor([RAW_TX], null));

    const result = await fetchAdminRecruitmentOverridesPage({
      offset: 0,
      pageSize: 20,
      status: 'active',
      currentStep: 3,
      searchTerm: 'Test',
    });

    expect(result.count).toBe(1);
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0].application.dgroup_approval_status).toBe('approved');
    expect(result.rows[0].isLegacyImport).toBe(true);
    expect(result.rows[0].missingCoachSteps).toEqual([2]);
    expect(result.rows[0].latestTransactionsByStep[2]?.id).toBe(RAW_TX.id);
  });

  it('returns empty page immediately when quickFilter finds no matching IDs', async () => {
    mocks.from.mockReturnValueOnce(queryFor([], null));

    const missingResult = await fetchAdminRecruitmentOverridesPage({
      offset: 0,
      pageSize: 20,
      quickFilter: 'missing_coach',
    });
    expect(missingResult).toEqual({ rows: [], count: 0 });

    mocks.from.mockReturnValueOnce(queryFor([], null));
    const legacyResult = await fetchAdminRecruitmentOverridesPage({
      offset: 0,
      pageSize: 20,
      quickFilter: 'legacy',
    });
    expect(legacyResult).toEqual({ rows: [], count: 0 });
  });

  it('applies missing_coach and legacy quick filters when matching IDs exist', async () => {
    mocks.from
      .mockReturnValueOnce(queryFor([{ application_id: APP_ID }], null))
      .mockReturnValueOnce(queryFor([RAW_APP], null, 1))
      .mockReturnValueOnce(queryFor([RAW_TX], null));

    const missingResult = await fetchAdminRecruitmentOverridesPage({
      offset: 0,
      pageSize: 20,
      quickFilter: 'missing_coach',
    });
    expect(missingResult.rows).toHaveLength(1);

    mocks.from
      .mockReturnValueOnce(queryFor([{ application_id: APP_ID }], null))
      .mockReturnValueOnce(queryFor([], null, 0));

    const legacyEmptyApps = await fetchAdminRecruitmentOverridesPage({
      offset: 0,
      pageSize: 20,
      quickFilter: 'legacy',
    });
    expect(legacyEmptyApps).toEqual({ rows: [], count: 0 });
  });

  it('throws descriptive errors when Supabase queries fail', async () => {
    mocks.from.mockReturnValueOnce(queryFor(null, { message: 'Missing coach DB error' }));
    await expect(
      fetchAdminRecruitmentOverridesPage({ offset: 0, pageSize: 20, quickFilter: 'missing_coach' }),
    ).rejects.toThrow('Failed to filter missing coach assignments: Missing coach DB error');

    mocks.from.mockReturnValueOnce(queryFor(null, { message: 'Legacy DB error' }));
    await expect(
      fetchAdminRecruitmentOverridesPage({ offset: 0, pageSize: 20, quickFilter: 'legacy' }),
    ).rejects.toThrow('Failed to filter legacy recruitment records: Legacy DB error');

    mocks.from.mockReturnValueOnce(queryFor(null, { message: 'Apps DB error' }));
    await expect(fetchAdminRecruitmentOverridesPage({ offset: 0, pageSize: 20 })).rejects.toThrow(
      'Failed to fetch recruitment override records: Apps DB error',
    );

    mocks.from
      .mockReturnValueOnce(queryFor([RAW_APP], null, 1))
      .mockReturnValueOnce(queryFor(null, { message: 'Tx DB error' }));
    await expect(fetchAdminRecruitmentOverridesPage({ offset: 0, pageSize: 20 })).rejects.toThrow(
      'Failed to fetch recruitment step transactions: Tx DB error',
    );
  });

  it('invokes override-recruitment-details Edge Function and handles error responses', async () => {
    mocks.edge.mockResolvedValueOnce({
      success: true,
      application_id: APP_ID,
      updated_application: true,
      overridden_steps: [2],
    });

    const response = await overrideRecruitmentDetails({
      application_id: APP_ID,
      override_reason: 'Backfill coach assignment',
      application_updates: { current_step: 4 },
    });

    expect(response.success).toBe(true);
    expect(mocks.edge).toHaveBeenCalledWith(
      'override-recruitment-details',
      expect.objectContaining({ application_id: APP_ID }),
    );

    mocks.edge.mockResolvedValueOnce({
      success: false,
      error: 'Permission denied',
    });

    await expect(
      overrideRecruitmentDetails({
        application_id: APP_ID,
        override_reason: 'Backfill coach assignment',
        application_updates: { current_step: 4 },
      }),
    ).rejects.toThrow('Permission denied');
  });

  it('handles duplicate step attempts, non-legacy records, and default error messages', async () => {
    const txAttempt2 = {
      ...RAW_TX,
      id: '33333333-3333-4333-8333-333333333333',
      attempt_number: 2,
      notes: 'Second attempt',
    };
    const txAttempt1 = {
      ...RAW_TX,
      attempt_number: 1,
      notes: 'First attempt',
    };
    mocks.from
      .mockReturnValueOnce(queryFor([RAW_APP], null, null))
      .mockReturnValueOnce(queryFor([txAttempt2, txAttempt1, { invalid: true }], null));

    const result = await fetchAdminRecruitmentOverridesPage({
      offset: 0,
      pageSize: 20,
    });

    expect(result.rows[0].isLegacyImport).toBe(false);
    expect(result.rows[0].latestTransactionsByStep[2]?.attempt_number).toBe(2);

    mocks.edge.mockResolvedValueOnce({ success: false });
    await expect(
      overrideRecruitmentDetails({
        application_id: APP_ID,
        override_reason: 'Test default error',
        application_updates: { current_step: 4 },
      }),
    ).rejects.toThrow('Failed to override recruitment details');

    mocks.from.mockReturnValueOnce(queryFor([{ id: 'bad-row' }], null, 1));
    await expect(fetchAdminRecruitmentOverridesPage({ offset: 0, pageSize: 20 })).rejects.toThrow(
      'Recruitment application response is invalid',
    );
  });
});
