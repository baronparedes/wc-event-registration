import { describe, expect, it } from 'vitest';

import {
  normalizeApplicantRecruitmentView,
  normalizeAttestationAnswerNames,
  normalizeBatchCompletableApplicant,
  normalizeEligibleOrientationApplicant,
  normalizeEndorsementRecord,
  normalizeMyRecruitmentAssignment,
  normalizeNullablePersonName,
  normalizePersonName,
  normalizeRecruiterNote,
  normalizeRecruitmentApplication,
  normalizeRecruitmentInterviewSheet,
  normalizeRecruitmentPipelineTransaction,
  normalizeReviewerUser,
} from '../nameNormalization';
import type {
  ApplicantRecruitmentView,
  BatchCompletableApplicant,
  EligibleOrientationApplicant,
  EndorsementRecord,
  MyRecruitmentAssignment,
  RecruiterNote,
  RecruitmentApplication,
  RecruitmentInterviewSheet,
  RecruitmentPipelineTransaction,
  ReviewerUserItem,
} from '../types';

describe('normalizePersonName', () => {
  it('converts uppercase, lowercase, and mixed-case names to Smart Title Case', () => {
    expect(normalizePersonName('JUAN DELA CRUZ')).toBe('Juan Dela Cruz');
    expect(normalizePersonName('juan dela cruz')).toBe('Juan Dela Cruz');
    expect(normalizePersonName('jUaN dElA cRuZ')).toBe('Juan Dela Cruz');
    expect(normalizePersonName('  JUAN   DELA   CRUZ  ')).toBe('Juan Dela Cruz');
  });

  it('handles hyphens, apostrophes, initials, parentheses, and Unicode letters', () => {
    expect(normalizePersonName("ANNE-MARIE O'CONNOR")).toBe("Anne-Marie O'Connor");
    expect(normalizePersonName('MA. THERESA SANTOS')).toBe('Ma. Theresa Santos');
    expect(normalizePersonName('J.R. REYES')).toBe('J.R. Reyes');
    expect(normalizePersonName('NIÑO PEÑA')).toBe('Niño Peña');
    expect(normalizePersonName('JUAN DELA CRUZ (JOHNNY)')).toBe('Juan Dela Cruz (Johnny)');
  });

  it('preserves Roman numeral suffixes and formats Jr./Sr.', () => {
    expect(normalizePersonName('JUAN DELA CRUZ II')).toBe('Juan Dela Cruz II');
    expect(normalizePersonName('JUAN DELA CRUZ iii')).toBe('Juan Dela Cruz III');
    expect(normalizePersonName('JUAN DELA CRUZ iv')).toBe('Juan Dela Cruz IV');
    expect(normalizePersonName('JUAN DELA CRUZ JR.')).toBe('Juan Dela Cruz Jr.');
    expect(normalizePersonName('JUAN DELA CRUZ SR.')).toBe('Juan Dela Cruz Sr.');
  });

  it('returns empty string for blank inputs', () => {
    expect(normalizePersonName('')).toBe('');
    expect(normalizePersonName('   ')).toBe('');
  });

  it('normalizes nullable strings while preserving null', () => {
    expect(normalizeNullablePersonName(null)).toBeNull();
    expect(normalizeNullablePersonName('JUAN DELA CRUZ')).toBe('Juan Dela Cruz');
  });
});

