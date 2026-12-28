import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ROUTE_PATHS } from '@/config/constants';
import {
  DEFAULT_INTERVIEW_TEMPLATE,
  type MyRecruitmentAssignmentDetail,
  type RecruitmentApplication,
  type RecruitmentInterviewSheet,
  type RecruitmentPipelineTransaction,
} from '@/lib/domain/recruitment';

import { InterviewWizardPage } from '../InterviewWizardPage';

const mockSaveMutate = vi.fn();
const mockAdminAuthState = {
  data: {
    session: { user: { id: 'user-1' } } as { user: { id: string } } | null,
    role: null as string | null,
    permissions: [] as string[],
  },
  isLoading: false,
  can: vi.fn<(permission: string | readonly string[]) => boolean>(),
};
const mockAdminDetailState: {
  data: MyRecruitmentAssignmentDetail | undefined;
  isLoading: boolean;
  isError: boolean;
  error: Error | null;
} = {
  data: undefined,
  isLoading: false,
  isError: false,
  error: null,
};
const mockAssignmentDetailState: {
  data: MyRecruitmentAssignmentDetail | undefined;
  isLoading: boolean;
  isError: boolean;
  error: Error | null;
} = {
  data: undefined,
  isLoading: false,
  isError: false,
  error: null,
};

vi.mock('@/hooks/domain/auth', () => ({
  useAdminAuthQuery: () => mockAdminAuthState,
}));

vi.mock('@/hooks/domain/recruitment', () => ({
  useAdminRecruitmentApplicationDetailQuery: () => mockAdminDetailState,
  useMyRecruitmentAssignmentDetailQuery: () => mockAssignmentDetailState,
  useRecruitmentSettingsQuery: () => ({
    data: {
      interview_template: DEFAULT_INTERVIEW_TEMPLATE,
      survey_questions: [
        {
          id: 'sq-1',
          field_key: 'q1',
          label: 'Salvation is by grace.',
          field_type: 'radio',
          is_required: true,
          correct_answer: 'true',
        },
      ],
    },
  }),
  useSaveRecruitmentInterviewMutation: () => ({
    mutate: mockSaveMutate,
    isPending: false,
  }),
  useUpdateRecruitmentStageMutation: () => ({
    mutate: vi.fn(),
    isPending: false,
  }),
  useUploadRecruitmentAvatarMutation: () => ({
    mutate: vi.fn(),
    isPending: false,
  }),
}));

vi.mock('@/hooks/domain/members/queries/useMemberAvatarQuery', () => ({
  useMemberAvatarQuery: () => ({ data: null }),
}));

const mockApplication: RecruitmentApplication = {
  id: '33333333-3333-4333-8333-333333333333',
  auth_user_id: null,
  email: 'test@example.com',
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
    occupation: 'Designer',
    company_name: 'Studio',
  },
  emergency_contact: {
    name: 'Test Emergency',
    phone: '09179999999',
    relation: 'Sister',
  },
  application_history: {
    is_first_time_applicant: true,
    previous_application_notes: null,
  },
  spiritual_background: {
    ccf_member_since: '2020-01',
    other_ministries: null,
    glc1_status: 'Completed',
    glc2_status: 'None',
  },
  dgroup_info: {
    is_constant_attendee: true,
    member_since: '2021-01',
    leader_name: 'Test Leader',
    leader_email: 'leader@example.com',
    leader_phone: '09178888888',
    is_dgroup_leader: false,
    leader_since: null,
    dgroup_member_count: null,
  },
  applicant_attested_at: '2026-12-01T00:00:00Z',
  survey_answers: { q1: 'true' },
  survey_score: 1,
  survey_total: 1,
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

