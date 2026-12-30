import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type {
  RecruitmentApplication,
  RecruitmentPipelineTransaction,
} from '@/lib/domain/recruitment';

import { PipelineStepsPanel } from '../PipelineStepsPanel';

const { mockUseAdminAuthQuery, mockUpdateStageMutate, mockDeployMutate } = vi.hoisted(() => ({
  mockUseAdminAuthQuery: vi.fn(),
  mockUpdateStageMutate: vi.fn(),
  mockDeployMutate: vi.fn(),
}));

vi.mock('@/hooks/domain/auth', () => ({
  useAdminAuthQuery: () => mockUseAdminAuthQuery(),
}));

vi.mock('@/hooks/domain/recruitment', () => ({
  useUpdateRecruitmentStageMutation: () => ({
    mutate: mockUpdateStageMutate,
    isPending: false,
  }),
  useDeployRecruitmentApplicantMutation: () => ({
    mutate: mockDeployMutate,
    isPending: false,
  }),
  useReviewerUsersQuery: () => ({ data: [], isLoading: false }),
  useReviewerUserByIdQuery: () => ({ data: null }),
  useAddRecruiterNoteMutation: () => ({ mutate: vi.fn(), isPending: false }),
  useRecruitmentSettingsQuery: () => ({ data: null }),
}));

