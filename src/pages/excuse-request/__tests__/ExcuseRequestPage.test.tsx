import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ROUTE_PATHS } from '@/config/constants';

import { ExcuseRequestPage } from '../index';

const {
  mockUseAdminAuthQuery,
  mockUseCurrentProfileQuery,
  mockUseMemberLookupQuery,
  mockUseSubmitExcuseMutation,
  mockTurnstileWidget,
  mockToastSuccess,
  mockToastError,
  mockNavigate,
} = vi.hoisted(() => ({
  mockUseAdminAuthQuery: vi.fn(),
  mockUseCurrentProfileQuery: vi.fn(),
  mockUseMemberLookupQuery: vi.fn(),
  mockUseSubmitExcuseMutation: vi.fn(),
  mockTurnstileWidget: vi.fn(),
  mockToastSuccess: vi.fn(),
  mockToastError: vi.fn(),
  mockNavigate: vi.fn(),
}));

const { mockUpcomingSunday } = vi.hoisted(() => {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + ((7 - date.getDay()) % 7));

  return {
    mockUpcomingSunday: {
      year: date.getFullYear(),
      month: date.getMonth(),
      day: date.getDate(),
      dateOnly: [
        date.getFullYear(),
        `${date.getMonth() + 1}`.padStart(2, '0'),
        `${date.getDate()}`.padStart(2, '0'),
      ].join('-'),
    },
  };
});

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-router-dom')>();
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock('@/components/ui', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/components/ui')>();
  return {
    ...actual,
    TurnstileWidget: (props: { enabled?: boolean }) => {
      mockTurnstileWidget(props);
      return null;
    },
  };
});

vi.mock('@/hooks/domain/auth', () => ({
  useAdminAuthQuery: () => mockUseAdminAuthQuery(),
}));

vi.mock('@/hooks/domain/members/queries/useMemberLookupQuery', () => ({
  useMemberLookupQuery: () => mockUseMemberLookupQuery(),
}));

vi.mock('@/hooks/domain/members', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/hooks/domain/members')>();
  return {
    ...actual,
    useCurrentProfileQuery: () => mockUseCurrentProfileQuery(),
    useMemberLookupQuery: () => mockUseMemberLookupQuery(),
    useMemberAvatarQuery: () => ({ data: null }),
  };
});

const mockUseExcuseSundayForecastQuery = vi.fn();

vi.mock('@/hooks/domain/services', () => ({
  useSubmitExcuseMutation: () => mockUseSubmitExcuseMutation(),
  useExcuseSundayForecastQuery: (...args: unknown[]) => mockUseExcuseSundayForecastQuery(...args),
}));

vi.mock('sonner', () => ({
  toast: {
    success: (...args: unknown[]) => mockToastSuccess(...args),
    error: (...args: unknown[]) => mockToastError(...args),
  },
}));

vi.mock('react-day-picker', () => ({
  DayPicker: ({ onSelect }: { onSelect?: (date?: Date) => void }) => (
    <div data-testid="mock-day-picker">
      <button
        type="button"
        onClick={() =>
          onSelect?.(
            new Date(mockUpcomingSunday.year, mockUpcomingSunday.month, mockUpcomingSunday.day),
          )
        }
      >
        Pick Upcoming Sunday
      </button>
    </div>
  ),
}));

vi.mock('react-day-picker/style.css', () => ({}));

