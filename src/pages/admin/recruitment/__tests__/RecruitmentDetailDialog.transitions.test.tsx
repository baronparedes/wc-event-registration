import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type {
  RecruitmentApplication,
  RecruitmentPipelineTransaction,
} from '@/lib/domain/recruitment';

import { RecruitmentApplicantDetailDialog } from '../components/dialog/RecruitmentApplicantDetailDialog';
import {
  createMockDetailQueryValue,
  createUnusedUploadMutation,
  getMockReviewerUserByIdResult,
  mockAdminAuthResult,
  mockApplication,
  mockApproverUsersResult,
  mockRecruitmentSettingsResult,
  mockReviewerUsersResult,
  renderDialog,
} from './recruitmentDetailDialogTestUtils';

const {
  mockDetailQuery,
  mockUpdateStageMutate,
  mockDeployApplicantMutate,
  mockAddRecruiterNoteMutate,
  mockNavigate,
} = vi.hoisted(() => ({
  mockDetailQuery: vi.fn(),
  mockUpdateStageMutate: vi.fn(),
  mockDeployApplicantMutate: vi.fn(),
  mockAddRecruiterNoteMutate: vi.fn(),
  mockNavigate: vi.fn(),
}));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<Record<string, unknown>>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock('@/hooks/domain/recruitment', () => ({
  useAdminRecruitmentApplicationDetailQuery: () => mockDetailQuery(),
  useUpdateRecruitmentStageMutation: () => ({
    mutate: mockUpdateStageMutate,
    mutateAsync: mockUpdateStageMutate,
    isPending: false,
  }),
  useAddRecruiterNoteMutation: () => ({
    mutate: mockAddRecruiterNoteMutate,
    isPending: false,
  }),
  useDeployRecruitmentApplicantMutation: () => ({
    mutate: mockDeployApplicantMutate,
    isPending: false,
  }),
  useUploadRecruitmentAvatarMutation: () => createUnusedUploadMutation(),
  useRecruitmentSettingsQuery: () => mockRecruitmentSettingsResult,
  useReviewerUsersQuery: () => mockReviewerUsersResult,
  useReviewerUserByIdQuery: (id?: string) => getMockReviewerUserByIdResult(id),
}));

vi.mock('@/hooks/domain/auth', () => ({
  useAdminAuthQuery: () => mockAdminAuthResult,
  useApproverUsersQuery: () => mockApproverUsersResult,
}));

