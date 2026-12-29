import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ROUTE_PATHS } from '@/config/constants';
import type {
  MyRecruitmentAssignment,
  MyRecruitmentAssignmentDetail,
} from '@/lib/domain/recruitment';

import {
  formatAssignmentDateTime,
  formatPersonDisplayName,
  getAssignmentStatusBadge,
} from '../components/utils';
import { MyAssignmentsPage } from '../index';

const {
  mockUseAdminAuthQuery,
  mockUseMyRecruitmentAssignmentsQuery,
  mockUseMyRecruitmentAssignmentDetailQuery,
  mockUseAddRecruiterNoteMutation,
  mockUseUpdateRecruitmentStageMutation,
  mockUseIsMobileViewport,
} = vi.hoisted(() => ({
  mockUseAdminAuthQuery: vi.fn(),
  mockUseMyRecruitmentAssignmentsQuery: vi.fn(),
  mockUseMyRecruitmentAssignmentDetailQuery: vi.fn(),
  mockUseAddRecruiterNoteMutation: vi.fn(),
  mockUseUpdateRecruitmentStageMutation: vi.fn(),
  mockUseIsMobileViewport: vi.fn(() => false),
}));

vi.mock('@/hooks/domain/auth', () => ({
  useAdminAuthQuery: () => mockUseAdminAuthQuery(),
}));

vi.mock('@/hooks/domain/recruitment', () => ({
  useMyRecruitmentAssignmentsQuery: (enabled?: boolean) =>
    mockUseMyRecruitmentAssignmentsQuery(enabled),
  useMyRecruitmentAssignmentDetailQuery: (applicationId?: string, enabled?: boolean) =>
    mockUseMyRecruitmentAssignmentDetailQuery(applicationId, enabled),
  useAddRecruiterNoteMutation: () => mockUseAddRecruiterNoteMutation(),
  useSaveRecruitmentInterviewMutation: () => ({ mutate: vi.fn(), isPending: false }),
  useUpdateRecruitmentStageMutation: () => mockUseUpdateRecruitmentStageMutation(),
  useRecruitmentSettingsQuery: () => ({ data: null }),
}));

vi.mock('@/hooks/utils', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/hooks/utils')>();
  return {
    ...actual,
    useIsMobileViewport: () => mockUseIsMobileViewport(),
  };
});

