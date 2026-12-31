import { assertEquals, assertRejects } from '@std/assert';
import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database } from '@/shared/database.types.ts';

import { type ExecutorActor, executeAgentProposal } from '../executors.ts';

const ACTOR: ExecutorActor = {
  userId: 'aaaa1111-1111-4111-8111-111111111111',
  authorName: 'Admin Reviewer',
  authorRole: 'ADMIN',
  avatarObjectKey: null,
};

function makeProposal(
  overrides: Partial<Database['public']['Tables']['recruitment_agent_proposals']['Row']>,
): Database['public']['Tables']['recruitment_agent_proposals']['Row'] {
  return {
    id: 'bbbb1111-1111-4111-8111-111111111111',
    run_id: 'cccc1111-1111-4111-8111-111111111111',
    application_id: '11111111-1111-4111-8111-111111111111',
    category: 'progression',
    action_type: 'archive_applicant',
    priority: 'medium',
    status: 'pending',
    title: 'Test Proposal',
    rationale: 'Test rationale',
    proposed_payload: {},
    edited_payload: null,
    dedupe_key: 'test:key',
    required_permission: 'canManageRecruitment',
    reviewed_by: null,
    reviewed_at: null,
    execution_result: null,
    execution_error: null,
    created_at: '2026-12-30T08:00:00Z',
    updated_at: '2026-12-30T08:00:00Z',
    ...overrides,
  };
}

