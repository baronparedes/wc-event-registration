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

    // Verify required notice is displayed
    expect(screen.getByText(/Required before completing Step 2/i)).toBeInTheDocument();
    expect(screen.getByText('Session must be scheduled first')).toBeInTheDocument();
    expect(screen.getByText(/requires scheduled session before completion/i)).toBeInTheDocument();
    expect(screen.getAllByText('Assigned To').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Session Date & Time').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /select sunday date & time/i })).toBeInTheDocument();

    // Verify Complete Step button is disabled
    const completeBtn = screen.getByRole('button', { name: /complete step 2/i });
    expect(completeBtn).toBeDisabled();
  });

  it('disables Complete Step button when session fields are filled but session has not been scheduled yet', async () => {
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

    // Pick reviewer
    const reviewerSearchInput = screen.getByPlaceholderText(/search coach|search user/i);
    await user.click(reviewerSearchInput);
    const reviewerOption = screen.getByText('Test Lead Usher');
    await user.click(reviewerOption);

    // Pick Sunday date & time
    const dateTrigger = screen.getByRole('button', { name: /select sunday date & time/i });
    await user.click(dateTrigger);
    const popover = screen.getByRole('dialog', { name: /select sunday session date/i });
    const sundayBtn = within(popover)
      .getAllByRole('button', { name: /Sunday,/i })
      .find((btn) => !(btn as HTMLButtonElement).disabled);
    expect(sundayBtn).toBeDefined();
    await user.click(sundayBtn!);
    await user.click(within(popover).getByRole('button', { name: 'Done' }));

    // Reviewer and Date are set, Note exists, but session is NOT saved yet
    expect(screen.getByText('Session must be scheduled first')).toBeInTheDocument();
    const completeBtn = screen.getByRole('button', { name: /complete step 2/i });
    expect(completeBtn).toBeDisabled();

    // Save Schedule button is enabled with prominent text
    const saveScheduleBtn = screen.getByRole('button', { name: /save schedule/i });
    expect(saveScheduleBtn).toBeEnabled();
  });

  it('allows scheduling session with date/time and blank coach', async () => {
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

    // Save schedule button should be disabled when date is not set
    const saveScheduleBtn = screen.getByRole('button', { name: /save schedule/i });
    expect(saveScheduleBtn).toBeDisabled();

    // Select Sunday date & time (leaving coach blank)
    const dateTrigger = screen.getByRole('button', { name: /select sunday date & time/i });
    await user.click(dateTrigger);
    const popover = screen.getByRole('dialog', { name: /select sunday session date/i });
    const sundayBtn = within(popover)
      .getAllByRole('button', { name: /Sunday,/i })
      .find((btn) => !(btn as HTMLButtonElement).disabled);
    expect(sundayBtn).toBeDefined();
    await user.click(sundayBtn!);
    await user.click(within(popover).getByRole('button', { name: 'Done' }));

    // Now Save Schedule button is enabled even though reviewer is blank!
    expect(saveScheduleBtn).toBeEnabled();
    await user.click(saveScheduleBtn);

    // Confirm dialog should open and display the Unassigned badge
    expect(screen.getByText('Confirm Session Schedule')).toBeInTheDocument();
    expect(screen.getByText(/Unassigned \(Assign on service day\)/i)).toBeInTheDocument();

    // Confirm scheduling
    const confirmBtn = screen.getByRole('button', { name: /confirm & schedule/i });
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

  it('displays unassigned badge on scheduled session and blocks completion until coach is assigned', async () => {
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

    // Complete Step button must be disabled because coach is still unassigned
    const completeBtn = screen.getByRole('button', { name: /complete step 2/i });
    expect(completeBtn).toBeDisabled();
    expect(screen.getByText(/Required before completing Step 2/i)).toBeInTheDocument();
    expect(screen.getAllByText('Assigned To').length).toBeGreaterThan(0);

    // Now assign a coach on service day
    const reviewerSearchInput = screen.getByPlaceholderText(/search coach|search user/i);
    await user.click(reviewerSearchInput);
    const reviewerOption = screen.getByText('Test Lead Usher');
    await user.click(reviewerOption);

    // Now Complete Step button should be enabled!
    expect(completeBtn).toBeEnabled();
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

    // Confirmation modal should be visible
    expect(screen.getByText('Confirm Session Reschedule')).toBeInTheDocument();
    expect(screen.getAllByText('Test Paul Apostle (Test OIC Paul)').length).toBeGreaterThanOrEqual(
      1,
    );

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
});
