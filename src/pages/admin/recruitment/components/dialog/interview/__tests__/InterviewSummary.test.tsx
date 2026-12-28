import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import {
  DEFAULT_INTERVIEW_TEMPLATE,
  type RecruitmentApplication,
  type RecruitmentInterviewSheet,
  type RecruitmentPipelineTransaction,
} from '@/lib/domain/recruitment';
import { CompleteStepConfirmDialog } from '@/pages/admin/recruitment/components/dialog/CompleteStepConfirmDialog';

import { InterviewSummaryCard } from '../InterviewSummaryCard';
import { InterviewSummaryView } from '../InterviewSummaryView';

function createMockApplication(
  overrides: Partial<RecruitmentApplication> = {},
): RecruitmentApplication {
  return {
    id: '33333333-3333-4333-8333-333333333333',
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
    life_stage: 'Single',
    avatar_object_key: null,
    desired_role: 'Prayer Coach',
    confirmed_role: null,
    personal_details: {
      wedding_anniversary: null,
      occupation: 'Software Engineer',
      company_name: 'Acme',
    },
    emergency_contact: {
      name: 'John Doe',
      phone: '09179999999',
      relation: 'Brother',
    },
    application_history: {
      is_first_time_applicant: true,
      previous_application_notes: null,
    },
    spiritual_background: {
      ccf_member_since: '2021-01',
      other_ministries: null,
      glc1_status: 'Completed',
      glc2_status: 'None',
    },
    dgroup_info: {
      is_constant_attendee: true,
      member_since: '2022-01',
      leader_name: 'Leader Anna',
      leader_email: 'anna@example.com',
      leader_phone: '09170000000',
      is_dgroup_leader: false,
      leader_since: null,
      dgroup_member_count: null,
    },
    applicant_attested_at: '2026-12-01T00:00:00Z',
    survey_answers: {},
    survey_score: 19,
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
    ...overrides,
  };
}

const mockTransactions: RecruitmentPipelineTransaction[] = [
  {
    id: 'tx-1',
    application_id: '33333333-3333-4333-8333-333333333333',
    step_number: 2,
    step_key: 'interview',
    attempt_number: 1,
    transaction_type: 'scheduled',
    status: 'scheduled',
    scheduled_at: '2026-12-28T01:45:00Z',
    completed_at: null,
    assigned_reviewer_id: 'rev-1',
    assigned_reviewer_name: 'Coach Maria',
    notes: null,
    applicant_visible_notes: null,
    from_step: 2,
    to_step: 2,
    rubric_data: {},
    created_by_user_id: null,
    created_at: '2026-12-27T00:00:00Z',
  },
];

describe('InterviewSummaryCard', () => {
  it('renders Not Started, Draft, and Submitted states and triggers open callback', async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();

    const { rerender } = render(
      <InterviewSummaryCard interviewSheets={[]} onOpenInterviewTab={onOpen} />,
    );
    expect(screen.getByText('Not Started')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Open Interview Form/i }));
    expect(onOpen).toHaveBeenCalledTimes(1);

    const draftSheet: RecruitmentInterviewSheet = {
      id: 'sheet-d',
      application_id: '33333333-3333-4333-8333-333333333333',
      attempt_number: 1,
      status: 'draft',
      interviewer_user_id: null,
      interviewer_name: 'Test Coach',
      interview_date: null,
      checklist_responses: { glc1_completed: { answer: 'yes', remarks: '' } },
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

    rerender(<InterviewSummaryCard interviewSheets={[draftSheet]} onOpenInterviewTab={onOpen} />);
    expect(screen.getByText('Draft')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Review Interview Form/i })).toBeInTheDocument();

    rerender(
      <InterviewSummaryCard
        interviewSheets={[
          {
            ...draftSheet,
            interviewer_name: '',
            status: 'submitted',
            recommendation: 'recommended',
            template_snapshot: DEFAULT_INTERVIEW_TEMPLATE,
          },
        ]}
        onOpenInterviewTab={onOpen}
      />,
    );
    expect(screen.getByText('Submitted')).toBeInTheDocument();
    expect(screen.getByText('Recommended')).toBeInTheDocument();
  });
});