function createMockSupabase(options: {
  application?: Record<string, unknown> | null;
  latestTx?: Record<string, unknown> | null;
  reviewerUser?: Record<string, unknown> | null;
  insertedNotes?: Record<string, unknown>[];
}) {
  const insertedNotes = options.insertedNotes ?? [];
  const updates: Array<{ table: string; values: Record<string, unknown> }> = [];

  const client = {
    from(table: string) {
      if (table === 'users') {
        return {
          select() {
            return {
              eq() {
                return {
                  maybeSingle() {
                    return Promise.resolve({ data: options.reviewerUser ?? null, error: null });
                  },
                };
              },
            };
          },
        };
      }
      if (table === 'recruitment_applications') {
        return {
          select() {
            return {
              eq() {
                return {
                  maybeSingle() {
                    return Promise.resolve({ data: options.application ?? null, error: null });
                  },
                };
              },
            };
          },
          update(values: Record<string, unknown>) {
            updates.push({ table, values });
            return {
              eq() {
                return Promise.resolve({ error: null });
              },
            };
          },
        };
      }
      if (table === 'recruitment_pipeline_transactions') {
        return {
          select() {
            return {
              eq() {
                return {
                  eq() {
                    return {
                      order() {
                        return {
                          limit() {
                            return {
                              maybeSingle() {
                                return Promise.resolve({
                                  data: options.latestTx ?? null,
                                  error: null,
                                });
                              },
                            };
                          },
                        };
                      },
                    };
                  },
                };
              },
            };
          },
        };
      }
      if (table === 'recruitment_step_notes') {
        return {
          insert(row: Record<string, unknown>) {
            insertedNotes.push(row);
            return Promise.resolve({ error: null });
          },
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    },
  };

  return {
    supabase: client as unknown as SupabaseClient<Database>,
    insertedNotes,
    updates,
  };
}

Deno.test('executeAgentProposal blocks archiving deployed applicants', async () => {
  const { supabase } = createMockSupabase({
    application: {
      id: '11111111-1111-4111-8111-111111111111',
      full_name: 'Deployed Volunteer',
      email: 'v@example.com',
      desired_role: 'Usher',
      confirmed_role: 'Usher',
      current_step: 9,
      status: 'deployed',
      application_type: 'new',
      dgroup_approval_id: null,
      dgroup_info: null,
    },
  });

  await assertRejects(
    () =>
      executeAgentProposal({
        supabase,
        proposal: makeProposal({ action_type: 'archive_applicant' }),
        effectivePayload: { archive_reason: 'Stale' },
        actor: ACTOR,
      }),
    Error,
    'Deployed applicants cannot be archived',
  );
});

Deno.test('executeAgentProposal saves screening_triage note on Step 1', async () => {
  const { supabase, insertedNotes } = createMockSupabase({
    application: {
      id: '11111111-1111-4111-8111-111111111111',
      full_name: 'New Applicant',
      email: 'new@example.com',
      desired_role: 'Prayer Coach',
      confirmed_role: null,
      current_step: 1,
      status: 'active',
      application_type: 'new',
      dgroup_approval_id: null,
      dgroup_info: null,
    },
  });

  const result = await executeAgentProposal({
    supabase,
    proposal: makeProposal({ category: 'screening', action_type: 'screening_triage' }),
    effectivePayload: {
      triage_summary: 'Strong doctrinal foundation (19/20).',
      triage_flags: ['Strong Doctrinal Score'],
      recommended_role: 'Prayer Coach',
    },
    actor: ACTOR,
  });

  assertEquals(result.message, 'Saved screening triage note on Step 1 for New Applicant');
  assertEquals(insertedNotes.length, 1);
  assertEquals(insertedNotes[0].step_number, 1);
  assertEquals(
    String(insertedNotes[0].content).includes('[AI Screening Triage] Strong doctrinal foundation'),
    true,
  );
});

Deno.test(
  'executeAgentProposal enforces assigned coach gate before completing schedulable step',
  async () => {
    const { supabase } = createMockSupabase({
      application: {
        id: '11111111-1111-4111-8111-111111111111',
        full_name: 'Unassigned Applicant',
        email: 'u@example.com',
        desired_role: 'Usher',
        confirmed_role: 'Usher',
        current_step: 2,
        status: 'active',
        application_type: 'new',
        dgroup_approval_id: null,
        dgroup_info: null,
      },
      latestTx: {
        id: 'tx-1',
        attempt_number: 1,
        status: 'scheduled',
        assigned_reviewer_id: null,
        assigned_reviewer_name: null,
      },
    });

    await assertRejects(
      () =>
        executeAgentProposal({
          supabase,
          proposal: makeProposal({ action_type: 'complete_step' }),
          effectivePayload: { step_number: 2 },
          actor: ACTOR,
        }),
      Error,
      'cannot be completed without an assigned coach',
    );
  },
);

Deno.test(
  'executeAgentProposal blocks non-OIC and opposite-gender interviewers for Step 2',
  async () => {
    const baseApp = {
      id: '11111111-1111-4111-8111-111111111111',
      full_name: 'Female Applicant',
      gender: 'Female',
      email: 'f@example.com',
      desired_role: 'Usher',
      confirmed_role: null,
      current_step: 2,
      status: 'active',
      application_type: 'new',
      dgroup_approval_id: null,
      dgroup_info: null,
    };

    const nonOicMock = createMockSupabase({
      application: baseApp,
      reviewerUser: {
        full_name: 'Prayer Coach Jane',
        role: 'Prayer Coach',
        category: 'Ladies',
        metadata: { gender: 'Female' },
      },
    });

    await assertRejects(
      () =>
        executeAgentProposal({
          supabase: nonOicMock.supabase,
          proposal: makeProposal({ category: 'scheduling', action_type: 'assign_coach' }),
          effectivePayload: {
            step_number: 2,
            assigned_reviewer_id: '33333333-3333-4333-8333-333333333333',
          },
          actor: ACTOR,
        }),
      Error,
      'Step 2 interviewers must be OICs only',
    );

    const oppositeGenderMock = createMockSupabase({
      application: baseApp,
      reviewerUser: {
        full_name: 'OIC Mark',
        role: 'OIC',
        category: 'Men',
        metadata: { gender: 'Male' },
      },
    });

    await assertRejects(
      () =>
        executeAgentProposal({
          supabase: oppositeGenderMock.supabase,
          proposal: makeProposal({ category: 'scheduling', action_type: 'assign_coach' }),
          effectivePayload: {
            step_number: 2,
            assigned_reviewer_id: '44444444-4444-4444-8444-444444444444',
          },
          actor: ACTOR,
        }),
      Error,
      'Step 2 interviewer must match the applicant demographic (Male to Male, Female to Female)',
    );
  },
);