describe('RecruitmentDetailDialog - Step Repeats & Return Transitions', () => {
  const onClose = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    mockDetailQuery.mockReturnValue(createMockDetailQueryValue());
  });

  it('displays previous interview attempts intact when an interview is repeated', async () => {
    const user = userEvent.setup();
    const mockStep2Attempt1Tx: RecruitmentPipelineTransaction = {
      id: 'tx-step2-att1',
      application_id: 'app-123',
      step_number: 2,
      step_key: 'interview',
      attempt_number: 1,
      transaction_type: 'repeated_step',
      from_step: 2,
      to_step: 2,
      status: 'completed',
      assigned_reviewer_id: 'user-pastor',
      assigned_reviewer_name: 'Test Pastor Dave',
      scheduled_at: '2026-11-02T10:00:00+08:00',
      completed_at: '2026-11-02T11:00:00+08:00',
      rubric_data: {},
      notes:
        'Initial interview: Candidate requested more time to discuss availability with family.',
      applicant_visible_notes: 'Follow-up interview scheduled for next week.',
      created_by_user_id: 'user-pastor',
      created_at: '2026-11-02T11:00:00+08:00',
    };

    const mockStep2Attempt2Tx: RecruitmentPipelineTransaction = {
      id: 'tx-step2-att2',
      application_id: 'app-123',
      step_number: 2,
      step_key: 'interview',
      attempt_number: 2,
      transaction_type: 'scheduled',
      from_step: 2,
      to_step: 2,
      status: 'scheduled',
      assigned_reviewer_id: 'user-coach',
      assigned_reviewer_name: 'Test Elder Mark',
      scheduled_at: '2026-11-09T10:00:00+08:00',
      completed_at: null,
      rubric_data: {},
      notes: null,
      applicant_visible_notes: null,
      created_by_user_id: 'user-coach',
      created_at: '2026-11-03T10:00:00+08:00',
    };

    const activeStep2Application = {
      ...mockApplication,
      current_step: 2 as const,
    };

    mockDetailQuery.mockReturnValue(
      createMockDetailQueryValue({
        application: activeStep2Application,
        transactions: [mockStep2Attempt1Tx, mockStep2Attempt2Tx],
        isError: false,
      }),
    );

    renderDialog(
      <RecruitmentApplicantDetailDialog
        application={activeStep2Application}
        isOpen={true}
        onClose={onClose}
      />,
    );

    // Verify Past Attempts chip is displayed
    const viewPastAttemptsBtn = screen.getByRole('button', {
      name: /past attempts \(1\)/i,
    });
    expect(viewPastAttemptsBtn).toBeInTheDocument();

    // Click to open attempts history dialog
    await user.click(viewPastAttemptsBtn);

    // Verify dialog content contains Attempt #1 data intact
    expect(screen.getByText('Previous Interview Attempts (1)')).toBeInTheDocument();
    expect(screen.getByText('Recorded History Intact')).toBeInTheDocument();
    expect(
      screen.getAllByText(
        'Initial interview: Candidate requested more time to discuss availability with family.',
      ).length,
    ).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Test Pastor Dave').length).toBeGreaterThanOrEqual(1);

    // Close dialog
    const attemptsDialog = screen.getByRole('dialog', { name: /previous interview attempts/i });
    const closeDialogBtn = within(attemptsDialog).getByRole('button', { name: /^close$/i });
    await user.click(closeDialogBtn);

    // Verify current session indicates Attempt #2
    expect(screen.getByText('Attempt #2')).toBeInTheDocument();

    // Verify Repeat Interview button is rendered on Step 2
    const repeatButton = screen.getByRole('button', {
      name: /needs another interview \(repeat step 2\)/i,
    });
    expect(repeatButton).toBeInTheDocument();
  });

  it('triggers return_to_interview when returning candidate from Step 3 to Step 2', async () => {
    const user = userEvent.setup();
    const localOnClose = vi.fn();

    const activeStep3Application: RecruitmentApplication = {
      ...mockApplication,
      current_step: 3,
    };

    const mockStep3Tx: RecruitmentPipelineTransaction = {
      id: 'tx-sched-3',
      application_id: mockApplication.id,
      step_number: 3,
      step_key: 'orientation',
      from_step: 2,
      to_step: 3,
      transaction_type: 'scheduled',
      status: 'scheduled',
      attempt_number: 1,
      assigned_reviewer_id: 'user-oic-1',
      assigned_reviewer_name: 'Test Paul Apostle (Test OIC Paul)',
      scheduled_at: '2026-11-08T09:00:00+08:00',
      completed_at: null,
      rubric_data: {},
      notes: 'Initial orientation scheduled.',
      applicant_visible_notes: null,
      created_by_user_id: 'user-1',
      created_at: '2026-11-03T10:00:00+08:00',
    };

    mockDetailQuery.mockReturnValue(
      createMockDetailQueryValue({
        application: activeStep3Application,
        transactions: [mockStep3Tx],
        isError: false,
      }),
    );

    renderDialog(
      <RecruitmentApplicantDetailDialog
        application={activeStep3Application}
        isOpen={true}
        onClose={localOnClose}
      />,
    );

    // Step 3 should display "Needs Another Interview (Return to Step 2)" button
    const returnButton = screen.getByRole('button', {
      name: /needs another interview \(return to step 2\)/i,
    });
    expect(returnButton).toBeInTheDocument();

    await user.click(returnButton);

    // Verify confirmation dialog opens directly with details before submitting mutation
    expect(screen.getByText('Confirm Return to Interview Schedule')).toBeInTheDocument();
    const confirmButton = screen.getByRole('button', {
      name: /confirm & return to interview/i,
    });
    await user.click(confirmButton);

    expect(mockUpdateStageMutate).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'return_to_interview',
        step_number: 3,
        status: 'scheduled',
      }),
      expect.any(Object),
    );
  });

  it('triggers return_to_observation when returning candidate from Step 5 to Step 4', async () => {
    const user = userEvent.setup();
    const localOnClose = vi.fn();

    const activeStep5Application: RecruitmentApplication = {
      ...mockApplication,
      current_step: 5,
    };

    const mockStep5Tx: RecruitmentPipelineTransaction = {
      id: 'tx-eval-5',
      application_id: mockApplication.id,
      step_number: 5,
      step_key: 'evaluation',
      attempt_number: 1,
      transaction_type: 'scheduled',
      status: 'scheduled',
      from_step: 4,
      to_step: 5,
      scheduled_at: '2026-11-22T10:00:00+08:00',
      assigned_reviewer_id: 'user-lead-1',
      assigned_reviewer_name: 'Test Lead Usher',
      completed_at: null,
      rubric_data: {},
      notes: 'Initial evaluation scheduled.',
      applicant_visible_notes: null,
      created_by_user_id: 'user-1',
      created_at: '2026-11-15T10:00:00+08:00',
    };

    mockDetailQuery.mockReturnValue(
      createMockDetailQueryValue({
        application: activeStep5Application,
        transactions: [mockStep5Tx],
        dgroup_endorsement: {
          approval_id: 'appr-1',
          status: 'approved',
          attestation_answers: { q1: true },
        },
        isError: false,
      }),
    );

    renderDialog(
      <RecruitmentApplicantDetailDialog
        application={activeStep5Application}
        isOpen={true}
        onClose={localOnClose}
      />,
    );

    // Step 5 should display "Needs Another Observation (Return to Step 4)" button
    const returnButton = screen.getByRole('button', {
      name: /needs another observation \(return to step 4\)/i,
    });
    expect(returnButton).toBeInTheDocument();

    await user.click(returnButton);

    // Verify confirmation dialog opens directly with details before submitting mutation
    expect(screen.getByText('Confirm Return to Observation Schedule')).toBeInTheDocument();
    const confirmButton = screen.getByRole('button', {
      name: /confirm & return to observation/i,
    });
    await user.click(confirmButton);

    expect(mockUpdateStageMutate).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'return_to_observation',
        step_number: 5,
      }),
      expect.any(Object),
    );
  });

  it('allows returning to Step 4 directly when viewing completed Step 4 while candidate is on Step 5', async () => {
    const user = userEvent.setup();
    const localOnClose = vi.fn();

    const activeStep5Application: RecruitmentApplication = {
      ...mockApplication,
      current_step: 5,
    };

    const mockStep4Tx: RecruitmentPipelineTransaction = {
      id: 'tx-obs-4',
      application_id: mockApplication.id,
      step_number: 4,
      step_key: 'observation',
      attempt_number: 1,
      transaction_type: 'completed',
      status: 'completed',
      from_step: 3,
      to_step: 4,
      scheduled_at: '2026-11-15T10:00:00+08:00',
      assigned_reviewer_id: 'user-lead-1',
      assigned_reviewer_name: 'Test Lead Usher',
      completed_at: '2026-11-15T12:00:00+08:00',
      rubric_data: {},
      notes: 'Initial observation completed.',
      applicant_visible_notes: null,
      created_by_user_id: 'user-1',
      created_at: '2026-11-08T10:00:00+08:00',
    };

    mockDetailQuery.mockReturnValue(
      createMockDetailQueryValue({
        application: activeStep5Application,
        transactions: [mockStep4Tx],
        isError: false,
      }),
    );

    renderDialog(
      <RecruitmentApplicantDetailDialog
        application={activeStep5Application}
        isOpen={true}
        onClose={localOnClose}
      />,
    );

    // Navigate to Step 4 in stepper
    const step4Tab = screen.getByRole('tab', { name: /observation/i });
    await user.click(step4Tab);

    // Verify Return to Step 4 banner and button are rendered
    expect(screen.getByText('Return Candidate to Step 4 (Observation)')).toBeInTheDocument();
    const returnToStep4Btn = screen.getByRole('button', { name: 'Return to Step 4' });
    await user.click(returnToStep4Btn);

    // Verify confirmation dialog opens
    expect(screen.getByText('Confirm Return to Observation Schedule')).toBeInTheDocument();
    const confirmButton = screen.getByRole('button', {
      name: /confirm & return to observation/i,
    });
    await user.click(confirmButton);

    expect(mockUpdateStageMutate).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'return_to_observation',
        step_number: 4,
      }),
      expect.any(Object),
    );
  });

  it('triggers repeat_step when clicking Needs Another Observation on Step 4', async () => {
    const user = userEvent.setup();
    const localOnClose = vi.fn();

    const activeStep4Application: RecruitmentApplication = {
      ...mockApplication,
      current_step: 4,
    };

    const mockStep4Tx: RecruitmentPipelineTransaction = {
      id: 'tx-obs-4',
      application_id: mockApplication.id,
      step_number: 4,
      step_key: 'observation',
      attempt_number: 1,
      transaction_type: 'scheduled',
      status: 'scheduled',
      from_step: 3,
      to_step: 4,
      scheduled_at: '2026-11-15T09:00:00+08:00',
      assigned_reviewer_id: 'user-oic-1',
      assigned_reviewer_name: 'Test Paul Apostle (Test OIC Paul)',
      completed_at: null,
      rubric_data: {},
      notes: 'First observation session scheduled.',
      applicant_visible_notes: null,
      created_by_user_id: 'user-1',
      created_at: '2026-11-08T10:00:00+08:00',
    };

    mockDetailQuery.mockReturnValue(
      createMockDetailQueryValue({
        application: activeStep4Application,
        transactions: [mockStep4Tx],
        dgroup_endorsement: {
          approval_id: 'appr-1',
          status: 'approved',
          attestation_answers: { q1: true },
        },
        isError: false,
      }),
    );

    renderDialog(
      <RecruitmentApplicantDetailDialog
        application={activeStep4Application}
        isOpen={true}
        onClose={localOnClose}
      />,
    );

    const repeatStepBtn = screen.getByRole('button', {
      name: /needs another observation \(repeat step 4\)/i,
    });
    expect(repeatStepBtn).toBeInTheDocument();

    await user.click(repeatStepBtn);

    // Verify confirmation modal opens with Re-Observation schedule details
    expect(screen.getByText('Confirm Re-Observation Schedule')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Select the date and reviewer for the new attempt while preserving pipeline history.',
      ),
    ).toBeInTheDocument();

    const confirmBtn = screen.getByRole('button', { name: /confirm & schedule re-observation/i });
    await user.click(confirmBtn);

    expect(mockUpdateStageMutate).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'repeat_step',
        step_number: 4,
        status: 'scheduled',
      }),
      expect.any(Object),
    );
  });
});