describe('ExcuseRequestPage Wizard', () => {
  const mockMutateLookup = vi.fn();
  const mockMutateSubmit = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    mockMutateLookup.mockResolvedValue({
      profile: {
        member_token: 'mlt2.mock.token',
        full_name: 'Test Member',
        first_name: 'Test',
        last_initial: 'M',
        role: 'Prayer Coach',
      },
    });
    mockMutateSubmit.mockResolvedValue({ id: 'excuse-123' });
    mockUseAdminAuthQuery.mockReturnValue({ data: null, isLoading: false });
    mockUseCurrentProfileQuery.mockReturnValue({ data: null, isLoading: false });
    mockUseMemberLookupQuery.mockReturnValue({
      mutateAsync: mockMutateLookup,
      isPending: false,
    });
    mockUseSubmitExcuseMutation.mockReturnValue({
      mutateAsync: mockMutateSubmit,
      isPending: false,
    });
    mockUseExcuseSundayForecastQuery.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: false,
    });
  });

  function renderPage() {
    const queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });

    return render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <ExcuseRequestPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
  }

  it('renders Step 1 method selector when user is not signed in', () => {
    renderPage();

    expect(screen.getByText('Volunteer Excuse Request')).toBeInTheDocument();
    expect(screen.getByText('Step 1: Find Your Profile')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Scan via RFID reader/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Search by my name/i })).toBeInTheDocument();
    // Step 2 & 3 not shown initially
    expect(screen.queryByText('Step 2: Confirm Your Details')).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Sunday Service Date/i)).not.toBeInTheDocument();
  });

  it('performs member lookup via RFID/ID, advances to Step 2, and proceeds to Step 3', async () => {
    mockMutateLookup.mockResolvedValueOnce({
      profile: {
        member_token: 'mlt2.mock.token',
        full_name: 'Test Volunteer',
        first_name: 'Test',
        last_initial: 'V',
        role: 'Usher',
      },
    });

    renderPage();

    // Select RFID/ID method
    fireEvent.click(screen.getByRole('button', { name: /Scan via RFID reader/i }));

    const input = screen.getByPlaceholderText(/Scan or enter your Member ID/i);
    fireEvent.change(input, { target: { value: 'MEM-2002' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    await waitFor(() => {
      expect(mockMutateLookup).toHaveBeenCalledWith(
        expect.objectContaining({ memberId: 'MEM-2002' }),
      );
    });

    // Step 2: Confirm Profile
    expect(await screen.findByText('Step 2: Confirm Your Details')).toBeInTheDocument();
    expect(screen.getByText('Test')).toBeInTheDocument();
    expect(screen.getByText('V')).toBeInTheDocument();
    expect(screen.getByText('Usher')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Yes, I confirm' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Scan Another Member' })).toBeInTheDocument();

    // Proceed to Step 3: Excuse Details
    fireEvent.click(screen.getByRole('button', { name: 'Yes, I confirm' }));

    expect(await screen.findByText('Step 3: Excuse Details')).toBeInTheDocument();
    expect(screen.getByLabelText(/Sunday Service Date/i)).toBeInTheDocument();
    // Initially nothing is selected
    expect(screen.getByText('Select Sunday date')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /9:00 AM/i })).toHaveAttribute(
      'aria-checked',
      'false',
    );
    expect(screen.getByRole('checkbox', { name: /12:00 NN/i })).toHaveAttribute(
      'aria-checked',
      'false',
    );
    expect(screen.getByRole('checkbox', { name: /3:00 PM/i })).toHaveAttribute(
      'aria-checked',
      'false',
    );
    expect(screen.getByRole('button', { name: 'Submit Excuse Request' })).toBeInTheDocument();
  });

  it('shows error message if member is not found in Step 1', async () => {
    mockMutateLookup.mockResolvedValueOnce({ profile: null });

    renderPage();

    // Select RFID/ID method
    fireEvent.click(screen.getByRole('button', { name: /Scan via RFID reader/i }));

    const input = screen.getByPlaceholderText(/Scan or enter your Member ID/i);
    fireEvent.change(input, { target: { value: 'UNKNOWN-ID' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    expect(await screen.findByText(/could not verify that entry/i)).toBeInTheDocument();
    expect(screen.queryByText('Step 2: Confirm Your Details')).not.toBeInTheDocument();
  });

  it('auto-detects signed-in member and advances to Step 2 for confirmation', async () => {
    mockUseCurrentProfileQuery.mockReturnValue({
      data: {
        id: 'c81373ea-9878-43d9-95cb-64a0e98032f2',
        member_id: 'MEM-1001',
        full_name: 'Test Member',
        role: 'Prayer Coach',
      },
      isLoading: false,
    });
    mockMutateLookup.mockResolvedValueOnce({
      profile: {
        member_token: 'mlt2.mock.token',
        full_name: 'Test Member',
        first_name: 'Test',
        last_initial: 'M',
        role: 'Prayer Coach',
      },
    });

    renderPage();

    // Auto-advances to Step 2
    expect(await screen.findByText('Step 2: Confirm Your Details')).toBeInTheDocument();
    expect(screen.getByText('Test')).toBeInTheDocument();
    expect(screen.getByText('M')).toBeInTheDocument();
    expect(screen.getByText('Prayer Coach')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Yes, I confirm' })).toBeInTheDocument();

    // Confirm and advance to Step 3
    fireEvent.click(screen.getByRole('button', { name: 'Yes, I confirm' }));
    expect(await screen.findByText('Step 3: Excuse Details')).toBeInTheDocument();
    expect(screen.getByLabelText(/Sunday Service Date/i)).toBeInTheDocument();
  });

  it('displays inline form errors when submitting without selecting date or service slots', async () => {
    mockUseCurrentProfileQuery.mockReturnValue({
      data: {
        id: 'c81373ea-9878-43d9-95cb-64a0e98032f2',
        member_id: 'MEM-1001',
        full_name: 'Test Member',
        role: 'Prayer Coach',
      },
      isLoading: false,
    });
    mockMutateLookup.mockResolvedValueOnce({
      profile: {
        member_token: 'mlt2.mock.token',
        full_name: 'Test Member',
        first_name: 'Test',
        last_initial: 'M',
        role: 'Prayer Coach',
      },
    });

    renderPage();

    // Advance to Step 3
    const confirmButton = await screen.findByRole('button', { name: 'Yes, I confirm' });
    fireEvent.click(confirmButton);

    // Click submit without selecting date or services
    fireEvent.click(screen.getByRole('button', { name: 'Submit Excuse Request' }));

    // Inline form validation errors and summary items must be displayed
    expect(await screen.findAllByText(/Please select a Sunday service date/i)).toHaveLength(2);
    expect(screen.getAllByText(/Please select at least one service slot/i)).toHaveLength(2);
    expect(screen.getAllByText(/Please provide a reason for your absence/i)).toHaveLength(2);
    // No toast error
    expect(mockToastError).not.toHaveBeenCalled();
    expect(mockMutateSubmit).not.toHaveBeenCalled();
  });

  it('submits excuse request in Step 3 and renders success confirmation screen without toast errors', async () => {
    mockUseCurrentProfileQuery.mockReturnValue({
      data: {
        id: 'c81373ea-9878-43d9-95cb-64a0e98032f2',
        member_id: 'MEM-1001',
        full_name: 'Test Member',
        role: 'Prayer Coach',
      },
      isLoading: false,
    });
    mockMutateLookup.mockResolvedValueOnce({
      profile: {
        member_token: 'mlt2.mock.token',
        full_name: 'Test Member',
        first_name: 'Test',
        last_initial: 'M',
        role: 'Prayer Coach',
      },
    });
    mockMutateSubmit.mockResolvedValueOnce({ id: 'excuse-123' });

    renderPage();

    // Advance from Step 2 to Step 3
    const confirmButton = await screen.findByRole('button', { name: 'Yes, I confirm' });
    fireEvent.click(confirmButton);

    // Select date from SundayCalendarPicker
    const datePickerButton = screen.getByLabelText(/Sunday Service Date/i);
    fireEvent.click(datePickerButton);
    const pickDateButton = await screen.findByRole('button', { name: /Pick Upcoming Sunday/i });
    fireEvent.click(pickDateButton);

    // Select 12:00 NN service slot
    const slot12nn = screen.getByRole('checkbox', { name: /12:00 NN/i });
    fireEvent.click(slot12nn);
    expect(slot12nn).toHaveAttribute('aria-checked', 'true');

    // Fill reason
    const reasonInput = screen.getByLabelText(/Reason for Absence/i);
    fireEvent.change(reasonInput, { target: { value: 'Work conference' } });

    // Submit form opens confirmation dialog
    fireEvent.click(screen.getByRole('button', { name: 'Submit Excuse Request' }));

    const confirmSubmitButton = await screen.findByRole('button', {
      name: 'Confirm & Submit Excuse',
    });
    fireEvent.click(confirmSubmitButton);

    await waitFor(() => {
      expect(mockMutateSubmit).toHaveBeenCalledWith(
        expect.objectContaining({
          user_id: 'c81373ea-9878-43d9-95cb-64a0e98032f2',
          member_id: 'MEM-1001',
          request_date: mockUpcomingSunday.dateOnly,
          services: ['12NN'],
          reason: 'Work conference',
        }),
      );
    });

    expect(
      await screen.findByRole('heading', { name: 'Excuse Request Submitted!' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/"Work conference"/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Submit Another Request/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Go Home/i })).toBeInTheDocument();
    expect(mockToastSuccess).toHaveBeenCalledWith('Excuse request submitted successfully');
    expect(mockToastError).not.toHaveBeenCalled();
  });

  it('displays inline AlertBanner on submission error without toast error', async () => {
    mockUseCurrentProfileQuery.mockReturnValue({
      data: {
        id: 'c81373ea-9878-43d9-95cb-64a0e98032f2',
        member_id: 'MEM-1001',
        full_name: 'Test Member',
        role: 'Prayer Coach',
      },
      isLoading: false,
    });
    mockMutateLookup.mockResolvedValueOnce({
      profile: {
        member_token: 'mlt2.mock.token',
        full_name: 'Test Member',
        first_name: 'Test',
        last_initial: 'M',
        role: 'Prayer Coach',
      },
    });
    mockMutateSubmit.mockRejectedValueOnce(new Error('Network error submitting excuse'));

    renderPage();

    // Advance to Step 3
    const confirmButton = await screen.findByRole('button', { name: 'Yes, I confirm' });
    fireEvent.click(confirmButton);

    // Select date
    const datePickerButton = screen.getByLabelText(/Sunday Service Date/i);
    fireEvent.click(datePickerButton);
    fireEvent.click(await screen.findByRole('button', { name: /Pick Upcoming Sunday/i }));

    // Select service
    fireEvent.click(screen.getByRole('checkbox', { name: /9:00 AM/i }));

    // Fill reason
    fireEvent.change(screen.getByLabelText(/Reason for Absence/i), {
      target: { value: 'Feeling unwell' },
    });

    // Submit form opens confirmation dialog
    fireEvent.click(screen.getByRole('button', { name: 'Submit Excuse Request' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm & Submit Excuse' }));

    // Error banner inside the form is shown
    expect(await screen.findByText('Network error submitting excuse')).toBeInTheDocument();
    // No toast error
    expect(mockToastError).not.toHaveBeenCalled();
  });

  it('redirects to home page when clicking Cancel button in Step 3', async () => {
    mockUseCurrentProfileQuery.mockReturnValue({
      data: {
        id: 'c81373ea-9878-43d9-95cb-64a0e98032f2',
        member_id: 'MEM-1001',
        full_name: 'Test Member',
        role: 'Prayer Coach',
      },
      isLoading: false,
    });
    mockMutateLookup.mockResolvedValueOnce({
      profile: {
        member_token: 'mlt2.mock.token',
        full_name: 'Test Member',
        first_name: 'Test',
        last_initial: 'M',
        role: 'Prayer Coach',
      },
    });

    renderPage();

    // Advance to Step 3
    const confirmButton = await screen.findByRole('button', { name: 'Yes, I confirm' });
    fireEvent.click(confirmButton);

    expect(await screen.findByText('Step 3: Excuse Details')).toBeInTheDocument();

    const cancelButton = screen.getByRole('button', { name: 'Cancel' });
    fireEvent.click(cancelButton);

    expect(mockNavigate).toHaveBeenCalledWith(ROUTE_PATHS.home);
  });

  it('renders loading skeleton in Step 3 while commitments are still fetching without flashing default form', async () => {
    mockUseCurrentProfileQuery.mockReturnValue({
      data: {
        id: 'c81373ea-9878-43d9-95cb-64a0e98032f2',
        member_id: 'MEM-1001',
        full_name: 'Test Member',
        role: 'Prayer Coach',
      },
      isLoading: false,
    });
    mockMutateLookup.mockResolvedValueOnce({
      profile: {
        member_token: 'mlt2.mock.token',
        full_name: 'Test Member',
        first_name: 'Test',
        last_initial: 'M',
        role: 'Prayer Coach',
      },
    });
    mockUseExcuseSundayForecastQuery.mockImplementation(
      (params?: { requestDate?: string; enabled?: boolean }) => {
        if (!params?.requestDate && params?.enabled) {
          return { data: undefined, isLoading: true, isError: false };
        }
        return { data: undefined, isLoading: false, isError: false };
      },
    );

    renderPage();

    // Advance to Step 3
    fireEvent.click(await screen.findByRole('button', { name: 'Yes, I confirm' }));

    expect(await screen.findByText('Step 3: Excuse Details')).toBeInTheDocument();
    expect(screen.getByText('Loading your Sunday schedule...')).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: /9:00 AM/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Submit Excuse Request' })).not.toBeInTheDocument();
    expect(screen.queryByText(/No regular Sunday commitments on file/i)).not.toBeInTheDocument();
  });

  it('prefetches Sunday commitments on Step 2 before advancing to Step 3', async () => {
    mockUseCurrentProfileQuery.mockReturnValue({
      data: {
        id: 'c81373ea-9878-43d9-95cb-64a0e98032f2',
        member_id: 'MEM-1001',
        full_name: 'Test Member',
        role: 'Prayer Coach',
      },
      isLoading: false,
    });
    mockMutateLookup.mockResolvedValueOnce({
      profile: {
        member_token: 'mlt2.mock.token',
        full_name: 'Test Member',
        first_name: 'Test',
        last_initial: 'M',
        role: 'Prayer Coach',
      },
    });

    renderPage();

    expect(await screen.findByText('Step 2: Confirm Your Details')).toBeInTheDocument();

    expect(mockUseExcuseSundayForecastQuery).toHaveBeenCalledWith(
      expect.objectContaining({
        memberToken: 'mlt2.mock.token',
        isAuthenticated: true,
        authUserId: 'c81373ea-9878-43d9-95cb-64a0e98032f2',
        enabled: true,
      }),
    );
  });

  it('does not prefetch commitments on Step 1 before a member is identified', () => {
    renderPage();

    expect(screen.getByText('Step 1: Find Your Profile')).toBeInTheDocument();
    expect(mockUseExcuseSundayForecastQuery).toHaveBeenCalledWith(
      expect.objectContaining({
        enabled: false,
      }),
    );
    expect(mockUseExcuseSundayForecastQuery).not.toHaveBeenCalledWith(
      expect.objectContaining({
        enabled: true,
      }),
    );
  });

  it('prefetches Sunday commitments on Step 2 for kiosk (unauthenticated) lookups using memberToken', async () => {
    mockMutateLookup.mockResolvedValueOnce({
      profile: {
        member_token: 'mlt2.kiosk.token',
        full_name: 'Test Kiosk Volunteer',
        first_name: 'Test',
        last_initial: 'V',
        role: 'Usher',
      },
    });

    renderPage();

    fireEvent.click(screen.getByRole('button', { name: /Scan via RFID reader/i }));
    fireEvent.change(screen.getByPlaceholderText(/Scan or enter your Member ID/i), {
      target: { value: 'MEM-3003' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    expect(await screen.findByText('Step 2: Confirm Your Details')).toBeInTheDocument();
    expect(mockUseExcuseSundayForecastQuery).toHaveBeenCalledWith(
      expect.objectContaining({
        memberToken: 'mlt2.kiosk.token',
        isAuthenticated: false,
        enabled: true,
      }),
    );
  });

  it('falls back gracefully to the unfiltered default form when commitments query errors', async () => {
    mockUseCurrentProfileQuery.mockReturnValue({
      data: {
        id: 'c81373ea-9878-43d9-95cb-64a0e98032f2',
        member_id: 'MEM-1001',
        full_name: 'Test Member',
        role: 'Prayer Coach',
      },
      isLoading: false,
    });
    mockMutateLookup.mockResolvedValueOnce({
      profile: {
        member_token: 'mlt2.mock.token',
        full_name: 'Test Member',
        first_name: 'Test',
        last_initial: 'M',
        role: 'Prayer Coach',
      },
    });
    mockUseExcuseSundayForecastQuery.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
    });

    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Yes, I confirm' }));

    expect(await screen.findByText('Step 3: Excuse Details')).toBeInTheDocument();
    expect(screen.queryByText('Loading your Sunday schedule...')).not.toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /9:00 AM/i })).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /12:00 NN/i })).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /3:00 PM/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Submit Excuse Request' })).toBeInTheDocument();
  });

  it('shows blocking notice when volunteer has no Sunday commitments on file', async () => {
    mockUseCurrentProfileQuery.mockReturnValue({
      data: {
        id: 'c81373ea-9878-43d9-95cb-64a0e98032f2',
        member_id: 'MEM-1001',
        full_name: 'Test Member',
        role: 'Prayer Coach',
      },
      isLoading: false,
    });
    mockMutateLookup.mockResolvedValueOnce({
      profile: {
        member_token: 'mlt2.mock.token',
        full_name: 'Test Member',
        first_name: 'Test',
        last_initial: 'M',
        role: 'Prayer Coach',
      },
    });
    mockUseExcuseSundayForecastQuery.mockReturnValue({
      data: {
        success: true,
        memberCommitments: {
          first_sunday: [],
          second_sunday: [],
          third_sunday: [],
          fourth_sunday: [],
          fifth_sunday: [],
        },
        hasAnyCommitments: false,
      },
      isLoading: false,
      isError: false,
    });

    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Yes, I confirm' }));

    expect(await screen.findByText(/No regular Sunday commitments on file/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Submit Excuse Request' })).not.toBeInTheDocument();
  });

  it('filters selectable service slots to only committed slots for the chosen Sunday', async () => {
    mockUseCurrentProfileQuery.mockReturnValue({
      data: {
        id: 'c81373ea-9878-43d9-95cb-64a0e98032f2',
        member_id: 'MEM-1001',
        full_name: 'Test Member',
        role: 'Usher',
      },
      isLoading: false,
    });
    mockMutateLookup.mockResolvedValueOnce({
      profile: {
        member_token: 'mlt2.mock.token',
        full_name: 'Test Member',
        first_name: 'Test',
        last_initial: 'M',
        role: 'Usher',
      },
    });
    mockUseExcuseSundayForecastQuery.mockReturnValue({
      data: {
        success: true,
        memberCommitments: {
          first_sunday: ['9AM'],
          second_sunday: ['9AM'],
          third_sunday: ['9AM'],
          fourth_sunday: ['9AM'],
          fifth_sunday: ['9AM'],
        },
        hasAnyCommitments: true,
      },
      isLoading: false,
      isError: false,
    });

    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Yes, I confirm' }));

    // Before picking a Sunday, prompt is displayed
    expect(
      screen.getByText(/Select a Sunday date above to view your committed service slot/i),
    ).toBeInTheDocument();

    // Pick upcoming Sunday
    fireEvent.click(screen.getByLabelText(/Sunday Service Date/i));
    fireEvent.click(await screen.findByRole('button', { name: /Pick Upcoming Sunday/i }));

    // Only 9:00 AM is available
    expect(screen.getByRole('checkbox', { name: /9:00 AM/i })).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: /12:00 NN/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: /3:00 PM/i })).not.toBeInTheDocument();
  });

  it('closes confirmation dialog without submitting when clicking Go Back', async () => {
    mockUseCurrentProfileQuery.mockReturnValue({
      data: {
        id: 'c81373ea-9878-43d9-95cb-64a0e98032f2',
        member_id: 'MEM-1001',
        full_name: 'Test Member',
        role: 'Prayer Coach',
      },
      isLoading: false,
    });
    mockMutateLookup.mockResolvedValueOnce({
      profile: {
        member_token: 'mlt2.mock.token',
        full_name: 'Test Member',
        first_name: 'Test',
        last_initial: 'M',
        role: 'Prayer Coach',
      },
    });

    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Yes, I confirm' }));
    fireEvent.click(screen.getByLabelText(/Sunday Service Date/i));
    fireEvent.click(await screen.findByRole('button', { name: /Pick Upcoming Sunday/i }));
    fireEvent.click(screen.getByRole('checkbox', { name: /9:00 AM/i }));
    fireEvent.change(screen.getByLabelText(/Reason for Absence/i), {
      target: { value: 'Family commitment' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Submit Excuse Request' }));
    expect(await screen.findByText('Confirm Excuse Request')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Go Back' }));

    await waitFor(() => {
      expect(screen.queryByText('Confirm Excuse Request')).not.toBeInTheDocument();
    });
    expect(mockMutateSubmit).not.toHaveBeenCalled();
    expect(screen.getByText('Step 3: Excuse Details')).toBeInTheDocument();
  });

  it('disables Submit button with loading label while Sunday staffing forecast is loading', async () => {
    mockUseCurrentProfileQuery.mockReturnValue({
      data: {
        id: 'c81373ea-9878-43d9-95cb-64a0e98032f2',
        member_id: 'MEM-1001',
        full_name: 'Test Member',
        role: 'Prayer Coach',
      },
      isLoading: false,
    });
    mockMutateLookup.mockResolvedValueOnce({
      profile: {
        member_token: 'mlt2.mock.token',
        full_name: 'Test Member',
        first_name: 'Test',
        last_initial: 'M',
        role: 'Prayer Coach',
      },
    });
    mockUseExcuseSundayForecastQuery.mockImplementation((params?: { requestDate?: string }) => {
      if (params?.requestDate) {
        return { data: undefined, isLoading: true, isError: false };
      }
      return { data: undefined, isLoading: false, isError: false };
    });

    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Yes, I confirm' }));

    // Before selecting a date, Submit remains enabled so form validation can run
    expect(screen.getByRole('button', { name: 'Submit Excuse Request' })).toBeEnabled();

    // Pick upcoming Sunday — forecast query enters loading state
    fireEvent.click(screen.getByLabelText(/Sunday Service Date/i));
    fireEvent.click(await screen.findByRole('button', { name: /Pick Upcoming Sunday/i }));

    const submitButton = screen.getByRole('button', { name: 'Loading staffing forecast...' });
    expect(submitButton).toBeDisabled();
    expect(screen.queryByText('Confirm Excuse Request')).not.toBeInTheDocument();
  });

  it('re-enables Submit button (fail-open) if Sunday staffing forecast fails to load', async () => {
    mockUseCurrentProfileQuery.mockReturnValue({
      data: {
        id: 'c81373ea-9878-43d9-95cb-64a0e98032f2',
        member_id: 'MEM-1001',
        full_name: 'Test Member',
        role: 'Prayer Coach',
      },
      isLoading: false,
    });
    mockMutateLookup.mockResolvedValueOnce({
      profile: {
        member_token: 'mlt2.mock.token',
        full_name: 'Test Member',
        first_name: 'Test',
        last_initial: 'M',
        role: 'Prayer Coach',
      },
    });
    mockUseExcuseSundayForecastQuery.mockImplementation((params?: { requestDate?: string }) => {
      if (params?.requestDate) {
        return { data: undefined, isLoading: false, isError: true };
      }
      return { data: undefined, isLoading: false, isError: false };
    });

    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Yes, I confirm' }));
    fireEvent.click(screen.getByLabelText(/Sunday Service Date/i));
    fireEvent.click(await screen.findByRole('button', { name: /Pick Upcoming Sunday/i }));

    expect(screen.getByText(/Staffing forecast is temporarily unavailable/i)).toBeInTheDocument();
    const submitButton = screen.getByRole('button', { name: 'Submit Excuse Request' });
    expect(submitButton).toBeEnabled();
  });

  it('does not auto-lookup for kiosk sessions, skips Turnstile, and submits for the scanned member', async () => {
    mockUseAdminAuthQuery.mockReturnValue({
      data: {
        isAuthenticated: true,
        session: { user: { id: 'kiosk-auth-id', email: 'kiosk@example.com' } },
        adminRole: 'kiosk',
        permissions: ['canAccessAttendanceCheckIn'],
      },
      isLoading: false,
      isKioskSession: true,
    });
    mockUseCurrentProfileQuery.mockReturnValue({
      data: {
        id: 'c81373ea-9878-43d9-95cb-64a0e98032f2',
        member_id: 'MEM-KIOSK',
        full_name: 'Test Kiosk Account',
        role: 'Prayer Coach',
      },
      isLoading: false,
    });
    mockMutateLookup.mockResolvedValueOnce({
      profile: {
        member_token: 'mlt2.mock.token',
        full_name: 'Test Scanned Volunteer',
        first_name: 'Test Scanned',
        last_initial: 'V',
        role: 'Prayer Coach',
      },
    });
    mockUseExcuseSundayForecastQuery.mockReturnValue({
      data: {
        memberCommitments: {
          first_sunday: ['9AM'],
          second_sunday: ['9AM'],
          third_sunday: ['9AM'],
          fourth_sunday: ['9AM'],
          fifth_sunday: ['9AM'],
        },
        hasAnyCommitments: true,
      },
      isLoading: false,
      isError: false,
    });

    renderPage();

    // Kiosk stays on Step 1 and skips auto-lookup & Turnstile
    expect(screen.getByText('Step 1: Find Your Profile')).toBeInTheDocument();
    expect(mockMutateLookup).not.toHaveBeenCalled();
    expect(mockTurnstileWidget).toHaveBeenLastCalledWith({ enabled: false });

    // Scan another member on the kiosk
    fireEvent.click(screen.getByRole('button', { name: /Scan via RFID reader/i }));
    fireEvent.change(screen.getByPlaceholderText(/Scan or enter your Member ID/i), {
      target: { value: 'MEM-VOL-99' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));

    await waitFor(() => {
      expect(screen.getByText('Step 2: Confirm Your Details')).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: 'Scan Another Member' })).toBeInTheDocument();

    // Forecast query uses scanned member token rather than kiosk auth session
    expect(mockUseExcuseSundayForecastQuery).toHaveBeenCalledWith(
      expect.objectContaining({
        memberToken: 'mlt2.mock.token',
        isAuthenticated: false,
        authUserId: undefined,
        enabled: true,
      }),
    );

    // Proceed to Step 3 and submit
    fireEvent.click(screen.getByRole('button', { name: 'Yes, I confirm' }));
    fireEvent.click(screen.getByLabelText(/Sunday Service Date/i));
    fireEvent.click(await screen.findByRole('button', { name: /Pick Upcoming Sunday/i }));
    fireEvent.click(screen.getByRole('checkbox', { name: /9:00 AM/i }));
    fireEvent.change(screen.getByLabelText(/Reason for Absence/i), {
      target: { value: 'Out of town' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Submit Excuse Request' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm & Submit Excuse' }));

    await waitFor(() => {
      expect(mockMutateSubmit).toHaveBeenCalledWith(
        expect.objectContaining({
          member_token: 'mlt2.mock.token',
          request_date: mockUpcomingSunday.dateOnly,
          services: ['9AM'],
          reason: 'Out of town',
        }),
      );
    });
    const submittedPayload = mockMutateSubmit.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(submittedPayload.user_id).toBeUndefined();
    expect(submittedPayload.member_id).toBeUndefined();

    // Confirmation card must NOT leak the kiosk account's member_id
    expect(await screen.findByText('Excuse Request Submitted!')).toBeInTheDocument();
    expect(screen.queryByText(/MEM-KIOSK/)).not.toBeInTheDocument();
  });

  it('shows FormErrorSummary with missed required fields after invalid submit, supports Jump to first error, and clears once resolved', async () => {
    renderPage();

    // Advance to Step 3
    fireEvent.click(screen.getByRole('button', { name: /Scan via RFID reader/i }));
    fireEvent.change(screen.getByPlaceholderText(/Scan or enter your Member ID/i), {
      target: { value: 'MEM-2002' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Yes, I confirm' }));
    expect(await screen.findByText('Step 3: Excuse Details')).toBeInTheDocument();

    // Summary should NOT appear before submitting
    expect(
      screen.queryByText(/required fields? needs? attention before continuing/i),
    ).not.toBeInTheDocument();

    // Submit empty form
    fireEvent.click(screen.getByRole('button', { name: 'Submit Excuse Request' }));

    expect(
      await screen.findByText('3 required fields need attention before continuing.'),
    ).toBeInTheDocument();
    expect(screen.getByText(/Sunday Service Date:/i)).toBeInTheDocument();
    expect(screen.getByText(/Service Slots:/i)).toBeInTheDocument();
    expect(screen.getByText(/Reason for Absence:/i)).toBeInTheDocument();
    // Auto-focuses the first invalid field immediately on invalid submit
    expect(document.activeElement).toBe(document.getElementById('field-request-date'));

    // Move focus away, then confirm Jump to first error re-focuses it
    const jumpButton = screen.getByRole('button', { name: /Jump to first error/i });
    jumpButton.focus();
    fireEvent.click(jumpButton);
    expect(document.activeElement).toBe(document.getElementById('field-request-date'));

    // Resolve all required fields and verify summary clears
    fireEvent.click(screen.getByLabelText(/Sunday Service Date/i));
    fireEvent.click(await screen.findByRole('button', { name: /Pick Upcoming Sunday/i }));
    fireEvent.click(screen.getByRole('checkbox', { name: /9:00 AM/i }));
    fireEvent.change(screen.getByLabelText(/Reason for Absence/i), {
      target: { value: 'Family gathering' },
    });

    await waitFor(() => {
      expect(
        screen.queryByText(/required fields? needs? attention before continuing/i),
      ).not.toBeInTheDocument();
    });
  });
});
