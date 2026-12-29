import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import {
  DEFAULT_BACKROOM_EVALUATION_TEMPLATE,
  DEFAULT_PRAYER_COACH_EVALUATION_TEMPLATE,
  type RecruitmentApplication,
  type RecruitmentEvaluationSheet,
  type RecruitmentPipelineTransaction,
} from '@/lib/domain/recruitment';
import { CompleteStepConfirmDialog } from '@/pages/admin/recruitment/components/dialog/CompleteStepConfirmDialog';

import { EvaluationSummaryCard } from '../EvaluationSummaryCard';
import { EvaluationSummaryView } from '../EvaluationSummaryView';

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-router-dom')>();
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

const baseApplication = {
  id: 'app-1',
  full_name: 'Test Applicant',
  nickname: 'Test Jane',
  email: 'jane@example.com',
  desired_role: 'Prayer Coach',
  confirmed_role: 'Prayer Coach',
  current_step: 5,
  status: 'active',
} as RecruitmentApplication;

const baseTransactions: RecruitmentPipelineTransaction[] = [
  {
    id: 'tx-2',
    application_id: 'app-1',
    step_number: 5,
    step_key: 'evaluation',
    attempt_number: 2,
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
  },
  {
    id: 'tx-1',
    application_id: 'app-1',
    step_number: 5,
    step_key: 'evaluation',
    attempt_number: 1,
    transaction_type: 'completed',
    from_step: 5,
    to_step: 5,
    status: 'completed',
    assigned_reviewer_id: 'rev-1',
    assigned_reviewer_name: 'Coach Maria',
    scheduled_at: '2026-12-22T09:00:00Z',
    completed_at: '2026-12-22T10:00:00Z',
    rubric_data: {},
    notes: null,
    applicant_visible_notes: null,
    created_by_user_id: 'admin-1',
    created_at: '2026-12-21T09:00:00Z',
  },
];

const sampleSheet: RecruitmentEvaluationSheet = {
  id: 'sheet-1',
  application_id: 'app-1',
  attempt_number: 1,
  role: 'Prayer Coach',
  status: 'submitted',
  evaluator_user_id: 'user-1',
  evaluator_name: 'Coach Maria',
  evaluation_date: '2026-12-29T09:00:00Z',
  metadata_responses: { number_of_visitors: 2 },
  criterion_ratings: {
    greeting_1: 4,
    greeting_2: 3,
    greeting_3: 2,
    greeting_4: 1,
    gospel_1: 'NA',
  },
  total_score: 10,
  rated_items_count: 4,
  computed_rating: 2.5,
  computed_recommendation: 're_evaluate',
  recommendation: 'passed',
  comments: 'Warm and clear.',
  template_snapshot: DEFAULT_PRAYER_COACH_EVALUATION_TEMPLATE,
  submitted_at: '2026-12-29T09:30:00Z',
  submitted_by: 'user-1',
  created_at: '2026-12-29T09:00:00Z',
  updated_at: '2026-12-29T09:30:00Z',
  updated_by: 'user-1',
};

describe('EvaluationSummaryCard', () => {
  it('renders submitted score, recommendation badge, and triggers open callback', async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();

    render(
      <MemoryRouter>
        <EvaluationSummaryCard
          role="Prayer Coach"
          evaluationSheets={[sampleSheet]}
          onOpenEvaluationTab={onOpen}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText('Evaluation Form (Prayer Coach)')).toBeInTheDocument();
    expect(screen.getByText('Submitted')).toBeInTheDocument();
    expect(screen.getByText('PASSED (P)')).toBeInTheDocument();
    expect(screen.getByText('2.50')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Review Evaluation Form/i }));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('renders draft and not-started states for Prayer Coach', () => {
    const { rerender } = render(
      <MemoryRouter>
        <EvaluationSummaryCard
          role="Prayer Coach"
          evaluationSheets={[{ ...sampleSheet, status: 'draft', recommendation: null }]}
        />
      </MemoryRouter>,
    );
    expect(screen.getByText('Draft')).toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <EvaluationSummaryCard role="Prayer Coach" evaluationSheets={[]} />
      </MemoryRouter>,
    );
    expect(screen.getByText('Not Started')).toBeInTheDocument();
  });

  it('returns null when role has no template and no existing sheet', () => {
    const { container } = render(
      <MemoryRouter>
        <EvaluationSummaryCard role="IMT Support" evaluationSheets={[]} />
      </MemoryRouter>,
    );

    expect(container.firstChild).toBeNull();
  });
});

