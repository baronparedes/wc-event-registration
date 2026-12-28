import { describe, expect, it } from 'vitest';

import {
  DEFAULT_INTERVIEW_TEMPLATE,
  type RecruitmentApplication,
  type RecruitmentInterviewSheet,
  getInterviewChecklistSummary,
  resolveInterviewProfileReference,
  resolveInterviewTemplate,
} from '@/lib/domain/recruitment';

const mockApplication: RecruitmentApplication = {
  id: 'app-1',
  auth_user_id: null,
  email: 'jane@example.com',
  first_name: 'Test First',
  middle_name: null,
  last_name: 'Test Last',
  full_name: 'Test Applicant',
  nickname: 'Test Nick',
  phone: '09171234567',
  date_of_birth: '1995-05-10',
  gender: 'Female',
  life_stage: 'Married',
  avatar_object_key: null,
  desired_role: 'Prayer Coach',
  confirmed_role: null,
  personal_details: {
    wedding_anniversary: '2020-06-15',
    occupation: 'Software Engineer',
    company_name: 'Acme Corp',
  },
  emergency_contact: {
    name: 'John Doe',
    phone: '09179999999',
    relation: 'Spouse',
  },
  application_history: {
    is_first_time_applicant: true,
    previous_application_notes: null,
  },
  spiritual_background: {
    ccf_member_since: '2019-03',
    other_ministries: 'Ushering',
    glc1_status: 'Completed',
    glc2_status: 'Ongoing',
  },
  dgroup_info: {
    is_constant_attendee: true,
    member_since: '2020-01',
    leader_name: 'Pastor Mark',
    leader_email: 'mark@example.com',
    leader_phone: '09178888888',
    is_dgroup_leader: false,
    leader_since: null,
    dgroup_member_count: null,
  },
  applicant_attested_at: '2026-12-01T00:00:00Z',
  survey_answers: {},
  survey_score: 18,
  survey_total: 20,
  current_step: 2,
  status: 'active',
  dgroup_approval_id: null,
  vmt_registered: false,
  ccf_vmt_id: null,
  ccf_vmt_date: null,
  vmt_registered_at: null,
  vmt_verified_by: null,
  service_commitments: {},
  assigned_rfid_member_id: null,
  promoted_user_id: null,
  deployed_at: null,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
};

describe('interviewDefaults helpers', () => {
  it('falls back to DEFAULT_INTERVIEW_TEMPLATE when template is missing or empty, and preserves custom templates', () => {
    expect(resolveInterviewTemplate(null)).toEqual(DEFAULT_INTERVIEW_TEMPLATE);
    expect(resolveInterviewTemplate(undefined)).toEqual(DEFAULT_INTERVIEW_TEMPLATE);
    const customTemplate = {
      ...DEFAULT_INTERVIEW_TEMPLATE,
      ending_note: 'Custom ending note',
    };
    expect(resolveInterviewTemplate(customTemplate)).toEqual(customTemplate);
  });

  it('resolves Step 1 profile reference strings cleanly across populated and empty edge cases', () => {
    expect(resolveInterviewProfileReference(mockApplication, null)).toBeNull();
    expect(resolveInterviewProfileReference(mockApplication, 'glc1_status')).toBe(
      'GLC 1: Completed · GLC 2: Ongoing',
    );
    expect(resolveInterviewProfileReference(mockApplication, 'other_ministries')).toBe(
      'Other Ministries: Ushering',
    );
    expect(resolveInterviewProfileReference(mockApplication, 'dgroup_member')).toBe(
      'DGroup Member (since 2020-01) · Leader: Pastor Mark',
    );
    expect(resolveInterviewProfileReference(mockApplication, 'dgroup_consistent')).toBe(
      'Reported consistent DGroup attendance',
    );
    expect(resolveInterviewProfileReference(mockApplication, 'life_stage')).toBe(
      'Life Stage: Married · Anniversary: 2020-06-15',
    );
    expect(resolveInterviewProfileReference(mockApplication, 'occupation')).toBe(
      'Software Engineer at Acme Corp',
    );
    expect(resolveInterviewProfileReference(mockApplication, 'ccf_member_since')).toBe(
      'CCF Member Since: 2019-03',
    );

    const minimalApp: RecruitmentApplication = {
      ...mockApplication,
      life_stage: 'Single',
      personal_details: {
        wedding_anniversary: null,
        occupation: 'Teacher',
        company_name: null,
      },
      spiritual_background: {
        ccf_member_since: '',
        other_ministries: '',
        glc1_status: 'Completed',
        glc2_status: 'None',
      },
      dgroup_info: {
        ...mockApplication.dgroup_info,
        is_dgroup_leader: true,
        leader_since: '2021-05',
        leader_name: '',
        is_constant_attendee: false,
      },
    };
    expect(resolveInterviewProfileReference(minimalApp, 'glc1_status')).toBe('GLC 1: Completed');
    expect(resolveInterviewProfileReference(minimalApp, 'other_ministries')).toBe(
      'Other Ministries: None listed',
    );
    expect(resolveInterviewProfileReference(minimalApp, 'dgroup_member')).toBe(
      'DGroup Leader (since 2021-05)',
    );
    expect(resolveInterviewProfileReference(minimalApp, 'dgroup_consistent')).toBe(
      'Reported inconsistent DGroup attendance',
    );
    expect(resolveInterviewProfileReference(minimalApp, 'life_stage')).toBe('Life Stage: Single');
    expect(resolveInterviewProfileReference(minimalApp, 'occupation')).toBe('Teacher');
    expect(resolveInterviewProfileReference(minimalApp, 'ccf_member_since')).toBeNull();
  });

  it('computes checklist summary counts across active items', () => {
    const sheet: RecruitmentInterviewSheet = {
      id: 'sheet-1',
      application_id: 'app-1',
      attempt_number: 1,
      status: 'draft',
      interviewer_user_id: null,
      interviewer_name: 'Coach Maria',
      interview_date: null,
      checklist_responses: {
        glc1_completed: { answer: 'yes', remarks: '' },
        ccf_seminars: { answer: 'no', remarks: 'Will attend next month' },
        dgroup_consistent: { answer: 'yes', remarks: '' },
      },
      question_responses: {},
      show_role_specific_sections: false,
      recommendation: null,
      overall_remarks: null,
      submitted_at: null,
      submitted_by: null,
      created_at: '2026-12-28T00:00:00Z',
      updated_at: '2026-12-28T00:00:00Z',
      updated_by: null,
    };

    const summary = getInterviewChecklistSummary(sheet, DEFAULT_INTERVIEW_TEMPLATE.checklist_items);
    expect(summary).toEqual({
      yesCount: 2,
      noCount: 1,
      answeredCount: 3,
      totalCount: 10,
    });
  });
});
