import { assertEquals } from '@std/assert';

import {
  parseAgentPlanJson,
  planRecruitmentProposals,
  validateAndNormalizeProposals,
} from '@/shared/recruitmentAgent/planner.ts';
import type { PipelineSnapshot } from '@/shared/recruitmentAgent/types.ts';

const APP_1 = '11111111-1111-4111-8111-111111111111';
const APP_2 = '22222222-2222-4222-8222-222222222222';
const COACH_1 = '33333333-3333-4333-8333-333333333333';
const OIC_MALE = '44444444-4444-4444-8444-444444444444';
const OIC_FEMALE = '55555555-5555-4555-8555-555555555555';
const FAKE_APP = '99999999-9999-4999-8999-999999999999';
const FAKE_COACH = '88888888-8888-4888-8888-888888888888';

function createSnapshot(): PipelineSnapshot {
  return {
    scanned_at_iso: '2026-12-30T08:00:00.000Z',
    upcoming_sundays: ['2027-01-03', '2027-01-10'],
    total_active_applicants: 2,
    applicants: [
      {
        id: APP_1,
        full_name: 'Juan Dela Cruz',
        nickname: 'Juan',
        gender: 'Male',
        email: 'juan@example.com',
        phone: '09171234567',
        desired_role: 'Usher',
        confirmed_role: null,
        current_step: 3,
        application_type: 'new',
        created_at: '2026-12-01T00:00:00Z',
        updated_at: '2026-12-10T00:00:00Z',
        days_since_activity: 20,
        latest_step_status: 'pending',
        latest_scheduled_at: null,
        assigned_reviewer_id: null,
        assigned_reviewer_name: null,
        endorsement_status: 'pending',
        endorsement_pending_days: 12,
        dgroup_leader_name: 'Leader One',
        dgroup_leader_email: 'leader@example.com',
        survey_score: 18,
        survey_total: 20,
        has_triage_note: false,
        flags: {
          unscheduled_coaching: true,
          missing_coach: false,
          stalled: true,
          archive_candidate: false,
          needs_endorsement_nudge: true,
          needs_screening_triage: false,
          orientation_batch_candidate: true,
          completion_ready: false,
        },
      },
      {
        id: APP_2,
        full_name: 'Maria Clara',
        nickname: 'Maria',
        gender: 'Female',
        email: 'maria@example.com',
        phone: '09179876543',
        desired_role: 'Prayer Coach',
        confirmed_role: null,
        current_step: 3,
        application_type: 'new',
        created_at: '2026-11-15T00:00:00Z',
        updated_at: '2026-11-20T00:00:00Z',
        days_since_activity: 40,
        latest_step_status: 'pending',
        latest_scheduled_at: null,
        assigned_reviewer_id: null,
        assigned_reviewer_name: null,
        endorsement_status: 'approved',
        endorsement_pending_days: null,
        dgroup_leader_name: 'Leader Two',
        dgroup_leader_email: 'leader2@example.com',
        survey_score: 19,
        survey_total: 20,
        has_triage_note: true,
        flags: {
          unscheduled_coaching: true,
          missing_coach: false,
          stalled: true,
          archive_candidate: true,
          needs_endorsement_nudge: false,
          needs_screening_triage: false,
          orientation_batch_candidate: true,
          completion_ready: false,
        },
      },
    ],
    coaches: [
      {
        id: COACH_1,
        full_name: 'Coach Pedro',
        role: 'Prayer Coach',
        is_oic: false,
        gender: 'Male',
        active_assignments: 1,
      },
      {
        id: OIC_MALE,
        full_name: 'OIC Mark',
        role: 'OIC',
        is_oic: true,
        gender: 'Male',
        active_assignments: 0,
      },
      {
        id: OIC_FEMALE,
        full_name: 'OIC Anna',
        role: 'OIC / Prayer Coach',
        is_oic: true,
        gender: 'Female',
        active_assignments: 1,
      },
    ],
  };
}

Deno.test('parseAgentPlanJson strips markdown code fences and validates schema', () => {
  const raw = [
    '```json',
    JSON.stringify({
      executive_summary: 'Two applicants are waiting for Step 3 orientation.',
      proposals: [
        {
          application_id: APP_1,
          category: 'follow_up',
          action_type: 'resend_endorsement',
          priority: 'high',
          title: 'Resend DGroup Endorsement for Juan',
          rationale: 'Endorsement has been pending for 12 days.',
          proposed_payload: {},
        },
      ],
    }),
    '```',
  ].join('\n');

  const parsed = parseAgentPlanJson(raw);
  assertEquals(parsed.proposals.length, 1);
  assertEquals(parsed.proposals[0].action_type, 'resend_endorsement');
});

