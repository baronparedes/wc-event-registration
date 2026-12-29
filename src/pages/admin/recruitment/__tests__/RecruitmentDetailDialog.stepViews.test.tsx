import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { RecruitmentPipelineTransaction } from '@/lib/domain/recruitment';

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

describe('RecruitmentDetailDialog - Step Views, Survey, Endorsement & Notes', () => {
  const onClose = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    mockDetailQuery.mockReturnValue(createMockDetailQueryValue());
  });

  it('renders Step 4 Observation controls in Pipeline tab and history in Transaction History tab', async () => {
    mockDetailQuery.mockReturnValue(
      createMockDetailQueryValue({
        dgroup_endorsement: {
          approval_id: 'appr-1',
          status: 'approved',
          attestation_answers: { q1: true },
        },
      }),
    );

    renderDialog(
      <RecruitmentApplicantDetailDialog
        application={mockApplication}
        isOpen={true}
        onClose={onClose}
      />,
    );

    expect(screen.getByRole('button', { name: /complete step 4/i })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /needs another observation \(repeat step 4\)/i }),
    ).toBeInTheDocument();

    // Switch to Transaction History tab
    await userEvent.click(screen.getByRole('tab', { name: /transaction history/i }));
    expect(screen.getByText('Pipeline Transaction History')).toBeInTheDocument();
    expect(screen.getByText(/Step 4: Observation — Session Scheduled/i)).toBeInTheDocument();
    expect(screen.getAllByText(/First shadow session with seasoned team/i).length).toBeGreaterThan(
      0,
    );
  });

  it('displays confirmed ministry role badge on Step 4 and shows role selector when Step 2 is active', () => {
    const { unmount } = renderDialog(
      <RecruitmentApplicantDetailDialog
        application={mockApplication}
        isOpen={true}
        onClose={onClose}
      />,
    );

    // On Step 4, Final Ministry Role badge is shown, selector is not in the active step
    expect(screen.getByText('Final Ministry Role:')).toBeInTheDocument();
    expect(screen.queryByText('Confirmed Ministry Role')).not.toBeInTheDocument();
    unmount();

    // When candidate is at Step 2 (Interview), the role selector is present
    mockDetailQuery.mockReturnValue(
      createMockDetailQueryValue({
        application: { ...mockApplication, current_step: 2 },
        transactions: [mockTransaction],
      }),
    );
    renderDialog(
      <RecruitmentApplicantDetailDialog
        application={{ ...mockApplication, current_step: 2 }}
        isOpen={true}
        onClose={onClose}
      />,
    );
    expect(screen.getByText(/Confirmed Ministry Role/i)).toBeInTheDocument();
  });

  it('locks scheduling and actions on future steps', async () => {
    const user = userEvent.setup();
    mockDetailQuery.mockReturnValue(
      createMockDetailQueryValue({
        application: { ...mockApplication, current_step: 2 },
        transactions: [mockTransaction],
      }),
    );
    renderDialog(
      <RecruitmentApplicantDetailDialog
        application={{ ...mockApplication, current_step: 2 }}
        isOpen={true}
        onClose={onClose}
      />,
    );

    // Click on Step 5 (Evaluation) while candidate is at Step 2
    await user.click(screen.getByRole('tab', { name: /^evaluation$/i }));

    // Verify it displays the Step Locked card
    expect(screen.getByText('Step 5 is Locked')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /complete step 5/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /schedule session/i })).not.toBeInTheDocument();
  });

  it('displays survey results when viewing Step 1 in Pipeline tab', async () => {
    const user = userEvent.setup();
    renderDialog(
      <RecruitmentApplicantDetailDialog
        application={mockApplication}
        isOpen={true}
        onClose={onClose}
      />,
    );

    // Click on Step 1: Register in the stepper
    await user.click(screen.getByRole('tab', { name: /register/i }));

    // Verify Step 1 renders survey results
    expect(screen.getByText('Biblical Survey Results')).toBeInTheDocument();
    expect(screen.getByText('Doctrinal Survey Score')).toBeInTheDocument();
    expect(screen.getByText('20 / 20')).toBeInTheDocument();
    expect(screen.getByText('100% Accuracy')).toBeInTheDocument();
    // Default filter is 'incorrect'
    expect(
      screen.getByText('Candidate answered all surveyed questions correctly!'),
    ).toBeInTheDocument();

    // Switching to All Questions shows the question list
    await user.click(screen.getByRole('tab', { name: /all questions/i }));
    expect(screen.getByText('Jesus Christ is God.')).toBeInTheDocument();
  });

  it('displays recorded details in read-only mode when viewing an already completed step', async () => {
    const user = userEvent.setup();
    const mockStep2CompletedTx: RecruitmentPipelineTransaction = {
      id: 'tx-step2',
      application_id: 'app-123',
      step_number: 2,
      step_key: 'interview',
      attempt_number: 1,
      transaction_type: 'completed',
      from_step: 1,
      to_step: 2,
      status: 'completed',
      assigned_reviewer_id: 'user-pastor',
      assigned_reviewer_name: 'Test Pastor Dave',
      scheduled_at: '2026-11-02T10:00:00+08:00',
      completed_at: '2026-11-02T11:00:00+08:00',
      rubric_data: {},
      notes: 'Candidate showed great heart for welcoming guests and solid doctrine.',
      applicant_visible_notes: 'Great meeting you! Looking forward to your orientation.',
      created_by_user_id: 'user-pastor',
      created_at: '2026-11-02T11:00:00+08:00',
    };

    mockDetailQuery.mockReturnValue(
      createMockDetailQueryValue({
        application: mockApplication,
        transactions: [mockStep2CompletedTx, mockTransaction],
        step_notes: [
          {
            id: 'sn-1',
            application_id: 'app-123',
            step_number: 2,
            attempt_number: 1,
            author_id: 'user-pastor',
            author_name: 'Test Pastor Dave',
            author_role: 'Pastor',
            avatar_object_key: null,
            content: 'Candidate showed great heart for welcoming guests and solid doctrine.',
            created_at: '2026-11-02T11:00:00+08:00',
          },
        ],
        isError: false,
      }),
    );

    renderDialog(
      <RecruitmentApplicantDetailDialog
        application={mockApplication}
        isOpen={true}
        onClose={onClose}
      />,
    );

    // Switch to completed Step 2 (Interview)
    const step2Tab = screen.getByRole('tab', { name: /^interview$/i });
    await user.click(step2Tab);

    // Verify CompletedStepCard is present
    expect(screen.getByText('Step 2 is Completed')).toBeInTheDocument();

    // Verify recorded reviewer and notes can be viewed via the notes chip
    expect(screen.getAllByText('Test Pastor Dave').length).toBeGreaterThan(0);
    const notesChip = screen.getByRole('button', { name: /notes \(1\)/i });
    expect(notesChip).toBeInTheDocument();
    await user.click(notesChip);
    expect(
      screen.getByText('Candidate showed great heart for welcoming guests and solid doctrine.'),
    ).toBeInTheDocument();
    expect(
      screen.queryByText('Great meeting you! Looking forward to your orientation.'),
    ).not.toBeInTheDocument();

    // Verify action buttons are hidden since step is already completed
    expect(screen.queryByRole('button', { name: /complete step 2/i })).not.toBeInTheDocument();
  });

  it('correctly reflects pending DGroup endorsement status on Step 1 when approval is pending', async () => {
    const user = userEvent.setup();
    mockDetailQuery.mockReturnValue(
      createMockDetailQueryValue({
        application: mockApplication,
        transactions: [mockTransaction],
        dgroup_endorsement: {
          approval_id: 'appr-pending',
          status: 'pending',
          attestation_answers: null,
        },
      }),
    );

    renderDialog(
      <RecruitmentApplicantDetailDialog
        application={mockApplication}
        isOpen={true}
        onClose={onClose}
      />,
    );

    // Step 4 is active by default. Jump to Step 1 in Stepper
    await user.click(screen.getByRole('tab', { name: /register/i }));
    expect(screen.getByText('Pending Leader Endorsement')).toBeInTheDocument();
    expect(screen.queryByText('Endorsed')).not.toBeInTheDocument();
  });

  it('opens recruiter notes dialog when clicking Open Notes and adds a note', async () => {
    const user = userEvent.setup();
    mockDetailQuery.mockReturnValue(
      createMockDetailQueryValue({
        application: mockApplication,
        transactions: [mockTransaction],
        step_notes: [
          {
            id: 'note-1',
            application_id: mockApplication.id,
            step_number: 4,
            attempt_number: 1,
            author_id: 'user-oic-1',
            author_name: 'Test Paul Apostle',
            author_role: 'OIC',
            avatar_object_key: null,
            content: 'Candidate arrived on time and showed great energy.',
            created_at: '2026-11-08T10:00:00+08:00',
          },
        ],
      }),
    );

    renderDialog(
      <RecruitmentApplicantDetailDialog
        application={mockApplication}
        isOpen={true}
        onClose={onClose}
      />,
    );

    const openNotesBtn = screen.getByRole('button', { name: /notes \(1\)/i });
    expect(openNotesBtn).toBeInTheDocument();
    await user.click(openNotesBtn);

    // Dialog is visible and displays the recorded note
    const notesDialog = screen.getByRole('dialog', { name: /recruiter notes — step 4/i });
    expect(notesDialog).toBeInTheDocument();
    expect(
      within(notesDialog).getByText('Candidate arrived on time and showed great energy.'),
    ).toBeInTheDocument();

    // Type new note
    const textarea = within(notesDialog).getByPlaceholderText(/type internal feedback/i);
    await user.type(textarea, 'Follow-up check completed successfully.');

    const addNoteBtn = within(notesDialog).getByRole('button', { name: /add note/i });
    await user.click(addNoteBtn);

    expect(mockAddRecruiterNoteMutate).toHaveBeenCalledWith(
      expect.objectContaining({
        application_id: mockApplication.id,
        step_number: 4,
        content: 'Follow-up check completed successfully.',
      }),
      expect.any(Object),
    );

    // Close notes dialog
    const closeBtn = within(notesDialog).getByRole('button', { name: /^close$/i });
    await user.click(closeBtn);
  });
});
