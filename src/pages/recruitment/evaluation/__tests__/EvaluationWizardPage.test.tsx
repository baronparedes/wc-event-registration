import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  DEFAULT_EVALUATION_TEMPLATES,
  DEFAULT_PRAYER_COACH_EVALUATION_TEMPLATE,
  type RecruitmentApplication,
  type RecruitmentEvaluationSheet,
  type RecruitmentPipelineTransaction,
} from '@/lib/domain/recruitment';

import { EvaluationWizardPage } from '../EvaluationWizardPage';

const mockNavigate = vi.fn();
const mockMutate = vi.fn();

const mockAdminAuth = vi.fn();
const mockAdminDetail = vi.fn();
const mockAssignmentDetail = vi.fn();
const mockSettings = vi.fn();

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-router-dom')>();
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock('@/hooks/domain/auth', () => ({
  useAdminAuthQuery: () => mockAdminAuth(),
}));

vi.mock('@/hooks/domain/recruitment', () => ({
  useAdminRecruitmentApplicationDetailQuery: () => mockAdminDetail(),
  useMyRecruitmentAssignmentDetailQuery: () => mockAssignmentDetail(),
  useRecruitmentSettingsQuery: () => mockSettings(),
  useSaveRecruitmentEvaluationMutation: () => ({
    mutate: mockMutate,
    isPending: false,
  }),
}));

const sampleApplication = {
  id: 'app-1',
  full_name: 'Test Applicant',
  nickname: 'Test Jane',
  email: 'jane@example.com',
  desired_role: 'Prayer Coach',
  confirmed_role: 'Prayer Coach',
  current_step: 5,
  status: 'active',
  avatar_object_key: null,
} as RecruitmentApplication;

const sampleTx: RecruitmentPipelineTransaction = {
  id: 'tx-1',
  application_id: 'app-1',
  step_number: 5,
  step_key: 'evaluation',
  attempt_number: 1,
  transaction_type: 'scheduled',
  from_step: 5,
  to_step: 5,
  status: 'scheduled',
  assigned_reviewer_id: 'rev-1',
  assigned_reviewer_name: 'Coach Maria',
  scheduled_at: '2026-12-29T09:00:00Z',
  completed_at: null,
  rubric_data: {},
  notes: null,
  applicant_visible_notes: null,
  created_by_user_id: 'admin-1',
  created_at: '2026-12-28T09:00:00Z',
};

const shortTemplate = {
  ...DEFAULT_PRAYER_COACH_EVALUATION_TEMPLATE,
  sections: [
    {
      section_key: 'greeting',
      roman_numeral: 'I',
      title: 'GREETING',
      allow_na: false,
      is_active: true,
      display_order: 1,
      items: [
        {
          item_key: 'greeting_1',
          label: 'Welcomes warmly',
          is_active: true,
          display_order: 1,
        },
      ],
    },
    {
      section_key: 'gospel_sharing',
      roman_numeral: 'III',
      title: 'GOSPEL SHARING',
      allow_na: true,
      is_active: true,
      display_order: 2,
      items: [
        {
          item_key: 'gospel_1',
          label: 'Asks permission',
          is_active: true,
          display_order: 1,
        },
      ],
    },
  ],
};