vi.mock('@/hooks/domain/members/queries/useMemberAvatarQuery', () => ({
  useMemberAvatarQuery: () => ({ data: null }),
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

const baseApplication: RecruitmentApplication = {
  id: 'app-1',
  auth_user_id: null,
  email: 'applicant@example.com',
  first_name: 'Test First',
  middle_name: null,
  last_name: 'Test Last',
  full_name: 'Test Applicant',
  nickname: 'Test Nick',
  phone: '09171234567',
  date_of_birth: '1995-05-10',
  gender: 'Female',
  life_stage: 'Singles',
  avatar_object_key: null,
  desired_role: 'Prayer Coach',
  confirmed_role: 'Prayer Coach',
  personal_details: { occupation: 'Engineer' },
  emergency_contact: { name: 'Test Contact', phone: '09170000000', relation: 'Sibling' },
  application_history: { is_first_time_applicant: true },
  spiritual_background: {
    ccf_member_since: '2020-01-01',
    glc1_status: 'Completed',
    glc2_status: 'Ongoing',
  },
  dgroup_info: {
    is_constant_attendee: true,
    member_since: '2021-01-01',
    leader_name: 'Test Leader',
    leader_email: 'leader@example.com',
    leader_phone: '09179999999',
    is_dgroup_leader: false,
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

function renderPanel(
  application: RecruitmentApplication = baseApplication,
  transactions: RecruitmentPipelineTransaction[] = [],
) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <PipelineStepsPanel application={application} transactions={transactions} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('PipelineStepsPanel', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  beforeEach(() => {
    mockUseAdminAuthQuery.mockReturnValue({
      can: () => true,
      data: { isAuthenticated: true, adminRole: 'admin' },
    });
  });

  it('marks Step 3 as completed when completed in parallel while current_step is 2', () => {
    const transactions: RecruitmentPipelineTransaction[] = [
      {
        id: 'tx-step3-sched',
        application_id: 'app-1',
        step_number: 3,
        step_key: 'orientation',
        attempt_number: 1,
        transaction_type: 'scheduled',
        from_step: 2,
        to_step: 3,
        status: 'scheduled',
        assigned_reviewer_id: 'rev-1',
        assigned_reviewer_name: 'Test Coach',
        scheduled_at: '2026-12-27T06:00:00Z',
        completed_at: null,
        rubric_data: {},
        notes: null,
        applicant_visible_notes: null,
        created_by_user_id: null,
        created_at: '2026-12-20T06:00:00Z',
      },
      {
        id: 'tx-step3-done',
        application_id: 'app-1',
        step_number: 3,
        step_key: 'orientation',
        attempt_number: 1,
        transaction_type: 'completed',
        from_step: 2,
        to_step: 2,
        status: 'completed',
        assigned_reviewer_id: 'rev-1',
        assigned_reviewer_name: 'Test Coach',
        scheduled_at: '2026-12-27T06:00:00Z',
        completed_at: '2026-12-27T07:00:00Z',
        rubric_data: {},
        notes: null,
        applicant_visible_notes: null,
        created_by_user_id: null,
        created_at: '2026-12-27T07:00:00Z',
      },
    ];

    renderPanel(baseApplication, transactions);

    fireEvent.click(screen.getByRole('tab', { name: /Orientation/i }));

    expect(screen.getByText('Completed')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Complete Step 3/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/Parallel Stage: Step 3/i)).not.toBeInTheDocument();
  });

  it('shows parallel orientation banner when Step 3 is scheduled but not yet completed at Step 2', () => {
    const transactions: RecruitmentPipelineTransaction[] = [
      {
        id: 'tx-step3-sched',
        application_id: 'app-1',
        step_number: 3,
        step_key: 'orientation',
        attempt_number: 1,
        transaction_type: 'scheduled',
        from_step: 2,
        to_step: 3,
        status: 'scheduled',
        assigned_reviewer_id: 'rev-1',
        assigned_reviewer_name: 'Test Coach',
        scheduled_at: '2026-12-27T06:00:00Z',
        completed_at: null,
        rubric_data: {},
        notes: null,
        applicant_visible_notes: null,
        created_by_user_id: null,
        created_at: '2026-12-20T06:00:00Z',
      },
    ];

    renderPanel(baseApplication, transactions);

    fireEvent.click(screen.getByRole('tab', { name: /Orientation/i }));
    expect(screen.getByText(/Parallel Stage: Step 3/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Complete Step 3/i })).toBeInTheDocument();

    // Jump back to active step 2
    fireEvent.click(screen.getByRole('button', { name: /Back to Active Step/i }));
    expect(screen.getByText('In Progress')).toBeInTheDocument();

    // Open Complete Step 3 confirm dialog and confirm
    fireEvent.click(screen.getByRole('tab', { name: /Orientation/i }));
    fireEvent.click(screen.getByRole('button', { name: /Complete Step 3/i }));
    const completeNotesInput = screen.queryByRole('textbox');
    if (completeNotesInput) {
      fireEvent.change(completeNotesInput, { target: { value: 'Completed orientation' } });
    }
    fireEvent.click(screen.getByRole('button', { name: /Confirm & Complete Step 3/i }));
    expect(mockUpdateStageMutate).toHaveBeenCalled();

    // Open Cancel Schedule confirm dialog and confirm
    fireEvent.click(screen.getByRole('button', { name: /Cancel Schedule/i }));
    fireEvent.change(screen.getByPlaceholderText(/Candidate requested to reschedule/i), {
      target: { value: 'Rescheduling to next Sunday' },
    });
    const cancelConfirmBtns = screen.getAllByRole('button', { name: /Cancel Schedule/i });
    fireEvent.click(cancelConfirmBtns[cancelConfirmBtns.length - 1]);
    expect(mockUpdateStageMutate).toHaveBeenCalledTimes(2);
  });

  it('switches across Step 1, Step 7, Step 8, and Step 9 panels and handles deploy', () => {
    mockDeployMutate.mockImplementation(
      (_payload: unknown, callbacks?: { onSuccess?: (data: { user_id?: string }) => void }) => {
        callbacks?.onSuccess?.({ user_id: 'user-99' });
      },
    );

    renderPanel({
      ...baseApplication,
      current_step: 9,
      vmt_registered: true,
      ccf_vmt_id: 'VMT-123',
      ccf_vmt_date: '2026-12-20',
      assigned_rfid_member_id: 'RFID-99',
      service_commitments: { first_sunday: ['9AM'] },
    });

    fireEvent.click(screen.getByRole('tab', { name: /Register/i }));
    fireEvent.click(screen.getByRole('tab', { name: /VMT Registration/i }));
    fireEvent.click(screen.getByRole('tab', { name: /RFID Releasing/i }));
    fireEvent.click(screen.getByRole('tab', { name: /Deployment/i }));

    fireEvent.click(screen.getByRole('button', { name: /Deploy/i }));
    fireEvent.click(screen.getByRole('button', { name: /^Cancel$/i }));
    fireEvent.click(screen.getByRole('button', { name: /Deploy/i }));
    const confirmDeployBtns = screen.getAllByRole('button', { name: /Deploy/i });
    fireEvent.click(confirmDeployBtns[confirmDeployBtns.length - 1]);
    expect(mockDeployMutate).toHaveBeenCalled();
  });

  it('exercises Step 7 and Step 8 completion handlers', () => {
    const { unmount } = renderPanel({
      ...baseApplication,
      current_step: 7,
      vmt_registered: false,
    });
    const vmtIdInput = screen.queryByLabelText(/VMT ID/i);
    if (vmtIdInput) {
      fireEvent.change(vmtIdInput, { target: { value: 'VMT-777' } });
    }
    const vmtDateInput = screen.queryByLabelText(/Registration Date/i);
    if (vmtDateInput) {
      fireEvent.change(vmtDateInput, { target: { value: '2026-12-27' } });
    }
    const completeStep7Btn = screen.queryByRole('button', { name: /Complete Step 7/i });
    if (completeStep7Btn) {
      fireEvent.click(completeStep7Btn);
    }
    unmount();

    renderPanel({
      ...baseApplication,
      current_step: 8,
      vmt_registered: true,
      ccf_vmt_id: 'VMT-777',
      ccf_vmt_date: '2026-12-27',
      assigned_rfid_member_id: 'RFID-77',
      service_commitments: { first_sunday: ['9AM'] },
    });
    const completeStep8Btn = screen.queryByRole('button', { name: /Complete Step 8/i });
    if (completeStep8Btn) {
      fireEvent.click(completeStep8Btn);
    }
  });

  it('handles schedule update, dialog cancels, mutation callbacks, and locked step jumps', () => {
    mockUpdateStageMutate.mockImplementation(
      (
        _payload: unknown,
        callbacks?: {
          onSuccess?: (data?: { current_step?: number }) => void;
          onError?: (err: Error) => void;
        },
      ) => {
        callbacks?.onSuccess?.({ current_step: 2 });
        callbacks?.onError?.(new Error('Update failed'));
      },
    );
    mockDeployMutate.mockImplementationOnce(
      (_payload: unknown, callbacks?: { onError?: (err: Error) => void }) => {
        callbacks?.onError?.(new Error('Deploy failed'));
      },
    );

    const transactions: RecruitmentPipelineTransaction[] = [
      {
        id: 'tx-step3-sched',
        application_id: 'app-1',
        step_number: 3,
        step_key: 'orientation',
        attempt_number: 1,
        transaction_type: 'scheduled',
        from_step: 2,
        to_step: 3,
        status: 'scheduled',
        assigned_reviewer_id: 'rev-1',
        assigned_reviewer_name: 'Test Coach',
        scheduled_at: '2026-12-27T06:00:00Z',
        completed_at: null,
        rubric_data: {},
        notes: null,
        applicant_visible_notes: null,
        created_by_user_id: null,
        created_at: '2026-12-20T06:00:00Z',
      },
    ];

    renderPanel(baseApplication, transactions);

    // Open Step 3 -> Update Schedule -> close & confirm
    fireEvent.click(screen.getByRole('tab', { name: /Orientation/i }));
    fireEvent.click(screen.getByRole('button', { name: /Update Schedule/i }));
    fireEvent.click(screen.getByRole('button', { name: /^Cancel$/i }));
    fireEvent.click(screen.getByRole('button', { name: /Update Schedule/i }));
    const confirmScheduleBtn = screen.getByRole('button', { name: /Confirm & Reschedule/i });
    fireEvent.click(confirmScheduleBtn);
    expect(mockUpdateStageMutate).toHaveBeenCalled();

    // Open Complete Step 3 -> Cancel
    fireEvent.click(screen.getByRole('tab', { name: /Orientation/i }));
    fireEvent.click(screen.getByRole('button', { name: /Complete Step 3/i }));
    fireEvent.click(screen.getByRole('button', { name: /^Cancel$/i }));

    // Open Cancel Schedule -> Keep Schedule / Cancel
    fireEvent.click(screen.getByRole('button', { name: /Cancel Schedule/i }));
    fireEvent.click(screen.getByRole('button', { name: /Keep Schedule/i }));

    // Locked future steps 4, 7, 8, 9 jump back to active step
    for (const tabRegex of [
      /Observation/i,
      /VMT Registration/i,
      /RFID Releasing/i,
      /Deployment/i,
    ]) {
      fireEvent.click(screen.getByRole('tab', { name: tabRegex }));
      const jumpBtn = screen.getByRole('button', { name: /Go to Active Step/i });
      fireEvent.click(jumpBtn);
    }
  });

  it('opens and closes the AI applicant follow-up draft dialog on active steps 2-8', () => {
    renderPanel(baseApplication, []);

    fireEvent.click(screen.getByRole('button', { name: /Draft Follow-Up/i }));
    expect(screen.getByRole('heading', { name: /Draft Applicant Follow-Up/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Close$/i }));
    expect(
      screen.queryByRole('heading', { name: /Draft Applicant Follow-Up/i }),
    ).not.toBeInTheDocument();
  });
});
