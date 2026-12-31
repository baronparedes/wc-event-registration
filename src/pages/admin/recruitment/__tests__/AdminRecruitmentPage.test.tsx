import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { RecruitmentApplication } from '@/lib/domain/recruitment';

import { AdminRecruitmentPage } from '../index';

const mockApplication: RecruitmentApplication = {
  id: 'app-uuid-1',
  auth_user_id: null,
  email: 'maria.santos@example.com',
  first_name: 'Test Maria',
  middle_name: null,
  last_name: 'Test Santos',
  full_name: 'Test Maria Santos',
  nickname: 'Test Mars',
  phone: '09171234567',
  date_of_birth: '1996-03-20',
  gender: 'Female',
  life_stage: 'Single',
  avatar_object_key: null,
  desired_role: 'Prayer Coach',
  confirmed_role: 'Prayer Coach',
  personal_details: {
    occupation: 'Accountant',
    company_name: 'Audit Co',
    wedding_anniversary: null,
  },
  emergency_contact: {
    name: 'Test Jose Santos',
    phone: '09181234567',
    relation: 'Father',
  },
  application_history: {
    is_first_time_applicant: true,
    previous_application_notes: null,
  },
  spiritual_background: {
    ccf_member_since: '2019 Jan',
    other_ministries: null,
    glc1_status: 'Completed',
    glc2_status: 'Completed',
  },
  dgroup_info: {
    is_constant_attendee: true,
    member_since: '2018 Jun',
    leader_name: 'Test Grace Leader',
    leader_email: 'grace@example.com',
    leader_phone: '09191234567',
    is_dgroup_leader: false,
    leader_since: null,
    dgroup_member_count: null,
  },
  applicant_attested_at: '2026-11-01T10:00:00+08:00',
  survey_answers: { survey_q1: 'true' },
  survey_score: 19,
  survey_total: 20,
  current_step: 3,
  status: 'active',
  dgroup_approval_id: 'approval-1',
  vmt_registered: false,
  ccf_vmt_id: null,
  ccf_vmt_date: null,
  vmt_registered_at: null,
  vmt_verified_by: null,
  service_commitments: { first_sunday: ['9AM'] },
  assigned_rfid_member_id: null,
  promoted_user_id: null,
  deployed_at: null,
  created_at: '2026-11-01T08:00:00+08:00',
  updated_at: '2026-11-01T08:00:00+08:00',
};

const mockInfiniteQueryState: {
  items: RecruitmentApplication[];
  isLoading: boolean;
  isError: boolean;
  error: Error | null;
} = {
  items: [mockApplication],
  isLoading: false,
  isError: false,
  error: null,
};

vi.mock('@/hooks/domain/recruitment', () => ({
  useAdminRecruitmentApplicationsInfiniteQuery: () => ({
    data: {
      pages: [
        {
          items: mockInfiniteQueryState.items,
          totalCount: mockInfiniteQueryState.items.length,
          hasMore: false,
          nextCursor: null,
          totalPages: 1,
        },
      ],
    },
    isLoading: mockInfiniteQueryState.isLoading,
    isError: mockInfiniteQueryState.isError,
    error: mockInfiniteQueryState.error,
    hasNextPage: false,
    isFetchingNextPage: false,
    fetchNextPage: vi.fn(),
  }),
  useAdminRecruitmentApplicationDetailQuery: () => ({
    data: {
      application: mockApplication,
      transactions: [],
    },
    isLoading: false,
  }),
  useUpdateRecruitmentStageMutation: () => ({
    mutate: vi.fn(),
    isPending: false,
  }),
  useAddRecruiterNoteMutation: () => ({
    mutate: vi.fn(),
    isPending: false,
  }),
  useDeployRecruitmentApplicantMutation: () => ({
    mutate: vi.fn(),
    isPending: false,
  }),
  useRecruitmentSettingsQuery: () => ({
    data: {
      survey_questions: [],
    },
    isLoading: false,
  }),
  useReviewerUsersQuery: () => ({
    data: [
      {
        id: 'user-1',
        name: 'Test Pastor John',
        full_name: 'Test Pastor John',
        nickname: null,
        email: 'john@example.com',
        role: 'OIC',
        avatar_object_key: null,
      },
    ],
    isLoading: false,
    isFetching: false,
  }),
  useReviewerUserByIdQuery: () => ({
    data: {
      id: 'user-1',
      name: 'Test Pastor John',
      full_name: 'Test Pastor John',
      nickname: null,
      email: 'john@example.com',
      role: 'OIC',
      avatar_object_key: null,
    },
    isLoading: false,
  }),
  useEligibleOrientationApplicantsQuery: () => ({
    data: [],
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
  }),
  useBatchScheduleOrientationMutation: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
  }),
  useBatchCompletableApplicantsQuery: () => ({
    data: [],
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
  }),
  useBatchCompleteRecruitmentStepMutation: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
  }),
  useAgentReviewersQuery: () => ({
    data: [],
    isLoading: false,
  }),
  useRecruitmentAgentQueueQuery: () => ({
    data: {
      latestRun: null,
      proposals: [],
      pendingCount: 2,
    },
    isLoading: false,
    isError: false,
    error: null,
  }),
  useRunRecruitmentAgentMutation: () => ({
    mutate: vi.fn(),
    isPending: false,
  }),
  useResolveRecruitmentAgentProposalMutation: () => ({
    mutate: vi.fn(),
    isPending: false,
  }),
}));