Deno.test(
  'validateAndNormalizeProposals filters hallucinated IDs, clears invalid coaches, and assigns permissions',
  () => {
    const snapshot = createSnapshot();
    const validated = validateAndNormalizeProposals(
      {
        executive_summary: 'Pipeline summary for testing validation.',
        proposals: [
          {
            application_id: FAKE_APP,
            category: 'scheduling',
            action_type: 'schedule_session',
            priority: 'high',
            title: 'Hallucinated Applicant',
            rationale: 'Should be dropped.',
            proposed_payload: {},
          },
          {
            application_id: APP_2,
            category: 'follow_up',
            action_type: 'resend_endorsement',
            priority: 'medium',
            title: 'Already endorsed applicant',
            rationale: 'Should be dropped because endorsement is approved.',
            proposed_payload: {},
          },
          {
            application_id: APP_1,
            category: 'scheduling',
            action_type: 'schedule_session',
            priority: 'high',
            title: 'Schedule Orientation for Juan',
            rationale: 'Unscheduled Step 3.',
            proposed_payload: {
              scheduled_at: '2027-01-03T10:30:00+08:00',
              assigned_reviewer_id: FAKE_COACH,
              assigned_reviewer_name: 'Fake Coach',
            },
          },
          {
            application_id: null,
            category: 'scheduling',
            action_type: 'batch_schedule_orientation',
            priority: 'high',
            title: 'Batch Schedule Step 3 Orientation',
            rationale: '2 applicants ready for Step 3.',
            proposed_payload: {
              application_ids: [APP_1, APP_2, FAKE_APP],
              scheduled_at: '2027-01-03T10:30:00+08:00',
              assigned_reviewer_id: COACH_1,
            },
          },
          {
            application_id: APP_2,
            category: 'progression',
            action_type: 'archive_applicant',
            priority: 'low',
            title: 'Archive stalled applicant',
            rationale: 'No activity for 40 days.',
            proposed_payload: { archive_reason: 'Unresponsive for 40 days' },
          },
        ],
      },
      snapshot,
    );

    assertEquals(validated.length, 3);

    const scheduleProposal = validated.find((p) => p.action_type === 'schedule_session');
    assertEquals(scheduleProposal?.required_permission, 'canReviewRecruitment');
    assertEquals(scheduleProposal?.proposed_payload.assigned_reviewer_id, null);

    const batchProposal = validated.find((p) => p.action_type === 'batch_schedule_orientation');
    assertEquals(batchProposal?.required_permission, 'canManageRecruitment');
    assertEquals(batchProposal?.proposed_payload.application_ids, [APP_1, APP_2]);
    assertEquals(batchProposal?.proposed_payload.assigned_reviewer_name, 'Coach Pedro');

    const archiveProposal = validated.find((p) => p.action_type === 'archive_applicant');
    assertEquals(archiveProposal?.required_permission, 'canManageRecruitment');
  },
);

Deno.test(
  'planRecruitmentProposals returns clear summary without calling LLM when snapshot is empty',
  async () => {
    let called = false;
    const emptySnapshot: PipelineSnapshot = {
      scanned_at_iso: '2026-12-30T08:00:00.000Z',
      upcoming_sundays: ['2027-01-03'],
      total_active_applicants: 0,
      applicants: [],
      coaches: [],
    };

    const result = await planRecruitmentProposals({
      snapshot: emptySnapshot,
      filters: {},
      apiKey: 'test-key',
      model: 'gemini-3.5-flash-lite',
      generateFn: () => {
        called = true;
        return Promise.resolve({ text: '{}' });
      },
    });

    assertEquals(called, false);
    assertEquals(result.proposals.length, 0);
  },
);

Deno.test(
  'validateAndNormalizeProposals enforces OIC-only and same-gender interviewers for Step 2',
  () => {
    const snapshot = createSnapshot();
    snapshot.applicants[0].current_step = 2; // Male applicant
    snapshot.applicants[1].current_step = 2; // Female applicant

    const validated = validateAndNormalizeProposals(
      {
        executive_summary: 'Step 2 interview scheduling proposals.',
        proposals: [
          {
            application_id: APP_1,
            category: 'scheduling',
            action_type: 'schedule_session',
            priority: 'high',
            title: 'Schedule Step 2 Interview for Juan',
            rationale: 'Unscheduled interview.',
            proposed_payload: {
              step_number: 2,
              scheduled_at: '2027-01-03T10:30:00+08:00',
              assigned_reviewer_id: COACH_1,
              assigned_reviewer_name: 'Coach Pedro',
            },
          },
          {
            application_id: APP_2,
            category: 'scheduling',
            action_type: 'assign_coach',
            priority: 'high',
            title: 'Assign Step 2 Interviewer for Maria',
            rationale: 'Missing interviewer.',
            proposed_payload: {
              step_number: 2,
              assigned_reviewer_id: OIC_MALE,
              assigned_reviewer_name: 'OIC Mark',
            },
          },
        ],
      },
      snapshot,
    );

    assertEquals(validated.length, 2);
    assertEquals(validated[0].proposed_payload.assigned_reviewer_id, OIC_MALE);
    assertEquals(validated[0].proposed_payload.assigned_reviewer_name, 'OIC Mark');
    assertEquals(validated[1].proposed_payload.assigned_reviewer_id, OIC_FEMALE);
    assertEquals(validated[1].proposed_payload.assigned_reviewer_name, 'OIC Anna');
  },
);
