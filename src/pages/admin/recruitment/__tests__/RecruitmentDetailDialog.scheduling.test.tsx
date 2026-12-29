import { fireEvent, screen, within } from '@testing-library/react';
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
  mockTransaction,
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

describe('RecruitmentDetailDialog - Session Scheduling & Completion', () => {
  const onClose = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    mockDetailQuery.mockReturnValue(createMockDetailQueryValue());
  });

  it('requires all step details before enabling Complete Step button', () => {
    mockDetailQuery.mockReturnValue(
      createMockDetailQueryValue({
        application: { ...mockApplication, current_step: 2 },
        // Step 2 has no transaction yet (empty reviewer, date, notes)
        transactions: [],
      }),
    );
    renderDialog(
      <RecruitmentApplicantDetailDialog
        application={{ ...mockApplication, current_step: 2 }}
        isOpen={true}
        onClose={onClose}
      />,
    );

    // Verify required notice is displayed and Stage Outcome is hidden
    expect(screen.getByText(/Required before completing Step 2/i)).toBeInTheDocument();
    expect(screen.getByText('Session must be scheduled first')).toBeInTheDocument();
    expect(screen.getAllByText('Assigned To').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Session Date & Time').length).toBeGreaterThan(0);
    expect(screen.getByText('Not yet scheduled')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /schedule session/i })).toBeEnabled();

    // Stage Outcome (Complete Step button) is hidden while required details are missing
    expect(screen.queryByText(/stage outcome/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /complete step 2/i })).not.toBeInTheDocument();

    // Jump to missing field focuses the Schedule Session button
    fireEvent.click(screen.getByRole('button', { name: /jump to missing field/i }));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /schedule session/i }));
  });

  it('keeps Complete Step button disabled if scheduling sub-modal is cancelled before saving', async () => {
    const user = userEvent.setup();
    const localOnClose = vi.fn();

    mockDetailQuery.mockReturnValue(
      createMockDetailQueryValue({
        application: { ...mockApplication, current_step: 2 },
        // Step 2 has no transaction scheduled yet
        transactions: [],
        step_notes: [
          {
            id: 'note-1',
            application_id: mockApplication.id,
            step_number: 2,
            author_user_id: 'user-1',
            author_name: 'Lead Reviewer',
            notes: 'Feedback recorded',
            created_at: '2026-11-01T10:00:00+08:00',
          },
        ],
      }),
    );

    renderDialog(
      <RecruitmentApplicantDetailDialog
        application={{ ...mockApplication, current_step: 2 }}
        isOpen={true}
        onClose={localOnClose}
      />,
    );

    // Open Schedule Session sub-modal
    await user.click(screen.getByRole('button', { name: /schedule session/i }));
    expect(screen.getByText('Confirm Session Schedule')).toBeInTheDocument();

    // Pick reviewer inside sub-modal
    const reviewerSearchInput = screen.getByPlaceholderText(/search coach|search user/i);
    await user.click(reviewerSearchInput);
    await user.click(screen.getByText('Test Lead Usher'));

    // Pick Sunday date & time inside sub-modal
    const dateTrigger = screen.getByRole('button', { name: /select sunday date & time/i });
    await user.click(dateTrigger);
    const popover = screen.getByRole('dialog', { name: /select sunday session date/i });
    const sundayBtn = within(popover)
      .getAllByRole('button', { name: /Sunday,/i })
      .find((btn) => !(btn as HTMLButtonElement).disabled);
    expect(sundayBtn).toBeDefined();
    await user.click(sundayBtn!);
    await user.click(within(popover).getByRole('button', { name: 'Done' }));

    // Cancel without saving
    await user.click(screen.getByRole('button', { name: /^cancel$/i }));

    // Session is NOT saved yet, so Stage Outcome remains hidden
    expect(screen.getByText('Session must be scheduled first')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /complete step 2/i })).not.toBeInTheDocument();
  });

  it('allows scheduling session with date/time and blank coach via sub-modal', async () => {
    const user = userEvent.setup();
    const localOnClose = vi.fn();

    mockDetailQuery.mockReturnValue(
      createMockDetailQueryValue({
        application: { ...mockApplication, current_step: 2 },
        transactions: [],
        step_notes: [],
        isError: false,
      }),
    );

    renderDialog(
      <RecruitmentApplicantDetailDialog
        application={{ ...mockApplication, current_step: 2 }}
        isOpen={true}
        onClose={localOnClose}
      />,
    );

    // Open Schedule Session sub-modal
    await user.click(screen.getByRole('button', { name: /schedule session/i }));
    expect(screen.getByText('Confirm Session Schedule')).toBeInTheDocument();

    // Confirm button should be disabled when date is not set
    const confirmBtn = screen.getByRole('button', { name: /confirm & schedule/i });
    expect(confirmBtn).toBeDisabled();

    // Select Sunday date & time inside sub-modal (leaving coach blank)
    const dateTrigger = screen.getByRole('button', { name: /select sunday date & time/i });
    await user.click(dateTrigger);
    const popover = screen.getByRole('dialog', { name: /select sunday session date/i });
    const sundayBtn = within(popover)
      .getAllByRole('button', { name: /Sunday,/i })
      .find((btn) => !(btn as HTMLButtonElement).disabled);
    expect(sundayBtn).toBeDefined();
    await user.click(sundayBtn!);
    await user.click(within(popover).getByRole('button', { name: 'Done' }));

    // Now Confirm & Schedule button is enabled even though reviewer is blank!
    expect(confirmBtn).toBeEnabled();
    await user.click(confirmBtn);

    expect(mockUpdateStageMutate).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'update_stage',
        status: 'scheduled',
        step_number: 2,
        assigned_reviewer_id: null,
        assigned_reviewer_name: null,
      }),
      expect.any(Object),
    );
  });

  it('displays unassigned badge on scheduled session and allows assigning coach via Update Schedule sub-modal', async () => {
    const user = userEvent.setup();
    const localOnClose = vi.fn();

    const scheduledUnassignedTx: RecruitmentPipelineTransaction = {
      ...mockTransaction,
      id: 'tx-scheduled-unassigned',
      step_number: 2,
      status: 'scheduled',
      transaction_type: 'scheduled',
      scheduled_at: '2026-11-08T09:00:00+08:00',
      assigned_reviewer_id: null,
      assigned_reviewer_name: null,
    };

    mockDetailQuery.mockReturnValue(
      createMockDetailQueryValue({
        application: { ...mockApplication, current_step: 2 },
        transactions: [scheduledUnassignedTx],
        step_notes: [],
        isError: false,
      }),
    );

    renderDialog(
      <RecruitmentApplicantDetailDialog
        application={{ ...mockApplication, current_step: 2 }}
        isOpen={true}
        onClose={localOnClose}
      />,
    );

    // Notice should show unassigned badge
    expect(screen.getAllByText(/Unassigned \(Assign on service day\)/i).length).toBeGreaterThan(0);

    // Stage Outcome is hidden because coach is still unassigned
    expect(screen.queryByRole('button', { name: /complete step 2/i })).not.toBeInTheDocument();
    expect(screen.getByText(/Required before completing Step 2/i)).toBeInTheDocument();
    expect(screen.getAllByText('Assigned To').length).toBeGreaterThan(0);

    // Open Update Schedule sub-modal and assign a coach on service day
    await user.click(screen.getByRole('button', { name: /update schedule/i }));
    const reviewerSearchInput = screen.getByPlaceholderText(/search coach|search user/i);
    await user.click(reviewerSearchInput);
    await user.click(screen.getByText('Test Lead Usher'));

    await user.click(screen.getByRole('button', { name: /confirm & reschedule/i }));

    expect(mockUpdateStageMutate).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'update_stage',
        status: 'scheduled',
        step_number: 2,
        assigned_reviewer_id: 'user-1',
        assigned_reviewer_name: 'Test Lead Usher',
      }),
      expect.any(Object),
    );
  });

  it('opens confirmation modal before completing step and submits upon confirmation', async () => {
    const user = userEvent.setup();
    const localOnClose = vi.fn();

    const readyStep2Tx: RecruitmentPipelineTransaction = {
      ...mockTransaction,
      step_number: 2,
      step_key: 'interview',
      from_step: 1,
      to_step: 2,
      assigned_reviewer_id: 'user-oic-1',
      assigned_reviewer_name: 'Test Paul Apostle (Test OIC Paul)',
      scheduled_at: '2026-11-08T09:00:00+08:00',
      notes: 'Completed evaluation with positive notes.',
    };

    mockDetailQuery.mockReturnValue(
      createMockDetailQueryValue({
        application: { ...mockApplication, current_step: 2 },
        transactions: [readyStep2Tx],
        isError: false,
      }),
    );

    renderDialog(
      <RecruitmentApplicantDetailDialog
        application={{ ...mockApplication, current_step: 2 }}
        isOpen={true}
        onClose={localOnClose}
      />,
    );

    const completeBtn = screen.getByRole('button', { name: /complete step 2/i });
    expect(completeBtn).toBeEnabled();

    await user.click(completeBtn);

    // Verify confirmation modal appears
    expect(screen.getByText('Confirm Step 2 Completion')).toBeInTheDocument();
    expect(screen.getAllByText('Interview').length).toBeGreaterThan(0);
    expect(screen.getByText('Next: Step 3')).toBeInTheDocument();

    const commentInput = screen.getByLabelText(/completion notes \/ feedback/i);
    await user.type(commentInput, 'Passed interview evaluation');

    const confirmCompleteBtn = screen.getByRole('button', { name: /confirm & complete step 2/i });
    await user.click(confirmCompleteBtn);

    expect(mockUpdateStageMutate).toHaveBeenCalledWith(
      expect.objectContaining({
        step_number: 2,
        status: 'completed',
        notes: 'Passed interview evaluation',
      }),
      expect.any(Object),
    );
  });

  it('allows cancelling a scheduled session, requiring a cancellation reason and submitting cancel_schedule action', async () => {
    const user = userEvent.setup();
    const readyStep2Tx: RecruitmentPipelineTransaction = {
      ...mockTransaction,
      id: 'tx-ready-step-2',
      step_number: 2,
      status: 'scheduled',
      transaction_type: 'scheduled',
      scheduled_at: '2026-11-08T09:00:00+08:00',
      assigned_reviewer_id: 'rev-1',
      assigned_reviewer_name: 'Aaron Atienza (Aey)',
    };

    mockDetailQuery.mockReturnValue(
      createMockDetailQueryValue({
        application: { ...mockApplication, current_step: 2 },
        transactions: [readyStep2Tx],
        isError: false,
      }),
    );

    renderDialog(
      <RecruitmentApplicantDetailDialog
        application={{ ...mockApplication, current_step: 2 }}
        isOpen={true}
        onClose={onClose}
      />,
    );

    const cancelScheduleBtn = screen.getByRole('button', { name: /cancel schedule/i });
    expect(cancelScheduleBtn).toBeInTheDocument();
    await user.click(cancelScheduleBtn);

    // Verify Cancel Schedule confirmation modal
    expect(screen.getByText('Cancel Scheduled Session')).toBeInTheDocument();
    expect(screen.getByText('To Be Cancelled')).toBeInTheDocument();

    const confirmCancelBtn = screen.getByRole('button', { name: /confirm & cancel schedule/i });
    expect(confirmCancelBtn).toBeDisabled();

    const reasonInput = screen.getByLabelText(/cancellation reason/i);
    await user.type(reasonInput, 'Applicant has scheduling conflict');
    expect(confirmCancelBtn).toBeEnabled();

    await user.click(confirmCancelBtn);

    expect(mockUpdateStageMutate).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'cancel_schedule',
        step_number: 2,
        notes: 'Applicant has scheduling conflict',
      }),
      expect.any(Object),
    );
  });

  it('opens confirmation modal before scheduling or rescheduling and allows cancellation', async () => {
    const user = userEvent.setup();
    const localOnClose = vi.fn();

    const activeStep4Application: RecruitmentApplication = {
      ...mockApplication,
      current_step: 4,
    };

    const mockStep4Tx: RecruitmentPipelineTransaction = {
      id: 'tx-sched-4',
      application_id: mockApplication.id,
      step_number: 4,
      step_key: 'observation',
      from_step: 3,
      to_step: 4,
      transaction_type: 'scheduled',
      status: 'scheduled',
      attempt_number: 1,
      assigned_reviewer_id: 'user-oic-1',
      assigned_reviewer_name: 'Test Paul Apostle (Test OIC Paul)',
      scheduled_at: '2026-11-08T09:00:00+08:00',
      completed_at: null,
      rubric_data: {},
      notes: 'Initial observation scheduled.',
      applicant_visible_notes: null,
      created_by_user_id: 'user-1',
      created_at: '2026-11-03T10:00:00+08:00',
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

    const updateScheduleBtn = screen.getByRole('button', {
      name: /update schedule/i,
    });
    expect(updateScheduleBtn).toBeInTheDocument();

    await user.click(updateScheduleBtn);

    // Confirmation modal should be visible with prefilled reviewer
    expect(screen.getByText('Confirm Session Reschedule')).toBeInTheDocument();
    expect(screen.getAllByText('Test Lead Usher').length).toBeGreaterThanOrEqual(1);

    // Cancel closes dialog without mutation
    const cancelBtn = screen.getByRole('button', { name: /^cancel$/i });
    await user.click(cancelBtn);
    expect(mockUpdateStageMutate).not.toHaveBeenCalled();

    // Reopen and confirm reschedule
    await user.click(updateScheduleBtn);
    expect(screen.getByText('Confirm Session Reschedule')).toBeInTheDocument();
    const confirmRescheduleBtn = screen.getByRole('button', { name: /confirm & reschedule/i });
    await user.click(confirmRescheduleBtn);

    // Rescheduling must update in place with action: update_stage and NOT repeat_step
    expect(mockUpdateStageMutate).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'update_stage',
        step_number: 4,
        status: 'scheduled',
      }),
      expect.any(Object),
    );
  });

  it('hides Schedule Session and Stage Outcome on Step 4 when DGroup endorsement is not yet approved', () => {
    const unendorsedStep4App: RecruitmentApplication = {
      ...mockApplication,
      current_step: 4,
      dgroup_approval_id: null,
    };

    mockDetailQuery.mockReturnValue(
      createMockDetailQueryValue({
        application: unendorsedStep4App,
        transactions: [],
        isError: false,
      }),
    );

    renderDialog(
      <RecruitmentApplicantDetailDialog
        application={unendorsedStep4App}
        isOpen={true}
        onClose={onClose}
      />,
    );

    expect(screen.getByText('DGroup Leader Endorsement Pending')).toBeInTheDocument();
    expect(screen.getByText('DGroup Leader Endorsement')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /schedule session/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/stage outcome/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /complete step 4/i })).not.toBeInTheDocument();
  });
});