describe('InterviewSummaryView', () => {
  it('renders empty state and populated read-only summary with checklist and question notes', async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <MemoryRouter>
        <InterviewSummaryView
          application={createMockApplication()}
          transactions={mockTransactions}
          interviewSheets={[]}
          canEdit={true}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText('No interview evaluation recorded yet')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Start Interview/i })).toBeInTheDocument();

    const submittedSheet: RecruitmentInterviewSheet = {
      id: 'sheet-summary',
      application_id: '33333333-3333-4333-8333-333333333333',
      attempt_number: 1,
      status: 'submitted',
      interviewer_user_id: null,
      interviewer_name: 'Test Coach',
      interview_date: '2026-12-28T01:45:00Z',
      checklist_responses: {
        glc1_completed: { answer: 'yes', remarks: 'Verified cert' },
        ccf_seminars: { answer: 'no', remarks: '' },
      },
      question_responses: {
        gospel_sharing_demo: {
          notes: 'Shared clearly',
          selected_methods: ['Best Decision Tract'],
        },
      },
      show_role_specific_sections: false,
      recommendation: 'recommended',
      overall_remarks: 'Ready for orientation',
      submitted_at: '2026-12-28T02:00:00Z',
      submitted_by: null,
      created_at: '2026-12-28T01:00:00Z',
      updated_at: '2026-12-28T02:00:00Z',
      updated_by: null,
    };

    rerender(
      <MemoryRouter>
        <InterviewSummaryView
          application={createMockApplication()}
          transactions={[
            ...mockTransactions,
            { ...mockTransactions[0], id: 'tx-2', attempt_number: 2 },
          ]}
          interviewSheets={[
            submittedSheet,
            { ...submittedSheet, id: 'sheet-2', attempt_number: 2, status: 'draft' },
          ]}
          canEdit={false}
        />
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('button', { name: 'Attempt #2' }));
    expect(screen.getByText('Draft Saved')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Attempt #1' }));
    expect(screen.getByText('Ready for orientation')).toBeInTheDocument();
    expect(screen.getByText('Remarks: Verified cert')).toBeInTheDocument();
    expect(screen.getByText('Best Decision Tract')).toBeInTheDocument();
    expect(screen.getByText('Shared clearly')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Open Interview Page/i }));
  });
});

describe('CompleteStepConfirmDialog Step 2 interview status', () => {
  const baseProps = {
    isOpen: true,
    onClose: vi.fn(),
    onConfirm: vi.fn(),
    isPending: false,
    applicant: { name: 'Test Applicant', email: 'test@example.com' },
    stepNumber: 2,
    currentStepTitle: 'Interview',
    nextStepTitle: 'Orientation',
  };

  it('shows soft warning when no interview form or draft exists, and shows submitted badge when finalized', () => {
    const queryClient = new QueryClient();
    const { rerender } = render(
      <QueryClientProvider client={queryClient}>
        <CompleteStepConfirmDialog {...baseProps} latestInterviewSheet={null} />
      </QueryClientProvider>,
    );
    expect(screen.getByText('No submitted Interview Form on file')).toBeInTheDocument();

    const draftSheet: RecruitmentInterviewSheet = {
      id: 'sheet-1',
      application_id: '33333333-3333-4333-8333-333333333333',
      attempt_number: 1,
      status: 'draft',
      interviewer_user_id: null,
      interviewer_name: 'Test Coach',
      interview_date: null,
      checklist_responses: {},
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

    rerender(
      <QueryClientProvider client={queryClient}>
        <CompleteStepConfirmDialog {...baseProps} latestInterviewSheet={draftSheet} />
      </QueryClientProvider>,
    );
    expect(screen.getByText('Interview Form is still a draft')).toBeInTheDocument();

    rerender(
      <QueryClientProvider client={queryClient}>
        <CompleteStepConfirmDialog
          {...baseProps}
          latestInterviewSheet={{
            ...draftSheet,
            status: 'submitted',
            recommendation: 'recommended',
          }}
        />
      </QueryClientProvider>,
    );
    expect(screen.getByText('Submitted')).toBeInTheDocument();
    expect(screen.getByText('Recommended')).toBeInTheDocument();
  });
});