vi.mock('@/hooks/domain/members/queries/useMemberAvatarQuery', () => ({
  useMemberAvatarQuery: () => ({ data: null }),
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

const mockAssignments: MyRecruitmentAssignment[] = [
  {
    transaction_id: 'tx-interview-1',
    application_id: 'app-1',
    step_number: 2,
    step_key: 'interview',
    attempt_number: 1,
    transaction_status: 'scheduled',
    assignment_bucket: 'upcoming',
    scheduled_at: '2026-12-29T02:00:00Z',
    completed_at: null,
    assigned_reviewer_name: 'Test Coach',
    applicant_full_name: 'Test Applicant One',
    applicant_nickname: 'Test Nick One',
    applicant_email: 'applicant1@example.com',
    applicant_phone: '09171234567',
    applicant_avatar_object_key: null,
    desired_role: 'Prayer Coach',
    confirmed_role: null,
    application_status: 'active',
    current_step: 2,
    application_type: 'new',
    survey_score: 18,
    survey_total: 20,
    notes_count: 1,
  },
  {
    transaction_id: 'tx-eval-2',
    application_id: 'app-2',
    step_number: 5,
    step_key: 'evaluation',
    attempt_number: 2,
    transaction_status: 'completed',
    assignment_bucket: 'completed',
    scheduled_at: '2026-12-20T02:00:00Z',
    completed_at: '2026-12-20T04:00:00Z',
    assigned_reviewer_name: 'Test Coach',
    applicant_full_name: 'Test Applicant Two',
    applicant_nickname: '',
    applicant_email: 'applicant2@example.com',
    applicant_phone: '09181234567',
    applicant_avatar_object_key: null,
    desired_role: 'Usher',
    confirmed_role: 'Usher',
    application_status: 'active',
    current_step: 6,
    application_type: 'new',
    survey_score: 20,
    survey_total: 20,
    notes_count: 2,
  },
];

const mockDetail: MyRecruitmentAssignmentDetail = {
  application: {
    id: 'app-1',
    auth_user_id: null,
    email: 'applicant1@example.com',
    first_name: 'Test First',
    middle_name: null,
    last_name: 'Test Last',
    full_name: 'Test Applicant One',
    nickname: 'Test Nick One',
    phone: '09171234567',
    date_of_birth: '1995-05-10',
    gender: 'Female',
    life_stage: 'Singles',
    avatar_object_key: null,
    desired_role: 'Prayer Coach',
    confirmed_role: null,
    personal_details: {
      occupation: 'Designer',
      company_name: 'Studio',
    },
    emergency_contact: {
      name: 'Jose Clara',
      phone: '09170000000',
      relation: 'Brother',
    },
    application_history: {
      is_first_time_applicant: true,
    },
    spiritual_background: {
      ccf_member_since: '2020-01-01',
      glc1_status: 'Completed',
      glc2_status: 'Ongoing',
    },
    dgroup_info: {
      is_constant_attendee: true,
      member_since: '2021-01-01',
      leader_name: 'Leader Ana',
      leader_email: 'ana@example.com',
      leader_phone: '09179999999',
      is_dgroup_leader: false,
    },
    applicant_attested_at: '2026-12-01T00:00:00Z',
    survey_answers: { q1: 'true', q2: 'false' },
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
  },
  transactions: [],
  step_notes: [
    {
      id: 'note-1',
      application_id: 'app-1',
      step_number: 2,
      attempt_number: 1,
      author_name: 'Admin Reviewer',
      content: 'Prepared interview questions.',
      created_at: '2026-12-27T08:00:00Z',
    },
    {
      id: 'note-2',
      application_id: 'app-1',
      step_number: 3,
      attempt_number: 1,
      author_name: 'Orientation Lead',
      content: 'Orientation handout ready.',
      created_at: '2026-12-27T09:00:00Z',
    },
  ],
  survey_questions: [
    {
      id: 'sq-1',
      field_key: 'q1',
      label: 'Salvation is by grace through faith.',
      field_type: 'radio',
      is_required: true,
      correct_answer: 'true',
    },
    {
      id: 'sq-2',
      field_key: 'q2',
      label: 'Scripture is inspired by God.',
      field_type: 'radio',
      is_required: true,
      correct_answer: 'true',
      explanation: '2 Timothy 3:16',
    },
  ],
  dgroup_endorsement: null,
  assigned_steps: [2],
};

function LoginDestination() {
  const location = useLocation();
  return <div data-testid="login-redirect">{`${location.pathname}${location.search}`}</div>;
}

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[ROUTE_PATHS.assignments]}>
        <Routes>
          <Route path={ROUTE_PATHS.assignments} element={<MyAssignmentsPage />} />
          <Route path={ROUTE_PATHS.login} element={<LoginDestination />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('MyAssignmentsPage', () => {
  const mockAddNoteMutate = vi.fn();

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  beforeEach(() => {
    mockUseIsMobileViewport.mockReturnValue(false);
    mockUseAdminAuthQuery.mockReturnValue({
      data: {
        isAuthenticated: false,
        adminRole: null,
        session: { user: { id: 'auth-1', email: 'coach@example.com' } },
      },
      can: () => false,
      isLoading: false,
    });
    mockUseMyRecruitmentAssignmentsQuery.mockReturnValue({
      data: mockAssignments,
      isLoading: false,
      isError: false,
      error: null,
    });
    mockUseMyRecruitmentAssignmentDetailQuery.mockReturnValue({
      data: mockDetail,
      isLoading: false,
      isError: false,
      error: null,
    });
    mockUseAddRecruiterNoteMutation.mockReturnValue({
      mutate: mockAddNoteMutate,
      isPending: false,
    });
    mockUseUpdateRecruitmentStageMutation.mockReturnValue({
      mutate: vi.fn(),
      isPending: false,
    });
  });

  it('redirects unauthenticated users to login with redirect param', () => {
    mockUseAdminAuthQuery.mockReturnValue({
      data: { isAuthenticated: false, adminRole: null, session: null },
      can: () => false,
      isLoading: false,
    });

    renderPage();

    expect(screen.getByTestId('login-redirect')).toHaveTextContent(
      '/login?redirect=%2Fassignments',
    );
  });

  it('defaults to Upcoming assignments and filters by Completed and All', () => {
    renderPage();

    expect(screen.getByText('Test Applicant One')).toBeInTheDocument();
    expect(screen.queryByText('Test Applicant Two')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Completed' }));
    expect(screen.getByText('Test Applicant Two')).toBeInTheDocument();
    expect(screen.queryByText('Test Applicant One')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'All' }));
    expect(screen.getByText('Test Applicant One')).toBeInTheDocument();
    expect(screen.getByText('Test Applicant Two')).toBeInTheDocument();
  });

  it('filters by recruitment step and search term', () => {
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'All' }));

    fireEvent.click(screen.getByLabelText('Recruitment Step'));
    fireEvent.click(screen.getByRole('option', { name: 'Step 5: Evaluation' }));
    expect(screen.getByText('Test Applicant Two')).toBeInTheDocument();
    expect(screen.queryByText('Test Applicant One')).not.toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Recruitment Step'));
    fireEvent.click(screen.getByRole('option', { name: 'All Steps' }));
    fireEvent.change(screen.getByPlaceholderText('Search applicant or role...'), {
      target: { value: 'prayer' },
    });
    expect(screen.getByText('Test Applicant One')).toBeInTheDocument();
    expect(screen.queryByText('Test Applicant Two')).not.toBeInTheDocument();
  });

  it('opens AssignmentDetailDialog, switches tabs, and allows adding a recruiter note', () => {
    mockAddNoteMutate.mockImplementation(
      (
        _payload: unknown,
        callbacks?: { onSuccess?: () => void; onError?: (err: Error) => void },
      ) => {
        callbacks?.onSuccess?.();
      },
    );

    renderPage();

    fireEvent.click(screen.getByRole('button', { name: /View/i }));

    expect(screen.getByText('Prepared interview questions.')).toBeInTheDocument();

    // Post a new note (success path)
    fireEvent.change(screen.getByLabelText('Add Recruiter Note'), {
      target: { value: 'Strong heart for prayer ministry.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Add Note/i }));

    expect(mockAddNoteMutate).toHaveBeenCalledWith(
      {
        application_id: 'app-1',
        step_number: 2,
        content: 'Strong heart for prayer ministry.',
      },
      expect.any(Object),
    );

    // Post a new note (error path)
    mockAddNoteMutate.mockImplementationOnce(
      (
        _payload: unknown,
        callbacks?: { onSuccess?: () => void; onError?: (err: Error) => void },
      ) => {
        callbacks?.onError?.(new Error('Save failed'));
      },
    );
    fireEvent.change(screen.getByLabelText('Add Recruiter Note'), {
      target: { value: 'Follow-up note' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Add Note/i }));

    // Switch to Applicant Profile tab (read-only)
    fireEvent.click(screen.getByRole('tab', { name: 'Applicant Profile' }));
    expect(screen.getByText('Demographics & Work')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Edit Details/i })).not.toBeInTheDocument();

    // Switch to Biblical Survey tab and toggle All Questions
    fireEvent.click(screen.getByRole('tab', { name: 'Biblical Survey' }));
    expect(screen.getByText('Doctrinal Survey Score')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'All Questions' }));
    expect(screen.getByText('Salvation is by grace through faith.')).toBeInTheDocument();

    // Close dialog
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByText('Doctrinal Survey Score')).not.toBeInTheDocument();
  });

  it('covers completed assignment detail, loading spinner, empty notes, and pending note composer', () => {
    mockUseMyRecruitmentAssignmentDetailQuery.mockReturnValue({
      data: undefined,
      isLoading: true,
      isError: false,
      error: null,
    });
    const { unmount } = renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Completed' }));
    fireEvent.click(screen.getByRole('button', { name: /View/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    unmount();

    mockUseMyRecruitmentAssignmentDetailQuery.mockReturnValue({
      data: {
        ...mockDetail,
        step_notes: [],
      },
      isLoading: false,
      isError: false,
      error: null,
    });
    mockUseAddRecruiterNoteMutation.mockReturnValue({
      mutate: mockAddNoteMutate,
      isPending: true,
    });
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Completed' }));
    fireEvent.click(screen.getByRole('button', { name: /View/i }));
    expect(screen.getByText('Completed At')).toBeInTheDocument();
    expect(screen.getByText('No recruiter notes recorded for this step yet.')).toBeInTheDocument();
    expect(screen.getByText('Posting Note...')).toBeInTheDocument();
  });

  it('shows other-step notes, handles detail loading/error, and opens from table row click', () => {
    renderPage();

    fireEvent.click(screen.getByText('Test Applicant One'));
    expect(screen.getByText('Notes from Other Steps')).toBeInTheDocument();
    expect(screen.getByText('Orientation handout ready.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    mockUseMyRecruitmentAssignmentDetailQuery.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      error: new Error('Unable to load detail'),
    });

    fireEvent.click(screen.getByRole('button', { name: /View/i }));
    expect(screen.getByText('Unable to load detail')).toBeInTheDocument();
  });

  it('renders auth loading, list error, and empty states', () => {
    mockUseAdminAuthQuery.mockReturnValue({
      data: null,
      can: () => false,
      isLoading: true,
    });
    const { unmount } = renderPage();
    expect(screen.getByText('Loading your assignments...')).toBeInTheDocument();
    unmount();

    mockUseAdminAuthQuery.mockReturnValue({
      data: {
        isAuthenticated: false,
        adminRole: null,
        session: { user: { id: 'auth-1', email: 'coach@example.com' } },
      },
      can: () => false,
      isLoading: false,
    });
    mockUseMyRecruitmentAssignmentsQuery.mockReturnValue({
      data: [],
      isLoading: false,
      isError: true,
      error: new Error('Network error'),
    });
    const { unmount: unmountErr } = renderPage();
    expect(screen.getByText('Network error')).toBeInTheDocument();
    unmountErr();

    mockUseMyRecruitmentAssignmentsQuery.mockReturnValue({
      data: [],
      isLoading: false,
      isError: false,
      error: null,
    });
    renderPage();
    expect(
      screen.getByText('You have no upcoming recruitment assignments right now.'),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Completed' }));
    expect(
      screen.getByText('You have no completed recruitment assignments yet.'),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'All' }));
    expect(
      screen.getByText('You have not been assigned to any recruitment sessions yet.'),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText('Search applicant or role...'), {
      target: { value: 'missing' },
    });
    expect(
      screen.getByText('No recruitment assignments match your current filters.'),
    ).toBeInTheDocument();
  });

  it('renders mobile cards on mobile viewports and opens detail dialog', () => {
    mockUseIsMobileViewport.mockReturnValue(true);

    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'All' }));
    expect(screen.getByText('Test Applicant One')).toBeInTheDocument();
    expect(screen.getByText('Test Applicant Two')).toBeInTheDocument();
    expect(screen.getByText('Attempt #2')).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: /View Details & Notes/i })[0]);
    expect(screen.getByText('Prepared interview questions.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /Interview Form/i }));
    expect(screen.getByText('Interview Evaluation')).toBeInTheDocument();
  });

  it('displays Draft Saved and Submitted interview badges in Step 2 assignment detail', () => {
    const baseSheet = {
      id: '44444444-4444-4444-8444-444444444444',
      application_id: 'app-1',
      attempt_number: 1,
      status: 'draft' as const,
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

    mockUseMyRecruitmentAssignmentDetailQuery.mockReturnValue({
      data: { ...mockDetail, interview_sheets: [baseSheet] },
      isLoading: false,
      isError: false,
      error: null,
    });
    const { unmount } = renderPage();
    fireEvent.click(screen.getAllByRole('button', { name: 'View' })[0]);
    expect(screen.getByText('Draft Saved')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Open Interview Wizard/i })).toBeInTheDocument();
    unmount();

    mockUseMyRecruitmentAssignmentDetailQuery.mockReturnValue({
      data: {
        ...mockDetail,
        interview_sheets: [{ ...baseSheet, status: 'submitted', recommendation: 'recommended' }],
      },
      isLoading: false,
      isError: false,
      error: null,
    });
    renderPage();
    fireEvent.click(screen.getAllByRole('button', { name: 'View' })[0]);
    expect(screen.getByText('Submitted')).toBeInTheDocument();
  });

  it('shows Step 5 Evaluation Form CTA, tab, and status badges for Prayer Coach assignments', () => {
    const step5Assignment = {
      ...mockAssignments[0],
      step_number: 5 as const,
      step_key: 'evaluation' as const,
      desired_role: 'Prayer Coach' as const,
      confirmed_role: 'Prayer Coach' as const,
      current_step: 5 as const,
    };
    mockUseMyRecruitmentAssignmentsQuery.mockReturnValue({
      data: [step5Assignment],
      isLoading: false,
      isError: false,
      error: null,
    });
    const baseEvalSheet = {
      id: 'eval-sheet-1',
      application_id: 'app-1',
      attempt_number: 1,
      role: 'Prayer Coach',
      status: 'submitted' as const,
      evaluator_user_id: 'user-1',
      evaluator_name: 'Test Coach',
      evaluation_date: '2026-12-29T09:00:00Z',
      metadata_responses: { number_of_visitors: 2 },
      criterion_ratings: { greeting_1: 4 as const },
      total_score: 4,
      rated_items_count: 1,
      computed_rating: 4,
      computed_recommendation: 'passed' as const,
      recommendation: 'passed' as const,
      comments: 'Great work',
      submitted_at: '2026-12-29T09:30:00Z',
      submitted_by: 'user-1',
      created_at: '2026-12-29T09:00:00Z',
      updated_at: '2026-12-29T09:30:00Z',
      updated_by: 'user-1',
    };
    mockUseMyRecruitmentAssignmentDetailQuery.mockReturnValue({
      data: {
        ...mockDetail,
        application: {
          ...mockDetail.application,
          desired_role: 'Prayer Coach',
          confirmed_role: 'Prayer Coach',
          current_step: 5,
        },
        evaluation_sheets: [baseEvalSheet],
        assigned_steps: [5],
      },
      isLoading: false,
      isError: false,
      error: null,
    });

    const { unmount } = renderPage();
    fireEvent.click(screen.getAllByRole('button', { name: 'View' })[0]);
    expect(screen.getByText('Evaluation Form (Prayer Coach):')).toBeInTheDocument();
    expect(screen.getByText('Rating 4.00')).toBeInTheDocument();
    expect(screen.getByText('PASSED (P)')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Evaluation Form' }));
    expect(screen.getByText('Evaluation Report for Prayer Coach')).toBeInTheDocument();
    unmount();

    mockUseMyRecruitmentAssignmentDetailQuery.mockReturnValue({
      data: {
        ...mockDetail,
        application: {
          ...mockDetail.application,
          desired_role: 'Prayer Coach',
          confirmed_role: 'Prayer Coach',
          current_step: 5,
        },
        evaluation_sheets: [{ ...baseEvalSheet, status: 'draft', recommendation: null }],
        assigned_steps: [5],
      },
      isLoading: false,
      isError: false,
      error: null,
    });
    renderPage();
    fireEvent.click(screen.getAllByRole('button', { name: 'View' })[0]);
    expect(screen.getByText('Draft Saved')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Open Evaluation Wizard/i }));
  });

  it('formats assignment dates and statuses for edge cases', () => {
    expect(formatAssignmentDateTime(null)).toBe('Not yet scheduled');
    expect(formatAssignmentDateTime('not-a-date')).toBe('not-a-date');
    expect(formatPersonDisplayName('TEST ALL CAPS')).toBe('Test All Caps');
    expect(formatPersonDisplayName('test lower')).toBe('Test Lower');
    expect(formatPersonDisplayName('Test MixedCase')).toBe('Test MixedCase');
    expect(formatPersonDisplayName('   ')).toBe('');
    expect(
      getAssignmentStatusBadge({
        ...mockAssignments[0],
        transaction_status: 'in_progress',
      }),
    ).toEqual({ label: 'In Progress', variant: 'accent' });
    expect(
      getAssignmentStatusBadge({
        ...mockAssignments[0],
        transaction_status: 'pending',
      }),
    ).toEqual({ label: 'Pending', variant: 'outline' });
  });
});
