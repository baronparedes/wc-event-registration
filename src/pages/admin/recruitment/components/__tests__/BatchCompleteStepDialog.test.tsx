import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { BatchCompletableApplicant } from '@/lib/domain/recruitment';

import { BatchCompleteStepDialog } from '../BatchCompleteStepDialog';

const mockMutateAsync = vi.fn();

const mockStep3Applicants: BatchCompletableApplicant[] = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    full_name: 'Test Clara Scheduled',
    nickname: 'Test Clar',
    email: 'clara@example.com',
    phone: '09171111111',
    avatar_object_key: null,
    current_step: 3,
    desired_role: 'Prayer Coach',
    confirmed_role: 'Prayer Coach',
    dgroup_approval_status: 'approved',
    scheduledSession: {
      transactionId: 'tx-1',
      attemptNumber: 1,
      scheduledAt: '2026-12-27T11:00:00+08:00',
      assignedReviewerId: 'rev-1',
      assignedReviewerName: 'Test Coach Mark',
    },
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    full_name: 'Test David Unassigned',
    nickname: 'Test Dave',
    email: 'david@example.com',
    phone: '09172222222',
    avatar_object_key: null,
    current_step: 2,
    desired_role: 'Usher',
    confirmed_role: null,
    dgroup_approval_status: null,
    scheduledSession: {
      transactionId: 'tx-2',
      attemptNumber: 1,
      scheduledAt: '2026-12-27T11:00:00+08:00',
      assignedReviewerId: null,
      assignedReviewerName: null,
    },
  },
];

vi.mock('@/hooks/domain/auth', () => ({
  useAdminAuthQuery: () => ({
    can: () => true,
  }),
}));

vi.mock('@/hooks/domain/recruitment', () => ({
  useBatchCompletableApplicantsQuery: () => ({
    data: mockStep3Applicants,
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
  }),
  useBatchCompleteRecruitmentStepMutation: () => ({
    mutateAsync: mockMutateAsync,
    isPending: false,
  }),
  useReviewerUsersQuery: () => ({
    data: [
      {
        id: '33333333-3333-4333-8333-333333333333',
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
    data: null,
    isLoading: false,
  }),
}));

function renderDialog(onClose = vi.fn()) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return {
    onClose,
    ...render(
      <QueryClientProvider client={queryClient}>
        <BatchCompleteStepDialog isOpen onClose={onClose} />
      </QueryClientProvider>,
    ),
  };
}

describe('BatchCompleteStepDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockMutateAsync.mockResolvedValue({
      success: true,
      completed_count: 1,
      completed_application_ids: [mockStep3Applicants[0].id],
      failed: [],
    });
  });

  it('renders scheduled applicants with reviewer and Unassigned badges', () => {
    renderDialog();

    expect(screen.getByText('Test Clara Scheduled')).toBeInTheDocument();
    expect(screen.getByText('Test Coach Mark')).toBeInTheDocument();
    expect(screen.getByText('Test David Unassigned')).toBeInTheDocument();
    expect(screen.getByText('Unassigned · assign in next step')).toBeInTheDocument();
  });

  it('allows individually assigning a reviewer for unassigned applicants in the Review & Complete stage', async () => {
    const user = userEvent.setup();
    const { onClose } = renderDialog();

    // Select unassigned applicant and proceed to Review & Complete
    await user.click(screen.getByText('Test David Unassigned'));
    await user.click(screen.getByRole('button', { name: /review & complete \(1\)/i }));

    expect(screen.getByRole('heading', { name: 'Review & Complete' })).toBeInTheDocument();
    expect(screen.getByText('Assign reviewers to continue')).toBeInTheDocument();

    const confirmBtn = screen.getByRole('button', { name: /confirm & mark complete \(1\)/i });
    expect(confirmBtn).toBeDisabled();

    // Assign an individual reviewer for Test David Unassigned
    const picker = screen.getByLabelText(/assigned to/i);
    await user.click(picker);
    await user.click(screen.getByText('Test Pastor John'));

    expect(confirmBtn).toBeEnabled();
    await user.click(confirmBtn);

    expect(mockMutateAsync).toHaveBeenCalledWith({
      step_number: 3,
      application_ids: ['22222222-2222-4222-8222-222222222222'],
      reviewer_assignments: {
        '22222222-2222-4222-8222-222222222222': {
          reviewer_id: '33333333-3333-4333-8333-333333333333',
          reviewer_name: 'Test Pastor John',
        },
      },
      notes: null,
      override_endorsement_gate: false,
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('completes assigned scheduled applicant through the confirmation step with optional note', async () => {
    const user = userEvent.setup();
    const { onClose } = renderDialog();

    await user.click(screen.getByText('Test Clara Scheduled'));

    const reviewBtn = screen.getByRole('button', { name: /review & complete \(1\)/i });
    expect(reviewBtn).toBeEnabled();
    await user.click(reviewBtn);

    expect(screen.getByRole('heading', { name: 'Review & Complete' })).toBeInTheDocument();
    await user.type(screen.getByLabelText('Completion Note (Optional)'), 'Great attendance');

    await user.click(screen.getByRole('button', { name: /confirm & mark complete \(1\)/i }));

    expect(mockMutateAsync).toHaveBeenCalledWith({
      step_number: 3,
      application_ids: ['11111111-1111-4111-8111-111111111111'],
      reviewer_assignments: undefined,
      notes: 'Great attendance',
      override_endorsement_gate: false,
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