const mockStep2Tx: RecruitmentPipelineTransaction = {
  id: 'tx-1',
  application_id: mockApplication.id,
  step_number: 2,
  step_key: 'interview',
  attempt_number: 1,
  transaction_type: 'scheduled',
  status: 'scheduled',
  scheduled_at: '2026-12-28T01:45:00Z',
  completed_at: null,
  assigned_reviewer_id: 'rev-1',
  assigned_reviewer_name: 'Test Coach',
  notes: null,
  applicant_visible_notes: null,
  from_step: 2,
  to_step: 2,
  rubric_data: {},
  created_by_user_id: null,
  created_at: '2026-12-27T00:00:00Z',
};

const mockAssignmentDetail: MyRecruitmentAssignmentDetail = {
  application: mockApplication,
  transactions: [mockStep2Tx],
  step_notes: [],
  interview_sheets: [],
  interview_template: DEFAULT_INTERVIEW_TEMPLATE,
  dgroup_endorsement: null,
  survey_questions: [
    {
      id: 'sq-1',
      field_key: 'q1',
      label: 'Salvation is by grace.',
      field_type: 'radio',
      is_required: true,
      correct_answer: 'true',
    },
  ],
  assigned_steps: [2],
};

function renderWizard(initialEntry = `/recruitment/interview/${mockApplication.id}`) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path={ROUTE_PATHS.recruitmentInterviewPattern} element={<InterviewWizardPage />} />
          <Route path={ROUTE_PATHS.login} element={<div>Login Page</div>} />
          <Route path={ROUTE_PATHS.assignments} element={<div>Assignments Page</div>} />
          <Route path={ROUTE_PATHS.adminRecruitment} element={<div>Admin Recruitment Page</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('InterviewWizardPage', () => {
  beforeEach(() => {
    mockSaveMutate.mockReset();
    mockAdminAuthState.data = {
      session: { user: { id: 'user-1' } },
      role: null,
      permissions: [],
    };
    mockAdminAuthState.isLoading = false;
    mockAdminAuthState.can.mockReturnValue(false);
    mockAdminDetailState.data = undefined;
    mockAdminDetailState.isLoading = false;
    mockAdminDetailState.isError = false;
    mockAdminDetailState.error = null;
    mockAssignmentDetailState.data = mockAssignmentDetail;
    mockAssignmentDetailState.isLoading = false;
    mockAssignmentDetailState.isError = false;
    mockAssignmentDetailState.error = null;
  });

  it('redirects unauthenticated users to login', () => {
    mockAdminAuthState.data = {
      session: null,
      role: null,
      permissions: [],
    };
    renderWizard();
    expect(screen.getByText('Login Page')).toBeInTheDocument();
  });

  it('renders error state when assignment fails to load and allows navigating back', async () => {
    const user = userEvent.setup();
    mockAssignmentDetailState.data = undefined;
    mockAssignmentDetailState.isError = true;
    mockAssignmentDetailState.error = new Error('Assignment not found');

    renderWizard();
    expect(screen.getByText('Assignment not found')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Back/i }));
    expect(screen.getByText('Assignments Page')).toBeInTheDocument();
  });

  it('walks through all 4 wizard steps, auto-saves draft on Next, opens Applicant Info drawer, and submits', async () => {
    const user = userEvent.setup();
    renderWizard();

    // Step 1: Prep & Setup — save draft explicitly and verify callbacks
    expect(screen.getByText('Importance of the Interview')).toBeInTheDocument();
    expect(screen.getByText('Step 1: Prep & Setup')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Save Draft/i }));
    expect(mockSaveMutate).toHaveBeenCalledTimes(1);
    const firstOpts = mockSaveMutate.mock.calls[0][1] as {
      onSuccess?: () => void;
      onError?: (err: Error) => void;
    };
    firstOpts.onSuccess?.();
    firstOpts.onError?.(new Error('Draft failed'));

    // Open Applicant Info & Survey drawer
    await user.click(screen.getByRole('button', { name: /Applicant Info & Survey/i }));
    expect(screen.getByText(/Applicant Reference — Test Applicant/i)).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: /Biblical Survey/i }));
    await user.click(screen.getByRole('button', { name: /Close Reference/i }));

    // Step 2: Checklist (answer all 10 required checklist items, then click Next Step to trigger silent auto-save)
    await user.click(screen.getByRole('button', { name: /Next Step/i }));
    expect(screen.getByText('Step 2: Requirement Checklist')).toBeInTheDocument();
    const yesButtons = screen.getAllByRole('button', { name: 'Yes' });
    for (const btn of yesButtons) {
      await user.click(btn);
    }

    // Advancing to Step 3 auto-saves draft
    await user.click(screen.getByRole('button', { name: /Next Step/i }));
    expect(mockSaveMutate).toHaveBeenCalledTimes(2);
    expect(mockSaveMutate.mock.calls[1][0]).toMatchObject({
      mode: 'draft',
      application_id: mockApplication.id,
    });
    const silentOpts = mockSaveMutate.mock.calls[1][1] as { onSuccess?: () => void };
    silentOpts.onSuccess?.();

    // Test Previous button back to Step 2 then jump to Step 3
    await user.click(screen.getByRole('button', { name: 'Previous' }));
    expect(screen.getByText('Step 2: Requirement Checklist')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Questions/i }));

    // Step 3: Interview Questions (Prayer Coach gospel-sharing chips toggle on & off)
    expect(screen.getByText(/When was the last time you shared the gospel\?/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Best Decision Tract' }));
    await user.click(screen.getByRole('button', { name: 'Best Decision Tract' }));

    // Jump to Step 4: Closing & Recommendation and test Review Checklist button
    await user.click(screen.getByRole('button', { name: /Closing/i }));
    await user.click(screen.getByRole('button', { name: /Review Checklist/i }));
    expect(screen.getByText('Step 2: Requirement Checklist')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Closing/i }));

    await user.click(screen.getByRole('button', { name: 'Not Recommended' }));
    await user.click(screen.getByRole('button', { name: /Submit Interview Form/i }));
    expect(
      screen.getByText(
        /Please elaborate details in Remarks when the applicant is Not Recommended/i,
      ),
    ).toBeInTheDocument();

    await user.type(
      screen.getByPlaceholderText(/Summarize overall impression/i),
      'Needs more time in DGroup.',
    );
    await user.click(screen.getByRole('button', { name: /Submit Interview Form/i }));

    const lastCall = mockSaveMutate.mock.calls[mockSaveMutate.mock.calls.length - 1];
    expect(lastCall[0]).toMatchObject({
      mode: 'submit',
      recommendation: 'not_recommended',
      overall_remarks: 'Needs more time in DGroup.',
    });
    const submitOpts = lastCall[1] as { onSuccess?: () => void };
    submitOpts.onSuccess?.();

    // Back button returns to assignments page
    await user.click(screen.getByRole('button', { name: /Back to previous page/i }));
    expect(screen.getByText('Assignments Page')).toBeInTheDocument();
  });

  it('supports loading states, multi-attempt switching, and role-specific toggle for non-Prayer Coach', async () => {
    const user = userEvent.setup();
    mockAdminAuthState.isLoading = true;
    const { unmount } = renderWizard();
    expect(screen.queryByText('Step 1: Prep & Setup')).not.toBeInTheDocument();
    unmount();

    mockAdminAuthState.isLoading = false;
    mockAssignmentDetailState.isLoading = true;
    const { unmount: unmount2 } = renderWizard();
    expect(screen.queryByText('Step 1: Prep & Setup')).not.toBeInTheDocument();
    unmount2();

    mockAssignmentDetailState.isLoading = false;
    mockAssignmentDetailState.data = {
      ...mockAssignmentDetail,
      application: { ...mockApplication, desired_role: 'Backroom Support' },
      transactions: [
        mockStep2Tx,
        { ...mockStep2Tx, id: 'tx-2', attempt_number: 2, created_at: '2026-12-28T05:00:00Z' },
      ],
    };

    renderWizard();
    await user.click(screen.getByRole('button', { name: 'Attempt #1' }));
    await user.click(screen.getByRole('button', { name: 'Attempt #2' }));
    await user.click(screen.getByRole('button', { name: /Questions/i }));
    await user.click(screen.getByRole('button', { name: /Show Prayer Coach \/ Sharer Section/i }));
    expect(screen.getByText(/When was the last time you shared the gospel\?/i)).toBeInTheDocument();
  });

  it('renders read-only mode for Read-only Recruitment Reviewers', async () => {
    const user = userEvent.setup();
    mockAdminAuthState.can.mockImplementation((perm) => Array.isArray(perm));
    const submittedSheet: RecruitmentInterviewSheet = {
      id: 'sheet-1',
      application_id: mockApplication.id,
      attempt_number: 1,
      status: 'submitted',
      interviewer_user_id: null,
      interviewer_name: 'Test Coach',
      interview_date: '2026-12-28T01:45:00Z',
      checklist_responses: { glc1_completed: { answer: 'yes', remarks: 'Verified' } },
      question_responses: {},
      show_role_specific_sections: false,
      recommendation: 'recommended',
      overall_remarks: 'Ready to serve',
      submitted_at: '2026-12-28T02:00:00Z',
      submitted_by: null,
      created_at: '2026-12-28T01:00:00Z',
      updated_at: '2026-12-28T02:00:00Z',
      updated_by: null,
    };
    mockAdminDetailState.data = {
      ...mockAssignmentDetail,
      interview_sheets: [submittedSheet],
    };

    renderWizard();
    expect(screen.queryByRole('button', { name: /Save Draft/i })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Closing/i }));
    expect(
      screen.queryByRole('button', { name: /Submit Interview Form/i }),
    ).not.toBeInTheDocument();
    expect(screen.getByText(/Current Saved: Recommended/i)).toBeInTheDocument();
  });

  it('shows live Submission Readiness Summary with missing required fields and jumps to Step 1', async () => {
    const user = userEvent.setup();
    mockAssignmentDetailState.data = {
      ...mockAssignmentDetail,
      transactions: [{ ...mockStep2Tx, assigned_reviewer_name: null }],
    };

    renderWizard();

    // Jump straight to Step 4 without filling Interviewer Name, Checklist, or Recommendation
    await user.click(screen.getByRole('button', { name: /Closing/i }));
    expect(screen.getByText('Submission Readiness Summary')).toBeInTheDocument();
    expect(screen.getByText('3 Required Missing')).toBeInTheDocument();

    // Review Questions jump button works
    await user.click(screen.getByRole('button', { name: /Review Questions/i }));
    expect(screen.getByText('Step 3: Interview Questions')).toBeInTheDocument();

    // Back to Step 4 and click Submit -> FormErrorSummary with Go to Step 1
    await user.click(screen.getByRole('button', { name: /Closing/i }));
    await user.click(screen.getByRole('button', { name: /Submit Interview Form/i }));
    expect(screen.getByText('Name of Interviewer (Step 1) is required.')).toBeInTheDocument();
    expect(
      screen.getByText(/Complete all 10 Requirement Checklist items in Step 2/i),
    ).toBeInTheDocument();

    // Jump to Step 1 via the Go to Step 1 button
    const goToStep1Buttons = screen.getAllByRole('button', { name: 'Go to Step 1' });
    await user.click(goToStep1Buttons[0]);
    expect(screen.getByText('Step 1: Prep & Setup')).toBeInTheDocument();

    // Fill interviewer name, complete all checklist items in Step 2, return to Step 4, select Recommended -> Ready to Submit
    await user.type(screen.getByPlaceholderText(/Coach Maria Santos/i), 'Test Coach Ready');
    await user.click(screen.getByRole('button', { name: /Checklist/i }));
    for (const btn of screen.getAllByRole('button', { name: 'Yes' })) {
      await user.click(btn);
    }
    await user.click(screen.getByRole('button', { name: /Closing/i }));
    await user.click(screen.getByRole('button', { name: 'Recommended' }));
    expect(screen.getByText('Ready to Submit')).toBeInTheDocument();
  });
});