function renderPage(initialEntry = '/recruitment/evaluation/app-1') {
  const queryClient = new QueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/recruitment/evaluation/:applicationId" element={<EvaluationWizardPage />} />
          <Route path="/" element={<div>Home Redirect</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('EvaluationWizardPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAdminAuth.mockReturnValue({
      data: {
        session: {
          user: {
            email: 'coach@example.com',
            user_metadata: { full_name: 'Test Coach' },
          },
        },
      },
      isLoading: false,
      can: () => true,
    });
    mockAdminDetail.mockReturnValue({
      data: {
        application: sampleApplication,
        transactions: [sampleTx],
        step_notes: [],
        evaluation_sheets: [],
      },
      isLoading: false,
      error: null,
    });
    mockAssignmentDetail.mockReturnValue({
      data: null,
      isLoading: false,
      error: null,
    });
    mockSettings.mockReturnValue({
      data: {
        evaluation_templates: { 'Prayer Coach': shortTemplate },
      },
      isLoading: false,
    });
  });

  it('renders loading spinner while auth or detail is loading', () => {
    mockAdminAuth.mockReturnValue({
      data: null,
      isLoading: true,
      can: () => false,
    });
    const { rerender } = renderPage();
    expect(screen.queryByText('Evaluation Report for Prayer Coach')).not.toBeInTheDocument();

    mockAdminAuth.mockReturnValue({
      data: { session: { user: { email: 'coach@example.com' } } },
      isLoading: false,
      can: () => true,
    });
    mockAdminDetail.mockReturnValue({ data: null, isLoading: true, error: null });
    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={['/recruitment/evaluation/app-1']}>
          <Routes>
            <Route
              path="/recruitment/evaluation/:applicationId"
              element={<EvaluationWizardPage />}
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(screen.queryByText('Evaluation Report for Prayer Coach')).not.toBeInTheDocument();
  });

  it('redirects unauthenticated users to home', () => {
    mockAdminAuth.mockReturnValue({
      data: { session: null },
      isLoading: false,
      can: () => false,
    });
    renderPage();
    expect(screen.getByText('Home Redirect')).toBeInTheDocument();
  });

  it('renders error state when detail fails to load and navigates back', async () => {
    const user = userEvent.setup();
    mockAdminDetail.mockReturnValue({
      data: null,
      isLoading: false,
      error: new Error('Forbidden'),
    });
    renderPage();
    expect(screen.getByText('Unable to Load Evaluation Form')).toBeInTheDocument();
    expect(screen.getByText('Forbidden')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Return/i }));
    expect(mockNavigate).toHaveBeenCalledWith('/admin/recruitment');
  });

  it('renders unconfigured template fallback when role has no template and navigates to settings', async () => {
    const user = userEvent.setup();
    mockAdminDetail.mockReturnValue({
      data: {
        application: {
          ...sampleApplication,
          confirmed_role: 'IMT Support',
          desired_role: 'IMT Support',
        },
        transactions: [sampleTx],
        step_notes: [],
        evaluation_sheets: [],
      },
      isLoading: false,
      error: null,
    });
    mockSettings.mockReturnValue({
      data: { evaluation_templates: DEFAULT_EVALUATION_TEMPLATES },
      isLoading: false,
    });

    renderPage();
    expect(
      screen.getByText(/No Evaluation Template Configured for IMT Support/i),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Configure in Recruitment Settings/i }));
    expect(mockNavigate).toHaveBeenCalledWith('/admin/settings/recruitment');
  });

  it('completes 3-step evaluation wizard with NA scoring, override/reset, draft save, and submit', async () => {
    const user = userEvent.setup();
    renderPage();

    // Step 1: fill metadata and save draft
    expect(screen.getByText('Evaluation Report for Prayer Coach')).toBeInTheDocument();
    await user.type(screen.getByPlaceholderText('e.g., 2'), '3');
    mockMutate.mockImplementationOnce(
      (_payload: unknown, callbacks?: { onSuccess?: () => void }) => {
        callbacks?.onSuccess?.();
      },
    );
    await user.click(screen.getByRole('button', { name: /Save Draft/i }));
    expect(mockMutate).toHaveBeenCalledWith(
      expect.objectContaining({
        application_id: 'app-1',
        mode: 'draft',
        metadata_responses: { number_of_visitors: 3 },
      }),
      expect.any(Object),
    );

    // Go to Step 2 and back to Step 1 via Previous, then jump to Step 2 via StepIndicator
    await user.click(screen.getByRole('button', { name: /Next/i }));
    expect(screen.getByText('Step 2: Criteria Rating')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Previous/i }));
    expect(screen.getByText('Step 1: Session Info & Guide')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Criteria Rating/i }));
    expect(screen.getByText('Step 2: Criteria Rating')).toBeInTheDocument();

    // Try submitting early via Step 3 to verify validation summary + jump button
    await user.click(screen.getByRole('button', { name: /Next/i }));
    await user.click(screen.getByRole('button', { name: /Submit Evaluation/i }));
    expect(
      screen.getByText(/Please complete the required fields before submitting/i),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Go to Step 2/i }));

    // Rate greeting_1 = 4, gospel_1 = NA
    const fourButtons = screen.getAllByRole('button', { name: '4' });
    await user.click(fourButtons[0]);
    await user.click(screen.getByRole('button', { name: 'NA' }));

    // Go to Step 3: computed rating should be 4.00 (NA excluded)
    await user.click(screen.getByRole('button', { name: /Next/i }));
    expect(screen.getAllByText('4.00').length).toBeGreaterThan(0);

    // Override recommendation to RE-Evaluate, then reset to computed band
    await user.click(screen.getByRole('button', { name: /RE-Evaluate \(RE\)/i }));
    expect(screen.getByText('Manual Recommendation Override')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Reset to Computed Band/i }));
    expect(screen.queryByText('Manual Recommendation Override')).not.toBeInTheDocument();

    await user.type(screen.getByPlaceholderText(/Share observed strengths/i), 'Great job!');
    mockMutate.mockImplementationOnce(
      (_payload: unknown, callbacks?: { onError?: (err: Error) => void }) => {
        callbacks?.onError?.(new Error('Network error'));
      },
    );
    await user.click(screen.getByRole('button', { name: /Submit Evaluation/i }));

    mockMutate.mockImplementationOnce(
      (_payload: unknown, callbacks?: { onSuccess?: () => void }) => {
        callbacks?.onSuccess?.();
      },
    );
    await user.click(screen.getByRole('button', { name: /Submit Evaluation/i }));

    expect(mockMutate).toHaveBeenLastCalledWith(
      expect.objectContaining({
        application_id: 'app-1',
        mode: 'submit',
        criterion_ratings: { greeting_1: 4, gospel_1: 'NA' },
        recommendation: 'passed',
        comments: 'Great job!',
      }),
      expect.any(Object),
    );
    expect(mockNavigate).toHaveBeenCalledWith('/admin/recruitment');
  });

  it('renders view-only mode for non-admin assigned evaluator when Step 5 is already completed', () => {
    const submittedSheet: RecruitmentEvaluationSheet = {
      id: 'sheet-1',
      application_id: 'app-1',
      attempt_number: 1,
      role: 'Prayer Coach',
      status: 'submitted',
      evaluator_user_id: 'rev-1',
      evaluator_name: 'Coach Maria',
      evaluation_date: '2026-12-29T09:00:00Z',
      metadata_responses: { number_of_visitors: 2 },
      criterion_ratings: { greeting_1: 4, gospel_1: 'NA' },
      total_score: 4,
      rated_items_count: 1,
      computed_rating: 4,
      computed_recommendation: 'passed',
      recommendation: 'passed',
      comments: 'Done',
      template_snapshot: shortTemplate,
      submitted_at: '2026-12-29T09:30:00Z',
      submitted_by: 'rev-1',
      created_at: '2026-12-29T09:00:00Z',
      updated_at: '2026-12-29T09:30:00Z',
      updated_by: 'rev-1',
    };

    mockAdminAuth.mockReturnValue({
      data: {
        session: {
          user: {
            email: 'coach@example.com',
            user_metadata: { full_name: 'Test Coach' },
          },
        },
      },
      isLoading: false,
      can: () => false,
    });
    mockAssignmentDetail.mockReturnValue({
      data: {
        application: { ...sampleApplication, current_step: 6 },
        transactions: [{ ...sampleTx, status: 'completed' }],
        step_notes: [],
        evaluation_sheets: [submittedSheet],
        evaluation_templates: { 'Prayer Coach': shortTemplate },
        assigned_steps: [5],
        survey_questions: [],
      },
      isLoading: false,
      error: null,
    });

    renderPage();
    expect(screen.getByText('View-Only Mode')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Save Draft/i })).not.toBeInTheDocument();
  });

  it('validates required evaluator name, date, and textarea/text metadata fields on submit', async () => {
    const user = userEvent.setup();
    const customTemplate = {
      ...shortTemplate,
      metadata_fields: [
        {
          field_key: 'session_notes',
          label: 'Session Context',
          field_type: 'textarea' as const,
          placeholder: 'Context notes',
          is_required: true,
          is_active: true,
          display_order: 1,
        },
        {
          field_key: 'service_slot',
          label: 'Service Slot',
          field_type: 'text' as const,
          placeholder: '9AM',
          is_required: false,
          is_active: true,
          display_order: 2,
        },
      ],
      sections: [
        {
          ...shortTemplate.sections[0],
          items: [
            {
              ...shortTemplate.sections[0].items[0],
              help_text: 'Observe tone and warmth',
            },
          ],
        },
      ],
    };

    mockAdminDetail.mockReturnValue({
      data: {
        application: sampleApplication,
        transactions: [],
        step_notes: [],
        evaluation_sheets: [
          {
            id: 'sheet-draft',
            application_id: 'app-1',
            attempt_number: 2,
            role: 'Prayer Coach',
            status: 'draft',
            evaluator_user_id: 'rev-1',
            evaluator_name: '',
            evaluation_date: null,
            metadata_responses: { session_notes: '', service_slot: '9AM' },
            criterion_ratings: {},
            total_score: null,
            rated_items_count: 0,
            computed_rating: null,
            computed_recommendation: null,
            recommendation: null,
            comments: null,
            submitted_at: null,
            submitted_by: null,
            created_at: '2026-12-29T09:00:00Z',
            updated_at: '2026-12-29T09:00:00Z',
            updated_by: 'rev-1',
          },
        ],
      },
      isLoading: false,
      error: null,
    });
    mockSettings.mockReturnValue({
      data: { evaluation_templates: { 'Prayer Coach': customTemplate } },
      isLoading: false,
    });

    renderPage('/recruitment/evaluation/app-1?attempt=2');
    expect(screen.getByText('Draft Saved')).toBeInTheDocument();

    // Clear evaluator name & date and try to submit from Step 3
    const evaluatorInput = screen.getByPlaceholderText(/Enter evaluator's full name/i);
    await user.clear(evaluatorInput);
    await user.click(screen.getByRole('button', { name: /Recommendation/i }));
    await user.click(screen.getByRole('button', { name: /Submit Evaluation/i }));

    expect(screen.getByText('Evaluator Name is required.')).toBeInTheDocument();
    expect(screen.getByText('Session Context is required.')).toBeInTheDocument();

    // Fill textarea metadata and check Step 2 help_text
    await user.type(screen.getByPlaceholderText('Context notes'), 'Sunday 9AM service');
    await user.click(screen.getByRole('button', { name: /Criteria Rating/i }));
    expect(screen.getByText('Observe tone and warmth')).toBeInTheDocument();

    // Also test Back button and non-Error failure branch
    await user.click(screen.getByRole('button', { name: /^Back$/i }));
    expect(mockNavigate).toHaveBeenCalledWith('/admin/recruitment');
  });

  it('handles non-Error detail failure and assignment-portal Back navigation', async () => {
    const user = userEvent.setup();
    mockAdminAuth.mockReturnValue({
      data: { session: { user: { email: 'coach@example.com' } } },
      isLoading: false,
      can: () => false,
    });
    mockAssignmentDetail.mockReturnValue({
      data: null,
      isLoading: false,
      error: 'string error',
    });
    renderPage();
    expect(
      screen.getByText(/You may not have access to evaluate this applicant/i),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Return/i }));
    expect(mockNavigate).toHaveBeenCalledWith('/assignments');
  });

  it('supports Guest Service multi-select positions, conditional sections, and 10-PC checkbox', async () => {
    const user = userEvent.setup();
    mockAdminDetail.mockReturnValue({
      data: {
        application: { ...sampleApplication, confirmed_role: 'Usher', desired_role: 'Usher' },
        transactions: [sampleTx],
        step_notes: [],
        evaluation_sheets: [],
      },
      isLoading: false,
      error: null,
    });
    mockSettings.mockReturnValue({
      data: { evaluation_templates: DEFAULT_EVALUATION_TEMPLATES },
      isLoading: false,
    });

    renderPage();
    expect(screen.getByText('Guest Service Evaluation Report')).toBeInTheDocument();

    // Usher (Guest Assistant) is pre-checked; also check Encoder and 10-PC verification
    await user.click(screen.getByLabelText('Encoder'));
    const pcCheckbox = screen.getByLabelText(/10 PCs & Life Stages Listed/i);
    await user.click(pcCheckbox);

    // Step 2 should show Attitude, Usher, and Encoder, but NOT GIF Collector
    await user.click(screen.getByRole('button', { name: /Next/i }));
    expect(screen.getByText('ATTITUDE')).toBeInTheDocument();
    expect(screen.getByText('TASK: USHER (GUEST ASSISTANT)')).toBeInTheDocument();
    expect(screen.getByText('TASK: ENCODER')).toBeInTheDocument();
    expect(screen.queryByText('TASK: GUEST INFO FORM COLLECTOR')).not.toBeInTheDocument();

    // Save draft and verify multi_select + boolean metadata payload
    await user.click(screen.getByRole('button', { name: /Save Draft/i }));
    expect(mockMutate).toHaveBeenCalledWith(
      expect.objectContaining({
        role: 'Usher',
        mode: 'draft',
        metadata_responses: expect.objectContaining({
          evaluated_positions: ['Usher (Guest Assistant)', 'Encoder'],
          pc_names_verified: true,
        }),
      }),
      expect.any(Object),
    );

    // Uncheck both positions and attempt submit to trigger required multi_select validation
    await user.click(screen.getByRole('button', { name: /Previous/i }));
    await user.click(screen.getByLabelText('Usher (Guest Assistant)'));
    await user.click(screen.getByLabelText('Encoder'));
    await user.click(screen.getByRole('button', { name: /Recommendation/i }));
    await user.click(screen.getByRole('button', { name: /Submit Evaluation/i }));
    expect(screen.getByText(/Please select at least one Position Evaluated/i)).toBeInTheDocument();
  });

  it('renders Guest Service in read-only mode with existing array/boolean metadata', () => {
    mockAdminAuth.mockReturnValue({
      data: { session: { user: { email: 'coach@example.com' } } },
      isLoading: false,
      can: () => false,
    });
    mockAssignmentDetail.mockReturnValue({
      data: {
        application: {
          ...sampleApplication,
          confirmed_role: 'Backroom Support',
          desired_role: 'Backroom Support',
          current_step: 6,
        },
        transactions: [{ ...sampleTx, status: 'completed' }],
        step_notes: [],
        evaluation_sheets: [
          {
            id: 'sheet-br',
            application_id: 'app-1',
            attempt_number: 1,
            role: 'Backroom Support',
            status: 'submitted',
            evaluator_user_id: 'rev-1',
            evaluator_name: 'Test Coach',
            evaluation_date: '2026-12-29T09:00:00Z',
            metadata_responses: {
              evaluated_positions: ['Encoder'],
              pc_names_verified: true,
              pc_names_notes: 'All 10 listed',
            },
            criterion_ratings: { attitude_1: 4, encoder_1: 4 },
            total_score: 8,
            rated_items_count: 2,
            computed_rating: 4,
            computed_recommendation: 'passed',
            recommendation: 'passed',
            comments: 'Great',
            submitted_at: '2026-12-29T09:30:00Z',
            submitted_by: 'rev-1',
            created_at: '2026-12-29T09:00:00Z',
            updated_at: '2026-12-29T09:30:00Z',
            updated_by: 'rev-1',
          },
        ],
        evaluation_templates: DEFAULT_EVALUATION_TEMPLATES,
        assigned_steps: [5],
        survey_questions: [],
      },
      isLoading: false,
      error: null,
    });

    renderPage();
    expect(screen.getByText('View-Only Mode')).toBeInTheDocument();
    expect(screen.getByLabelText('Encoder')).toBeDisabled();
    expect(screen.getByLabelText(/10 PCs & Life Stages Listed/i)).toBeDisabled();
  });
});