vi.mock('@/hooks/domain/auth', () => ({
  useAdminAuthQuery: () => ({
    can: () => true,
    user: { id: 'admin-1' },
    adminRole: 'admin',
    isAuthenticated: true,
  }),
  useApproverUsersQuery: () => ({
    data: [{ auth_user_id: 'user-1', name: 'Test Pastor John', role: 'admin' }],
  }),
}));

function renderWithRouter(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('AdminRecruitmentPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders applicant in desktop table with avatar and details', () => {
    renderWithRouter(<AdminRecruitmentPage />);

    expect(screen.getByText('Test Maria Santos (Test Mars)')).toBeInTheDocument();
    expect(screen.getByText('maria.santos@example.com')).toBeInTheDocument();
    expect(screen.getByText('Prayer Coach')).toBeInTheDocument();
    expect(screen.getByText('Step 3')).toBeInTheDocument();
    expect(screen.getByText('19 / 20')).toBeInTheDocument();
  });

  it('opens review dialog when Review button is clicked', async () => {
    const user = userEvent.setup();
    renderWithRouter(<AdminRecruitmentPage />);

    const reviewButton = screen.getByRole('button', { name: /review/i });
    await user.click(reviewButton);

    // Dialog title and unified sidebar sections should appear
    expect(
      screen.getByRole('heading', { name: 'Test Maria Santos (Test Mars)' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/9-step pipeline/i)).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /^interview$/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /biblical survey/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /applicant profile/i })).toBeInTheDocument();
  });

  it('renders page tabs and status filter buttons and switches on click', async () => {
    const user = userEvent.setup();
    renderWithRouter(<AdminRecruitmentPage />);

    const pipelineTab = screen.getByRole('tab', { name: /^pipeline$/i });
    const agentTab = screen.getByRole('tab', { name: /hub ai agent/i });
    expect(pipelineTab).toHaveAttribute('aria-selected', 'true');
    expect(agentTab).toHaveAttribute('aria-selected', 'false');

    const activeBtn = screen.getByRole('button', { name: /^active$/i });
    const deployedBtn = screen.getByRole('button', { name: /^deployed$/i });
    expect(activeBtn).toHaveAttribute('aria-pressed', 'true');
    expect(deployedBtn).toHaveAttribute('aria-pressed', 'false');

    await user.click(deployedBtn);
    expect(deployedBtn).toHaveAttribute('aria-pressed', 'true');
    expect(activeBtn).toHaveAttribute('aria-pressed', 'false');

    await user.click(agentTab);
    expect(agentTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('heading', { name: /hub ai recruitment agent/i })).toBeInTheDocument();

    await user.click(pipelineTab);
    expect(pipelineTab).toHaveAttribute('aria-selected', 'true');

    // Exercise search, step, and role filter inputs
    const searchInput = screen.getByPlaceholderText(/search by name, nickname, email, phone/i);
    await user.type(searchInput, 'Maria');

    const stepTrigger = screen.getByRole('button', { name: /filter by step/i });
    await user.click(stepTrigger);
    await user.click(screen.getByRole('option', { name: /step 3/i }));

    const roleTrigger = screen.getByRole('button', { name: /filter by role/i });
    await user.click(roleTrigger);
    await user.click(screen.getByRole('option', { name: /^prayer coach$/i }));
  });

  it('opens Override Details from Actions menu and handles dialog close & Export CSV', async () => {
    const user = userEvent.setup();
    renderWithRouter(<AdminRecruitmentPage />);

    // Close applicant detail dialog
    await user.click(screen.getByRole('button', { name: /review/i }));
    await user.click(screen.getAllByRole('button', { name: /close/i })[0]);

    // Open Actions menu and click Override Details
    await user.click(screen.getByRole('button', { name: /^actions$/i }));
    await user.click(screen.getByRole('button', { name: /override details/i }));

    // Open & close Schedule Orientation and Batch Complete dialogs
    await user.click(screen.getByRole('button', { name: /schedule orientation/i }));
    await user.click(screen.getByRole('button', { name: /cancel/i }));
  });

  it('opens Schedule Orientation dialog when Schedule Orientation button is clicked', async () => {
    const user = userEvent.setup();
    renderWithRouter(<AdminRecruitmentPage />);

    const scheduleButton = screen.getByRole('button', { name: /schedule orientation/i });
    await user.click(scheduleButton);

    expect(screen.getByRole('heading', { name: 'Schedule Orientation' })).toBeInTheDocument();
  });

  it('shows secondary utilities inside the Actions dropdown menu', async () => {
    const user = userEvent.setup();
    renderWithRouter(<AdminRecruitmentPage />);

    await user.click(screen.getByRole('button', { name: /^actions$/i }));

    expect(screen.getByRole('button', { name: /export csv/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /import legacy csv/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /recruitment settings/i })).toBeInTheDocument();
  });

  it('opens Batch Mark Complete dialog when Batch Complete button is clicked', async () => {
    const user = userEvent.setup();
    renderWithRouter(<AdminRecruitmentPage />);

    await user.click(screen.getByRole('button', { name: /batch complete/i }));

    expect(screen.getByRole('heading', { name: 'Batch Mark Complete' })).toBeInTheDocument();
  });

  it('triggers Actions menu items for Import Legacy CSV and Recruitment Settings', async () => {
    const user = userEvent.setup();
    renderWithRouter(<AdminRecruitmentPage />);

    await user.click(screen.getByRole('button', { name: /^actions$/i }));
    await user.click(screen.getByRole('button', { name: /import legacy csv/i }));

    await user.click(screen.getByRole('button', { name: /^actions$/i }));
    await user.click(screen.getByRole('button', { name: /recruitment settings/i }));
  });

  it('auto-opens applicant detail dialog when applicationId query param is present', () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/admin/recruitment?applicationId=app-uuid-1']}>
          <AdminRecruitmentPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getAllByText(/Test Maria Santos/i).length).toBeGreaterThanOrEqual(1);
  });

  it('renders loading, error, and empty states cleanly', () => {
    mockInfiniteQueryState.isLoading = true;
    const { unmount } = renderWithRouter(<AdminRecruitmentPage />);
    expect(screen.queryByText(/Test Maria Santos/i)).not.toBeInTheDocument();
    unmount();

    mockInfiniteQueryState.isLoading = false;
    mockInfiniteQueryState.isError = true;
    mockInfiniteQueryState.error = new Error('Network error');
    const errView = renderWithRouter(<AdminRecruitmentPage />);
    expect(screen.getByText('Network error')).toBeInTheDocument();
    errView.unmount();

    mockInfiniteQueryState.isError = false;
    mockInfiniteQueryState.error = null;
    mockInfiniteQueryState.items = [];
    const emptyView = renderWithRouter(<AdminRecruitmentPage />);
    expect(screen.getByText('No applicants found')).toBeInTheDocument();
    emptyView.unmount();

    mockInfiniteQueryState.items = [mockApplication];
  });
});
