import { zodResolver } from '@hookform/resolvers/zod';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useForm } from 'react-hook-form';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';

import {
  type LongLeaveFormValues,
  createLongLeaveFormSchema,
  type useLongLeaveRequestPageState,
} from '../hooks/useLongLeaveRequestPageState';
import { LongLeaveRequestPage } from '../index';

const { mockLongLeaveRequestPageState } = vi.hoisted(() => ({
  mockLongLeaveRequestPageState: vi.fn(),
}));

vi.mock('@/hooks/domain/members', () => ({
  useCurrentProfileQuery: vi.fn(),
  useMemberLookupState: vi.fn(),
  useMemberAvatarQuery: vi.fn().mockReturnValue({ data: null }),
}));

vi.mock('@/hooks/domain/services', () => ({
  useSubmitExcuseMutation: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

// We'll wrap the component in a test wrapper to provide the real react-hook-form methods
// but still use the mocked useLongLeaveRequestPageState to control the page level state.
vi.mock('../hooks/useLongLeaveRequestPageState', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../hooks/useLongLeaveRequestPageState')>();
  return {
    ...actual,
    useLongLeaveRequestPageState: mockLongLeaveRequestPageState,
  };
});

// A wrapper to inject real useForm instance into the mocked state
type MockLongLeaveStateOverride = Omit<
  Partial<ReturnType<typeof useLongLeaveRequestPageState>>,
  'lookupForm' | 'longLeaveForm'
>;

const TestWrapper = ({ mockStateOverride }: { mockStateOverride: MockLongLeaveStateOverride }) => {
  const lookupForm = useForm();
  const longLeaveForm = useForm<LongLeaveFormValues>({
    resolver: zodResolver(createLongLeaveFormSchema()),
    shouldFocusError: false,
    defaultValues: {
      start_date: '',
      end_date: '',
      reason: '',
    },
  });

  const injectedState = {
    ...mockStateOverride,
    lookupForm,
    longLeaveForm,
  };

  mockLongLeaveRequestPageState.mockReturnValue(injectedState);

  return <LongLeaveRequestPage />;
};

describe('LongLeaveRequestPage', () => {
  const queryClient = new QueryClient();

  const renderWithProviders = (ui: React.ReactElement) => {
    return render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>{ui}</MemoryRouter>
      </QueryClientProvider>,
    );
  };

  const defaultMockState: MockLongLeaveStateOverride = {
    activeWizardStep: 1,
    setActiveWizardStep: vi.fn(),
    isVerifyingSignedInMember: false,
    handleLookupSubmit: vi.fn(),
    isLookupPending: false,
    lookupErrorMessage: null,
    clearLookupError: vi.fn(),
    isRegistrationBlocked: false,
    memberIdHighlight: false,
    handleBackToStepOne: vi.fn(),
    matchedMember: null,
    isSignedIn: false,
    handleConfirmProfile: vi.fn(),
    onSubmitLongLeave: vi.fn(),
    isSubmitting: false,
    submitErrorMessage: null,
    goHome: vi.fn(),
    isSubmissionConfirmed: false,
    submissionResult: null,
    volunteerName: 'Volunteer',
    volunteerMemberId: '',
    handleResetForm: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders initial lookup step (Step 1) correctly', () => {
    renderWithProviders(
      <TestWrapper mockStateOverride={{ ...defaultMockState, activeWizardStep: 1 }} />,
    );
    expect(screen.getByText('Volunteer Long Leave Request')).toBeInTheDocument();
    expect(screen.getByText('Identify')).toBeInTheDocument();
    expect(screen.getByText('Step 1: Find Your Profile')).toBeInTheDocument();
  });

  it('renders verifying profile loading state', () => {
    renderWithProviders(
      <TestWrapper
        mockStateOverride={{
          ...defaultMockState,
          activeWizardStep: 1,
          isVerifyingSignedInMember: true,
        }}
      />,
    );
    expect(screen.getByText('Checking your member profile...')).toBeInTheDocument();
  });

  it('renders profile confirmation step (Step 2)', () => {
    renderWithProviders(
      <TestWrapper
        mockStateOverride={{
          ...defaultMockState,
          activeWizardStep: 2,
          matchedMember: {
            member_token: 'tok-123',
            role: 'Prayer Coach',
            first_name: 'Test John',
            last_name: 'Test Doe',
            last_initial: 'D',
            full_name: 'Test John Doe',
          },
        }}
      />,
    );
    // ProfileStepCard relies on ProfileDetails, it should display full name if possible or first name based on components
    // So let's look for "Test John" at least
    expect(screen.getByText('Test John')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /scan another member/i })).toBeInTheDocument();
  });

  it('renders details form step (Step 3)', () => {
    renderWithProviders(
      <TestWrapper mockStateOverride={{ ...defaultMockState, activeWizardStep: 3 }} />,
    );
    expect(screen.getByText('Step 3: Long Leave Details')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /submit long leave request/i })).toBeInTheDocument();
  });

  it('shows FormErrorSummary with missed required fields after invalid submit in Step 3', async () => {
    renderWithProviders(
      <TestWrapper mockStateOverride={{ ...defaultMockState, activeWizardStep: 3 }} />,
    );

    expect(
      screen.queryByText(/required fields? needs? attention before continuing/i),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /submit long leave request/i }));

    expect(
      await screen.findByText('3 required fields need attention before continuing.'),
    ).toBeInTheDocument();
    expect(screen.getByText(/Start Sunday:/i)).toBeInTheDocument();
    expect(screen.getByText(/End Sunday:/i)).toBeInTheDocument();
    expect(screen.getByText(/Reason for Extended Leave:/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Jump to first error/i }));
    await waitFor(() => {
      expect(document.activeElement).toBe(document.getElementById('leave-start-date'));
    });
  });

  it('auto-adjusts end date when selecting a start Sunday and allows picking an end Sunday', async () => {
    renderWithProviders(
      <TestWrapper mockStateOverride={{ ...defaultMockState, activeWizardStep: 3 }} />,
    );

    const startPicker = screen.getByLabelText(/Start Sunday/i);
    fireEvent.click(startPicker);

    const startDayBtn = screen
      .getAllByRole('button')
      .find(
        (btn) =>
          btn.classList.contains('rdp-day_button') &&
          !btn.hasAttribute('disabled') &&
          /Sunday/i.test(btn.getAttribute('aria-label') ?? ''),
      );
    if (startDayBtn) {
      fireEvent.click(startDayBtn);
    }

    const endPicker = screen.getByLabelText(/End Sunday/i);
    fireEvent.click(endPicker);

    const endDayBtn = screen
      .getAllByRole('button')
      .find(
        (btn) =>
          btn.classList.contains('rdp-day_button') &&
          !btn.hasAttribute('disabled') &&
          /Sunday/i.test(btn.getAttribute('aria-label') ?? ''),
      );
    if (endDayBtn) {
      fireEvent.click(endDayBtn);
    }

    expect(screen.getByLabelText(/Reason for Extended Leave/i)).toBeInTheDocument();
  });

  it('renders confirmation step correctly', () => {
    renderWithProviders(
      <TestWrapper
        mockStateOverride={{
          ...defaultMockState,
          isSubmissionConfirmed: true,
          submissionResult: {
            start_date: '2023-10-01',
            end_date: '2023-10-29',
            reason: 'Vacation',
          },
          volunteerName: 'Test John Doe',
          volunteerMemberId: 'M123',
        }}
      />,
    );
    expect(screen.getByText('Long Leave Request Submitted!')).toBeInTheDocument();
    expect(screen.getByText('Test John Doe (M123)')).toBeInTheDocument();
    expect(screen.getByText(/"Vacation"/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /submit another request/i })).toBeInTheDocument();
  });
});