describe('EvaluationSummaryView', () => {
  it('renders unconfigured role state when no template or sheet exists', () => {
    render(
      <MemoryRouter>
        <EvaluationSummaryView
          application={{
            ...baseApplication,
            confirmed_role: 'IMT Support',
            desired_role: 'IMT Support',
          }}
          transactions={[]}
          evaluationSheets={[]}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText(/No Evaluation Template for IMT Support/i)).toBeInTheDocument();
  });

  it('renders empty state for new attempt, switches attempts, displays override details, and navigates to wizard', async () => {
    const user = userEvent.setup();
    mockNavigate.mockClear();

    render(
      <MemoryRouter>
        <EvaluationSummaryView
          application={baseApplication}
          transactions={baseTransactions}
          evaluationSheets={[sampleSheet]}
          canEdit={true}
        />
      </MemoryRouter>,
    );

    // Attempt #2 has no sheet yet
    expect(screen.getByText(/No evaluation recorded for Attempt #2/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Start Evaluation Form/i }));
    expect(mockNavigate).toHaveBeenCalledWith('/recruitment/evaluation/app-1?attempt=2');

    // Switch to Attempt #1
    await user.click(screen.getByRole('button', { name: /Attempt #2/i }));
    await user.click(screen.getByRole('option', { name: /Attempt #1/i }));

    expect(screen.getByText('2.50')).toBeInTheDocument();
    expect(screen.getByText('Manual Recommendation Override')).toBeInTheDocument();
    expect(screen.getByText('Warm and clear.')).toBeInTheDocument();
    expect(screen.getByText(/Coach Maria/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Edit Evaluation Form/i }));
    expect(mockNavigate).toHaveBeenCalledWith('/recruitment/evaluation/app-1?attempt=1');
  });

  it('renders read-only waiting message and draft sheet with null rating', () => {
    const { rerender } = render(
      <MemoryRouter>
        <EvaluationSummaryView
          application={baseApplication}
          transactions={[]}
          evaluationSheets={[]}
          canEdit={false}
        />
      </MemoryRouter>,
    );
    expect(screen.getByText(/Waiting for the assigned Step 5 evaluator/i)).toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <EvaluationSummaryView
          application={baseApplication}
          transactions={[]}
          evaluationSheets={[
            {
              ...sampleSheet,
              status: 'draft',
              computed_rating: null,
              total_score: null,
              rated_items_count: 0,
              recommendation: null,
              computed_recommendation: null,
              comments: null,
              evaluation_date: null,
              submitted_at: null,
            },
          ]}
          canEdit={true}
        />
      </MemoryRouter>,
    );
    expect(screen.getByRole('button', { name: /Continue Draft/i })).toBeInTheDocument();
    expect(screen.getByText('Not selected')).toBeInTheDocument();
  });

  it('shows submitted and advisory draft/missing evaluation status in CompleteStepConfirmDialog for Step 5', () => {
    const queryClient = new QueryClient();
    const { rerender } = render(
      <QueryClientProvider client={queryClient}>
        <CompleteStepConfirmDialog
          isOpen={true}
          onClose={vi.fn()}
          onConfirm={vi.fn()}
          isPending={false}
          applicant={{ name: 'Test Applicant', email: 'jane@example.com' }}
          stepNumber={5}
          currentStepTitle="Evaluation"
          nextStepTitle="Onboarding"
          latestEvaluationSheet={sampleSheet}
          hasEvaluationTemplateForRole={true}
        />
      </QueryClientProvider>,
    );
    expect(screen.getByText('Rating 2.50')).toBeInTheDocument();
    expect(screen.getByText('PASSED (P)')).toBeInTheDocument();

    rerender(
      <QueryClientProvider client={queryClient}>
        <CompleteStepConfirmDialog
          isOpen={true}
          onClose={vi.fn()}
          onConfirm={vi.fn()}
          isPending={false}
          applicant={{ name: 'Test Applicant', email: 'jane@example.com' }}
          stepNumber={5}
          currentStepTitle="Evaluation"
          latestEvaluationSheet={{ ...sampleSheet, status: 'draft' }}
          hasEvaluationTemplateForRole={true}
        />
      </QueryClientProvider>,
    );
    expect(screen.getByText('Evaluation Form is still a draft')).toBeInTheDocument();

    rerender(
      <QueryClientProvider client={queryClient}>
        <CompleteStepConfirmDialog
          isOpen={true}
          onClose={vi.fn()}
          onConfirm={vi.fn()}
          isPending={false}
          applicant={{ name: 'Test Applicant', email: 'jane@example.com' }}
          stepNumber={5}
          currentStepTitle="Evaluation"
          latestEvaluationSheet={null}
          hasEvaluationTemplateForRole={true}
        />
      </QueryClientProvider>,
    );
    expect(screen.getByText('No submitted Evaluation Form on file')).toBeInTheDocument();
  });

  it('formats multi_select and boolean metadata and filters conditional sections in EvaluationSummaryView', () => {
    render(
      <MemoryRouter>
        <EvaluationSummaryView
          application={{
            ...baseApplication,
            confirmed_role: 'Backroom Support',
            desired_role: 'Backroom Support',
          }}
          transactions={[]}
          evaluationSheets={[
            {
              ...sampleSheet,
              role: 'Backroom Support',
              metadata_responses: {
                evaluated_positions: ['Encoder', 'GLC Redemption'],
                pc_names_verified: true,
                pc_names_notes: 'Verified 10 PCs',
              },
              criterion_ratings: { attitude_1: 4, encoder_1: 3 },
              computed_rating: 3.5,
              computed_recommendation: 'passed',
              recommendation: 'passed',
              template_snapshot: DEFAULT_BACKROOM_EVALUATION_TEMPLATE,
            },
          ]}
          canEdit={false}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText('Encoder, GLC Redemption')).toBeInTheDocument();
    expect(screen.getByText('Yes')).toBeInTheDocument();
    expect(screen.getByText(/TASK: ENCODER/i)).toBeInTheDocument();
    expect(screen.queryByText(/TASK: USHER/i)).not.toBeInTheDocument();
  });

  it('formats false boolean and empty array metadata in EvaluationSummaryView', () => {
    render(
      <MemoryRouter>
        <EvaluationSummaryView
          application={{
            ...baseApplication,
            confirmed_role: 'Backroom Support',
            desired_role: 'Backroom Support',
          }}
          transactions={[]}
          evaluationSheets={[
            {
              ...sampleSheet,
              role: 'Backroom Support',
              metadata_responses: {
                evaluated_positions: [],
                pc_names_verified: false,
                pc_names_notes: '',
              },
              criterion_ratings: {},
              computed_rating: null,
              computed_recommendation: null,
              recommendation: null,
              template_snapshot: DEFAULT_BACKROOM_EVALUATION_TEMPLATE,
            },
          ]}
          canEdit={false}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText('No')).toBeInTheDocument();
    expect(screen.getByText(/ATTITUDE/i)).toBeInTheDocument();
  });
});