describe('recruitment domain entity normalizers', () => {
  it('normalizes applicant, emergency contact, and DGroup leader names on RecruitmentApplication', () => {
    const app = {
      first_name: 'Test Juan'.toUpperCase(),
      middle_name: 'Test Santos'.toUpperCase(),
      last_name: 'Test Dela Cruz iii'.toUpperCase(),
      full_name: 'Test Juan Santos Dela Cruz iii'.toUpperCase(),
      nickname: 'Test Johnny'.toUpperCase(),
      emergency_contact: {
        name: 'Test Maria Dela Cruz'.toUpperCase(),
        phone: '09171234567',
        relation: 'Spouse',
      },
      dgroup_info: {
        is_constant_attendee: true,
        member_since: '2024-01-01',
        leader_name: 'Test Pastor Pedro Reyes'.toUpperCase(),
        leader_email: 'pedro@example.com',
        leader_phone: '09179999999',
        is_dgroup_leader: false,
      },
    } as unknown as RecruitmentApplication;

    const normalized = normalizeRecruitmentApplication(app);
    expect(normalized.first_name).toBe('Test Juan');
    expect(normalized.middle_name).toBe('Test Santos');
    expect(normalized.last_name).toBe('Test Dela Cruz III');
    expect(normalized.full_name).toBe('Test Juan Santos Dela Cruz III');
    expect(normalized.nickname).toBe('Test Johnny');
    expect(normalized.emergency_contact.name).toBe('Test Maria Dela Cruz');
    expect(normalized.dgroup_info.leader_name).toBe('Test Pastor Pedro Reyes');
  });

  it('normalizes ApplicantRecruitmentView and its timeline reviewer names', () => {
    const view = {
      first_name: 'Test Juan'.toUpperCase(),
      last_name: 'Test Dela Cruz'.toUpperCase(),
      full_name: 'Test Juan Dela Cruz'.toUpperCase(),
      nickname: 'Test Johnny'.toUpperCase(),
      dgroup_leader_name: 'Test Barnabas Leader'.toUpperCase(),
      transactions: [
        { assigned_reviewer_name: 'Test Coach Timothy'.toUpperCase() },
        { assigned_reviewer_name: null },
      ],
    } as unknown as ApplicantRecruitmentView;

    const normalized = normalizeApplicantRecruitmentView(view);
    expect(normalized.full_name).toBe('Test Juan Dela Cruz');
    expect(normalized.dgroup_leader_name).toBe('Test Barnabas Leader');
    expect(normalized.transactions[0].assigned_reviewer_name).toBe('Test Coach Timothy');
    expect(normalized.transactions[1].assigned_reviewer_name).toBeNull();
  });

  it('normalizes pipeline transaction, note, interview sheet, endorsement, and reviewer records', () => {
    const tx = normalizeRecruitmentPipelineTransaction({
      assigned_reviewer_name: 'TEST COACH PAUL',
    } as unknown as RecruitmentPipelineTransaction);
    expect(tx.assigned_reviewer_name).toBe('Test Coach Paul');

    const note = normalizeRecruiterNote({
      author_name: 'TEST ADMIN USER',
    } as unknown as RecruiterNote);
    expect(note.author_name).toBe('Test Admin User');

    const sheet = normalizeRecruitmentInterviewSheet({
      interviewer_name: 'TEST INTERVIEWER JANE',
    } as unknown as RecruitmentInterviewSheet);
    expect(sheet.interviewer_name).toBe('Test Interviewer Jane');

    const endorsement = normalizeEndorsementRecord({
      approval_id: 'appr-1',
      status: 'approved',
      attestation_answers: {
        leader_full_name: 'TEST LEADER BARNABAS',
        other_field: 'UNCHANGED VALUE',
      },
    } as EndorsementRecord);
    expect(endorsement.attestation_answers?.leader_full_name).toBe('Test Leader Barnabas');
    expect(endorsement.attestation_answers?.other_field).toBe('UNCHANGED VALUE');

    const noAnswersEndorsement = normalizeEndorsementRecord({
      approval_id: 'appr-2',
      status: 'pending',
    });
    expect(noAnswersEndorsement.attestation_answers).toBeUndefined();
    expect(normalizeAttestationAnswerNames(null)).toBeNull();

    const reviewer = normalizeReviewerUser({
      id: 'u-1',
      name: 'Test Pastor John (Test Johnny)'.toUpperCase(),
      full_name: 'Test Pastor John'.toUpperCase(),
      nickname: 'Test Johnny'.toUpperCase(),
      email: 'john@example.com',
      role: 'OIC',
      avatar_object_key: null,
    } as ReviewerUserItem);
    expect(reviewer.full_name).toBe('Test Pastor John');
    expect(reviewer.nickname).toBe('Test Johnny');
    expect(reviewer.name).toBe('Test Pastor John (Test Johnny)');
  });

  it('normalizes orientation, batch completable, and my assignment records', () => {
    const orientation = normalizeEligibleOrientationApplicant({
      full_name: 'Test Alice Santos'.toUpperCase(),
      nickname: 'Test Ali'.toUpperCase(),
      existingOrientationSchedule: {
        scheduledAt: '2026-12-20T09:00:00Z',
        assignedReviewerId: 'r-1',
        assignedReviewerName: 'Test Pastor John'.toUpperCase(),
      },
    } as unknown as EligibleOrientationApplicant);
    expect(orientation.full_name).toBe('Test Alice Santos');
    expect(orientation.nickname).toBe('Test Ali');
    expect(orientation.existingOrientationSchedule?.assignedReviewerName).toBe('Test Pastor John');

    const batch = normalizeBatchCompletableApplicant({
      full_name: 'Test Clara Reyes'.toUpperCase(),
      nickname: 'Test Clare'.toUpperCase(),
      scheduledSession: {
        transactionId: 'tx-1',
        attemptNumber: 1,
        scheduledAt: '2026-12-20T09:00:00Z',
        assignedReviewerId: 'r-1',
        assignedReviewerName: 'Test Coach Mark'.toUpperCase(),
      },
    } as unknown as BatchCompletableApplicant);
    expect(batch.full_name).toBe('Test Clara Reyes');
    expect(batch.scheduledSession.assignedReviewerName).toBe('Test Coach Mark');

    const assignment = normalizeMyRecruitmentAssignment({
      applicant_full_name: 'Test Juan Dela Cruz'.toUpperCase(),
      applicant_nickname: 'Test Johnny'.toUpperCase(),
      assigned_reviewer_name: 'Test Coach Luke'.toUpperCase(),
    } as unknown as MyRecruitmentAssignment);
    expect(assignment.applicant_full_name).toBe('Test Juan Dela Cruz');
    expect(assignment.applicant_nickname).toBe('Test Johnny');
    expect(assignment.assigned_reviewer_name).toBe('Test Coach Luke');
  });
});
