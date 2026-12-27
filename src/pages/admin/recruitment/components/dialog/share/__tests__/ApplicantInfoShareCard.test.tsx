import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import {
  mockApplication,
  mockTransaction,
} from '@/pages/admin/recruitment/__tests__/testDetailDialogHelpers';

import { ApplicantInfoShareCard } from '../ApplicantInfoShareCard';

vi.mock('@/hooks/domain/members', () => ({
  useMemberAvatarQuery: vi.fn(() => ({ data: null })),
}));

describe('ApplicantInfoShareCard', () => {
  it('renders core applicant profile, emergency contact, pipeline, and survey summary when all sections are enabled', () => {
    render(
      <ApplicantInfoShareCard
        application={mockApplication}
        transactions={[mockTransaction]}
        endorsement={{
          approval_id: 'appr-1',
          status: 'approved',
        }}
        sections={{
          emergencyContact: true,
          pipelineProgress: true,
          surveySummary: true,
        }}
      />,
    );

    expect(screen.getByText('Applicant Information Sheet')).toBeInTheDocument();
    expect(screen.getByText(/Test Timothy Paul \(Test Tim\)/)).toBeInTheDocument();
    expect(screen.getByText('applicant@example.com')).toBeInTheDocument();
    expect(screen.getByText('09179998888')).toBeInTheDocument();

    // Core Profile
    expect(screen.getByText('Demographics & Work')).toBeInTheDocument();
    expect(screen.getByText('Teacher')).toBeInTheDocument();
    expect(screen.getByText('Spiritual Background & GLC')).toBeInTheDocument();
    expect(screen.getByText('DGroup & Leader')).toBeInTheDocument();
    expect(screen.getByText('Endorsed')).toBeInTheDocument();
    expect(screen.getByText(/Test Paul Mentor/)).toBeInTheDocument();

    // Emergency Contact
    expect(screen.getByText('Emergency Contact')).toBeInTheDocument();
    expect(screen.getByText('Test Eunice Paul')).toBeInTheDocument();

    // Biblical Survey Summary
    expect(screen.getByText('Biblical Survey Summary')).toBeInTheDocument();
    expect(screen.getByText('20 / 20')).toBeInTheDocument();
    expect(screen.getByText('Aligned (≥ 80%)')).toBeInTheDocument();

    // 9-Step Pipeline Progress
    expect(screen.getByText('9-Step Recruitment Pipeline')).toBeInTheDocument();
    expect(screen.getByText(/Current: Step 4 of 9/)).toBeInTheDocument();
    expect(screen.getByText(/1st Sun: 9AM/)).toBeInTheDocument();
  });

  it('hides optional sections when toggled off', () => {
    render(
      <ApplicantInfoShareCard
        application={mockApplication}
        transactions={[mockTransaction]}
        sections={{
          emergencyContact: false,
          pipelineProgress: false,
          surveySummary: false,
        }}
      />,
    );

    expect(screen.getByText('Demographics & Work')).toBeInTheDocument();
    expect(screen.queryByText('Emergency Contact')).not.toBeInTheDocument();
    expect(screen.queryByText('9-Step Recruitment Pipeline')).not.toBeInTheDocument();
    expect(screen.queryByText('Biblical Survey Summary')).not.toBeInTheDocument();
  });

  it('flags biblical survey below 80% and lists incorrect survey questions', () => {
    render(
      <ApplicantInfoShareCard
        application={{
          ...mockApplication,
          survey_score: 1,
          survey_total: 2,
          survey_answers: {
            survey_q1: 'true',
            survey_q2: 'false',
          },
        }}
        transactions={[]}
        surveyQuestions={[
          {
            id: 'sq-1',
            field_key: 'survey_q1',
            label: 'Jesus Christ is God.',
            field_type: 'radio',
            is_required: true,
            correct_answer: 'true',
            explanation: 'John 1:1',
          },
          {
            id: 'sq-2',
            field_key: 'survey_q2',
            label: 'Salvation is by grace through faith.',
            field_type: 'radio',
            is_required: true,
            correct_answer: 'true',
            explanation: 'Ephesians 2:8-9',
          },
        ]}
        sections={{
          emergencyContact: false,
          pipelineProgress: false,
          surveySummary: true,
        }}
      />,
    );

    expect(screen.getByText('1 / 2')).toBeInTheDocument();
    expect(screen.getByText('(50%)')).toBeInTheDocument();
    expect(screen.getByText('Review Recommended (< 80%)')).toBeInTheDocument();
    expect(screen.getByText('Incorrect Responses (1)')).toBeInTheDocument();
    expect(screen.getByText('Q2')).toBeInTheDocument();
    expect(screen.getByText('Salvation is by grace through faith.')).toBeInTheDocument();
    expect(screen.getByText('Note: Ephesians 2:8-9')).toBeInTheDocument();
    expect(screen.queryByText('Jesus Christ is God.')).not.toBeInTheDocument();
  });

  it('shows all-correct confirmation when survey questions have zero mistakes', () => {
    render(
      <ApplicantInfoShareCard
        application={{
          ...mockApplication,
          survey_score: 1,
          survey_total: 1,
          survey_answers: {
            survey_q1: 'true',
          },
        }}
        transactions={[]}
        surveyQuestions={[
          {
            id: 'sq-1',
            field_key: 'survey_q1',
            label: 'Jesus Christ is God.',
            field_type: 'radio',
            is_required: true,
            correct_answer: 'true',
          },
        ]}
        sections={{
          emergencyContact: false,
          pipelineProgress: false,
          surveySummary: true,
        }}
      />,
    );

    expect(screen.getByText('All surveyed questions answered correctly.')).toBeInTheDocument();
  });

  it('renders deployed reactivation applicant with optional profile fields, skipped onboarding, VMT, RFID, and fluid width', () => {
    render(
      <ApplicantInfoShareCard
        application={{
          ...mockApplication,
          status: 'deployed',
          application_type: 'reactivation_orientation',
          current_step: 9,
          desired_role: 'Prayer Coach',
          confirmed_role: 'Usher',
          personal_details: {
            occupation: 'Engineer',
            company_name: 'Acme',
            wedding_anniversary: '2018-05-12',
          },
          spiritual_background: {
            ccf_member_since: '2019 Jan',
            other_ministries: 'Worship Team',
            glc1_status: 'Completed',
            glc2_status: 'Ongoing',
          },
          dgroup_info: {
            ...mockApplication.dgroup_info,
            is_constant_attendee: false,
            is_dgroup_leader: true,
          },
          survey_score: 0,
          survey_total: 0,
          vmt_registered: true,
          ccf_vmt_id: 'VMT-9988',
          assigned_rfid_member_id: 'RFID-4242',
        }}
        transactions={[
          {
            ...mockTransaction,
            id: 'tx-done-1',
            step_number: 2,
            step_key: 'interview',
            status: 'completed',
            transaction_type: 'completed',
            completed_at: '2026-11-05T10:00:00+08:00',
            scheduled_at: null,
            assigned_reviewer_name: 'Pastor Dave',
            created_at: '2026-11-05T10:00:00+08:00',
          },
          {
            ...mockTransaction,
            id: 'tx-done-2',
            step_number: 2,
            step_key: 'interview',
            status: 'completed',
            transaction_type: 'completed',
            completed_at: '2026-11-06T10:00:00+08:00',
            scheduled_at: null,
            assigned_reviewer_name: 'Pastor Mark',
            created_at: '2026-11-06T10:00:00+08:00',
          },
        ]}
        endorsement={{
          approval_id: 'appr-1',
          status: 'rejected',
        }}
        sections={{
          emergencyContact: true,
          pipelineProgress: true,
          surveySummary: true,
        }}
        fluidWidth
      />,
    );

    expect(screen.getByText('Deployed')).toBeInTheDocument();
    expect(screen.getByText('Reactivation · Orientation')).toBeInTheDocument();
    expect(screen.getByText('Desired Role: Prayer Coach')).toBeInTheDocument();
    expect(screen.getByText('2018-05-12')).toBeInTheDocument();
    expect(screen.getByText('Worship Team')).toBeInTheDocument();
    expect(screen.getByText('Endorsement Declined')).toBeInTheDocument();
    expect(screen.getByText('Not Recorded')).toBeInTheDocument();
    expect(screen.getByText('VMT-9988')).toBeInTheDocument();
    expect(screen.getByText('RFID-4242')).toBeInTheDocument();
    expect(screen.getByText('Skipped')).toBeInTheDocument();
    expect(screen.getByText(/Reviewer: Pastor Mark/)).toBeInTheDocument();
  });

  it('renders archived, declined, withdrawn, on_hold, and reactivation_full badges and empty field fallbacks', () => {
    const statuses: Array<{
      status: 'archived' | 'declined' | 'withdrawn' | 'on_hold';
      label: string;
    }> = [
      { status: 'archived', label: 'Archived' },
      { status: 'declined', label: 'Declined' },
      { status: 'withdrawn', label: 'Withdrawn' },
      { status: 'on_hold', label: 'On Hold' },
    ];

    for (const { status, label } of statuses) {
      const { unmount } = render(
        <ApplicantInfoShareCard
          application={{
            ...mockApplication,
            status,
            application_type: 'reactivation_full',
            nickname: '',
            confirmed_role: null,
            personal_details: {
              occupation: '',
              company_name: null,
              wedding_anniversary: null,
            },
            emergency_contact: {
              name: '',
              phone: '',
              relation: '',
            },
            spiritual_background: {
              ccf_member_since: '',
              other_ministries: null,
              glc1_status: 'None',
              glc2_status: 'None',
            },
            dgroup_info: {
              ...mockApplication.dgroup_info,
              member_since: '',
              leader_name: '',
              leader_email: '',
              leader_phone: '',
            },
            dgroup_approval_id: null,
            dgroup_approval_status: null,
            service_commitments: {},
            vmt_registered: true,
            ccf_vmt_id: null,
            created_at: 'invalid-date',
          }}
          transactions={[]}
          sections={{
            emergencyContact: true,
            pipelineProgress: true,
            surveySummary: false,
          }}
        />,
      );

      expect(screen.getByText(label)).toBeInTheDocument();
      expect(screen.getByText('Reactivation · Full')).toBeInTheDocument();
      expect(screen.getByText('Pending Leader Review')).toBeInTheDocument();
      expect(screen.getByText('In Progress')).toBeInTheDocument();
      expect(screen.getByText('Registered')).toBeInTheDocument();
      unmount();
    }
  });
});
