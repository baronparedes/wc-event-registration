import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { EligibleOrientationApplicant } from '@/lib/domain/recruitment';

import { ScheduleOrientationDialog } from '../ScheduleOrientationDialog';

const { mockMutateAsync, mockUseEligibleQuery } = vi.hoisted(() => ({
  mockMutateAsync: vi.fn(),
  mockUseEligibleQuery: vi.fn(),
}));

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
  useEligibleOrientationApplicantsQuery: (...args: unknown[]) => mockUseEligibleQuery(...args),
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
    mockUseEligibleQuery.mockReturnValue({
      data: mockEligibleApplicants,
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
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

  it('filters eligible applicants by Unscheduled, Already Scheduled, and search query', async () => {
    const user = userEvent.setup();
    renderDialog();

    await user.click(screen.getByRole('button', { name: 'Unscheduled' }));
    expect(screen.getByText('Test Alice Interview')).toBeInTheDocument();
    expect(screen.queryByText('Test Bob Orientation')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Already Scheduled' }));
    expect(screen.queryByText('Test Alice Interview')).not.toBeInTheDocument();
    expect(screen.getByText('Test Bob Orientation')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'All Eligible' }));
    const searchInput = screen.getByPlaceholderText(/search eligible applicants/i);
    await user.type(searchInput, 'bob');

    expect(screen.queryByText('Test Alice Interview')).not.toBeInTheDocument();
    expect(screen.getByText('Test Bob Orientation')).toBeInTheDocument();

    await user.clear(searchInput);
    expect(screen.getByText('Test Alice Interview')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^cancel$/i }));
  });

  it('supports Select All, Deselect All, reviewer selection, Back button, and batch submission', async () => {
    const user = userEvent.setup();
    const { onClose } = renderDialog();

    const dateInput = screen.getByLabelText('Orientation Date & Time');
    await user.type(dateInput, '2026-12-27T11:00');

    // Pick optional reviewer
    await user.click(screen.getByLabelText(/assigned to/i));
    await user.click(screen.getByText('Test Pastor John'));

    // Select all then deselect all then select individually + select all
    await user.click(screen.getByRole('button', { name: /select all \(2\)/i }));
    await user.click(screen.getByRole('button', { name: /deselect all \(2\)/i }));
    await user.click(screen.getByText('Test Alice Interview'));
    await user.click(screen.getByText('Test Alice Interview'));
    await user.click(screen.getByRole('button', { name: /select all \(2\)/i }));

    // Proceed to confirmation step, go Back, then proceed again
    await user.click(screen.getByRole('button', { name: /review & schedule \(2\)/i }));
    expect(
      screen.getByRole('heading', { name: 'Confirm Batch Orientation Schedule' }),
    ).toBeInTheDocument();
    expect(screen.getByText('1 new')).toBeInTheDocument();
    expect(screen.getByText('1 reschedule')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /back/i }));
    await user.click(screen.getByRole('button', { name: /review & schedule \(2\)/i }));

    // Confirm and submit
    await user.click(screen.getByRole('button', { name: /confirm & schedule \(2\)/i }));

    expect(mockMutateAsync).toHaveBeenCalledWith({
      application_ids: [
        '11111111-1111-4111-8111-111111111111',
        '22222222-2222-4222-8222-222222222222',
      ],
      scheduled_at: '2026-12-27T11:00:00+08:00',
      assigned_reviewer_id: '33333333-3333-4333-8333-333333333333',
      assigned_reviewer_name: 'Test Pastor John',
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('renders loading, error with retry, empty states, and handles mutation error/partial failures', async () => {
    const user = userEvent.setup();
    const refetch = vi.fn();

    mockUseEligibleQuery.mockReturnValueOnce({
      data: undefined,
      isLoading: true,
      isError: false,
      error: null,
      refetch,
    });
    const { rerender } = renderDialog();
    expect(screen.queryByText('Test Alice Interview')).not.toBeInTheDocument();

    mockUseEligibleQuery.mockReturnValueOnce({
      data: undefined,
      isLoading: false,
      isError: true,
      error: new Error('Network error'),
      refetch,
    });
    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <ScheduleOrientationDialog isOpen onClose={vi.fn()} />
      </QueryClientProvider>,
    );
    expect(screen.getByText('Network error')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /retry/i }));
    expect(refetch).toHaveBeenCalledTimes(1);

    mockUseEligibleQuery.mockReturnValueOnce({
      data: [],
      isLoading: false,
      isError: false,
      error: null,
      refetch,
    });
    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <ScheduleOrientationDialog isOpen onClose={vi.fn()} />
      </QueryClientProvider>,
    );
    expect(screen.getByText('No eligible applicants')).toBeInTheDocument();
  });

  it('handles mutation failure and partial failure results cleanly', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    mockMutateAsync.mockRejectedValueOnce(new Error('Server unavailable')).mockResolvedValueOnce({
      success: true,
      scheduled_count: 1,
      rescheduled_count: 0,
      scheduled_application_ids: ['11111111-1111-4111-8111-111111111111'],
      failed: [
        {
          application_id: '22222222-2222-4222-8222-222222222222',
          full_name: null,
          error: 'Failed',
        },
      ],
    });

    renderDialog(onClose);
    await user.type(screen.getByLabelText('Orientation Date & Time'), '2026-12-27T11:00');
    await user.click(screen.getByText('Test Alice Interview'));
    await user.click(screen.getByRole('button', { name: /review & schedule \(1\)/i }));

    await user.click(screen.getByRole('button', { name: /confirm & schedule \(1\)/i }));
    expect(onClose).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: /confirm & schedule \(1\)/i }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
