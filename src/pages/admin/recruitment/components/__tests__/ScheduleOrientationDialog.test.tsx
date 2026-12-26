import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { EligibleOrientationApplicant } from '@/lib/domain/recruitment';

import { ScheduleOrientationDialog } from '../ScheduleOrientationDialog';

const mockMutateAsync = vi.fn();

const mockEligibleApplicants: EligibleOrientationApplicant[] = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    full_name: 'Test Alice Interview',
    nickname: 'Test Ali',
    email: 'alice@example.com',
    phone: '09171111111',
    avatar_object_key: null,
    current_step: 2,
    desired_role: 'Prayer Coach',
    confirmed_role: null,
    existingOrientationSchedule: null,
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    full_name: 'Test Bob Orientation',
    nickname: 'Test Bobby',
    email: 'bob@example.com',
    phone: '09172222222',
    avatar_object_key: null,
    current_step: 3,
    desired_role: 'Usher',
    confirmed_role: 'Usher',
    existingOrientationSchedule: {
      scheduledAt: '2026-12-27T09:00:00+08:00',
      assignedReviewerId: 'rev-1',
      assignedReviewerName: 'Test Coach Mark',
    },
  },
];

vi.mock('@/hooks/domain/recruitment', () => ({
  useEligibleOrientationApplicantsQuery: () => ({
    data: mockEligibleApplicants,
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
  }),
  useBatchScheduleOrientationMutation: () => ({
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

vi.mock('@/components/ui', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/components/ui')>();
  return {
    ...actual,
    SundayDateTimePicker: ({
      id,
      label,
      value,
      onChange,
    }: {
      id?: string;
      label?: string;
      value?: string;
      onChange: (val: string) => void;
    }) => (
      <div>
        <label htmlFor={id}>{label}</label>
        <input
          id={id}
          aria-label={label}
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
    ),
  };
});

function renderDialog(onClose = vi.fn()) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return {
    onClose,
    ...render(
      <QueryClientProvider client={queryClient}>
        <ScheduleOrientationDialog isOpen onClose={onClose} />
      </QueryClientProvider>,
    ),
  };
}

describe('ScheduleOrientationDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockMutateAsync.mockResolvedValue({
      success: true,
      scheduled_count: 1,
      rescheduled_count: 1,
      scheduled_application_ids: mockEligibleApplicants.map((a) => a.id),
      failed: [],
    });
  });

  it('renders eligible Step 2 and Step 3 applicants with Already scheduled badge', () => {
    renderDialog();

    expect(screen.getByText('Test Alice Interview')).toBeInTheDocument();
    expect(screen.getByText('Step 2: Interview')).toBeInTheDocument();
    expect(screen.getByText('Test Bob Orientation')).toBeInTheDocument();
    expect(screen.getByText('Step 3: Orientation')).toBeInTheDocument();
    expect(screen.getByText('Already scheduled')).toBeInTheDocument();
  });

  it('filters eligible applicants by Unscheduled and search query', async () => {
    const user = userEvent.setup();
    renderDialog();

    await user.click(screen.getByRole('button', { name: 'Unscheduled' }));
    expect(screen.getByText('Test Alice Interview')).toBeInTheDocument();
    expect(screen.queryByText('Test Bob Orientation')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'All Eligible' }));
    const searchInput = screen.getByPlaceholderText(/search eligible applicants/i);
    await user.type(searchInput, 'bob');

    expect(screen.queryByText('Test Alice Interview')).not.toBeInTheDocument();
    expect(screen.getByText('Test Bob Orientation')).toBeInTheDocument();
  });

  it('supports Select All, review confirmation step, and batch scheduling submission', async () => {
    const user = userEvent.setup();
    const { onClose } = renderDialog();

    // Enter a Sunday datetime
    const dateInput = screen.getByLabelText('Orientation Date & Time');
    await user.type(dateInput, '2026-12-27T11:00');

    // Select all eligible applicants
    await user.click(screen.getByRole('button', { name: /select all \(2\)/i }));

    // Proceed to confirmation step
    const reviewButton = screen.getByRole('button', { name: /review & schedule \(2\)/i });
    expect(reviewButton).toBeEnabled();
    await user.click(reviewButton);

    expect(
      screen.getByRole('heading', { name: 'Confirm Batch Orientation Schedule' }),
    ).toBeInTheDocument();
    expect(screen.getByText('1 new')).toBeInTheDocument();
    expect(screen.getByText('1 reschedule')).toBeInTheDocument();

    // Confirm and submit
    await user.click(screen.getByRole('button', { name: /confirm & schedule \(2\)/i }));

    expect(mockMutateAsync).toHaveBeenCalledWith({
      application_ids: [
        '11111111-1111-4111-8111-111111111111',
        '22222222-2222-4222-8222-222222222222',
      ],
      scheduled_at: '2026-12-27T11:00:00+08:00',
      assigned_reviewer_id: null,
      assigned_reviewer_name: null,
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
