import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type {
  RecruitmentApplication,
  RecruitmentPipelineTransaction,
} from '@/lib/domain/recruitment';

import { StepCoachingSessionPanel } from '../StepCoachingSessionPanel';

const baseApplication: RecruitmentApplication = {
  id: 'app-coach-1',
  auth_user_id: null,
  email: 'test.applicant@example.com',
  first_name: 'Test',
  middle_name: null,
  last_name: 'Test Applicant',
  full_name: 'Test Applicant',
  nickname: 'Test',
  phone: '09171234567',
  date_of_birth: '1995-01-01',
  gender: 'Male',
  life_stage: 'Single',
  avatar_object_key: null,
  desired_role: 'Prayer Coach',
  confirmed_role: 'Prayer Coach',
  personal_details: { occupation: 'Engineer' },
  emergency_contact: { name: 'Test Contact', phone: '09170000000', relation: 'Sibling' },
  application_history: { is_first_time_applicant: true },
  spiritual_background: {
    ccf_member_since: '2022 Jan',
    glc1_status: 'Completed',
    glc2_status: 'None',
  },
  dgroup_info: {
    is_constant_attendee: true,
    member_since: '2022 Jan',
    leader_name: 'Test Leader',
    leader_email: 'leader@example.com',
    leader_phone: '09171111111',
    is_dgroup_leader: false,
  },
  applicant_attested_at: '2026-12-01T00:00:00Z',
  survey_answers: {},
  survey_score: 20,
  survey_total: 20,
  current_step: 2,
  status: 'active',
  dgroup_approval_id: 'appr-1',
  dgroup_approval_status: 'approved',
  vmt_registered: false,
  ccf_vmt_id: null,
  ccf_vmt_date: null,
  vmt_registered_at: null,
  vmt_verified_by: null,
  service_commitments: {},
  assigned_rfid_member_id: null,
  application_type: 'new',
  reactivating_user_id: null,
  source_member_role: null,
  promoted_user_id: null,
  deployed_at: null,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
};

const scheduledTx: RecruitmentPipelineTransaction = {
  id: 'tx-1',
  application_id: 'app-coach-1',
  step_number: 2,
  step_key: 'interview',
  attempt_number: 2,
  transaction_type: 'scheduled',
  from_step: 1,
  to_step: 2,
  status: 'scheduled',
  assigned_reviewer_id: 'rev-1',
  assigned_reviewer_name: 'Test Reviewer',
  scheduled_at: '2026-12-20T09:00:00+08:00',
  completed_at: null,
  rubric_data: {},
  notes: null,
  applicant_visible_notes: null,
  created_by_user_id: 'admin-1',
  created_at: '2026-12-10T00:00:00Z',
};

const previousTx: RecruitmentPipelineTransaction = {
  ...scheduledTx,
  id: 'tx-0',
  attempt_number: 1,
  status: 'completed',
  created_at: '2026-12-05T00:00:00Z',
};

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe('StepCoachingSessionPanel', () => {
  it('locks Confirmed Ministry Role to Prayer Coach for role_upgrade applications', () => {
    renderWithQuery(
      <StepCoachingSessionPanel
        stepNumber={2}
        application={{
          ...baseApplication,
          application_type: 'role_upgrade',
          source_member_role: 'Usher',
        }}
        transactions={[scheduledTx, previousTx]}
        stepNotes={[]}
        isCompletedStep={false}
        isFutureStep={false}
        isDGroupEndorsed
        isPending={false}
        onJumpToActive={vi.fn()}
        onRequestSchedule={vi.fn()}
        onRequestComplete={vi.fn()}
      />,
    );

    expect(
      screen.getByText('Locked to Prayer Coach for dual-role upgrade applications.'),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText(/Confirmed Ministry Role/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'View Past Attempts (1)' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    fireEvent.click(screen.getByRole('button', { name: 'Open Notes (0)' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  });

  it('allows changing Confirmed Ministry Role on regular Step 2 interviews, completed view, and Step 3 badge', () => {
    const { rerender } = renderWithQuery(
      <StepCoachingSessionPanel
        stepNumber={2}
        application={baseApplication}
        transactions={[scheduledTx]}
        stepNotes={[]}
        isCompletedStep={false}
        isFutureStep={false}
        isDGroupEndorsed
        isPending={false}
        onJumpToActive={vi.fn()}
        onRequestSchedule={vi.fn()}
        onRequestComplete={vi.fn()}
      />,
    );

    expect(
      screen.queryByText('Locked to Prayer Coach for dual-role upgrade applications.'),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Prayer Coach' }));
    fireEvent.click(screen.getByRole('option', { name: 'Usher' }));

    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <StepCoachingSessionPanel
          stepNumber={2}
          application={baseApplication}
          transactions={[{ ...scheduledTx, status: 'completed' }]}
          stepNotes={[]}
          isCompletedStep={true}
          isFutureStep={false}
          isDGroupEndorsed
          isPending={false}
          onJumpToActive={vi.fn()}
          onRequestSchedule={vi.fn()}
          onRequestComplete={vi.fn()}
        />
      </QueryClientProvider>,
    );

    expect(screen.getByText('Assigned To')).toBeInTheDocument();

    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <StepCoachingSessionPanel
          stepNumber={3}
          application={{ ...baseApplication, current_step: 3 }}
          transactions={[]}
          stepNotes={[]}
          isCompletedStep={false}
          isFutureStep={false}
          isDGroupEndorsed
          isPending={false}
          onJumpToActive={vi.fn()}
          onRequestSchedule={vi.fn()}
          onRequestComplete={vi.fn()}
        />
      </QueryClientProvider>,
    );

    expect(screen.getByText('Final Ministry Role:')).toBeInTheDocument();
  });
});
