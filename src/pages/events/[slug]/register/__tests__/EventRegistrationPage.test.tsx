import { faker } from '@faker-js/faker';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { EventRegistrationPage } from '../index';

const signedInFirstName = faker.person.firstName();
const signedInLastName = faker.person.lastName();
const signedInFullName = `${signedInFirstName} ${signedInLastName}`;

const {
  mockUseParams,
  mockToastSuccess,
  mockToastError,
  mockUseAdminAuthQuery,
  mockUsePublicEventQuery,
  mockUsePublicEventFieldsQuery,
  mockUseEventSlotAvailabilityQuery,
  mockSubmitMutateAsync,
  mockUseSubmitRegistrationMutation,
  mockUseCurrentProfileQuery,
  mockUseMemberLookupState,
  mockUseRfidAutoFocus,
  mockUseErrorWithFadeout,
  mockUseScanBuffer,
  mockUseKioskInactivityReset,
  mockFocusMemberIdInput,
  mockScanBufferHandler,
  mockDynamicFieldsStepCard,
  mockProfileStepCard,
  mockTurnstileWidget,
  memberLookupState,
  mockNavigate,
} = vi.hoisted(() => {
  const lookupState = {
    matchedMember: {
      user_id: 'user-1',
      full_name: 'Test First Last',
      nickname: null,
      first_name: 'Test First',
      last_name: 'Test Last',
    },
    verifiedMemberCredential: 'WC-001',
    memberIdHighlight: false,
    isRegistrationBlocked: false,
    isUpdateMode: false,
    lockedStepMessage: null,
    prefillResponses: null,
    lookupForm: {
      reset: vi.fn(),
      register: vi.fn(),
      handleSubmit: vi.fn(),
      formState: { errors: {} },
      setValue: vi.fn(),
      watch: vi.fn(),
      getValues: vi.fn(),
      control: {},
    },
    isLookupPending: false,
    handleLookupSubmit: vi.fn(),
    clearMember: vi.fn(),
    reset: vi.fn(),
  };

  return {
    mockUseParams: vi.fn(),
    mockToastSuccess: vi.fn(),
    mockToastError: vi.fn(),
    mockUseAdminAuthQuery: vi.fn(),
    mockUsePublicEventQuery: vi.fn(),
    mockUsePublicEventFieldsQuery: vi.fn(),
    mockUseEventSlotAvailabilityQuery: vi.fn(),
    mockSubmitMutateAsync: vi.fn(),
    mockUseSubmitRegistrationMutation: vi.fn(),
    mockUseCurrentProfileQuery: vi.fn(),
    mockUseMemberLookupState: vi.fn(),
    mockUseRfidAutoFocus: vi.fn(),
    mockUseErrorWithFadeout: vi.fn(),
    mockUseScanBuffer: vi.fn(),
    mockUseKioskInactivityReset: vi.fn(),
    mockFocusMemberIdInput: vi.fn(),
    mockScanBufferHandler: { current: null as null | ((scanValue: string) => void) },
    mockDynamicFieldsStepCard: vi.fn(),
    mockProfileStepCard: vi.fn(),
    mockTurnstileWidget: vi.fn(),
    memberLookupState: lookupState,
    mockNavigate: vi.fn(),
  };
});

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');

  return {
    ...actual,
    useParams: () => mockUseParams(),
    useNavigate: () => mockNavigate,
  };
});

vi.mock('sonner', () => ({
  toast: {
    success: mockToastSuccess,
    error: mockToastError,
  },
}));

vi.mock('@/config/env', () => ({
  env: {
    supabaseUrl: 'http://127.0.0.1:54321',
    supabasePublishableKey: 'anon-key',
  },
}));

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

vi.mock('@/hooks/domain/events', async () => {
  const actual =
    await vi.importActual<typeof import('@/hooks/domain/events')>('@/hooks/domain/events');

  return {
    ...actual,
    usePublicEventQuery: (...args: unknown[]) => mockUsePublicEventQuery(...args),
  };
});

vi.mock('@/hooks/domain/event-fields', async () => {
  const actual = await vi.importActual<typeof import('@/hooks/domain/event-fields')>(
    '@/hooks/domain/event-fields',
  );

  return {
    ...actual,
    usePublicEventFieldsQuery: (...args: unknown[]) => mockUsePublicEventFieldsQuery(...args),
    useEventSlotAvailabilityQuery: (...args: unknown[]) =>
      mockUseEventSlotAvailabilityQuery(...args),
  };
});

vi.mock('@/hooks/domain/registrations', async () => {
  const actual = await vi.importActual<typeof import('@/hooks/domain/registrations')>(
    '@/hooks/domain/registrations',
  );

  return {
    ...actual,
    useSubmitRegistrationMutation: () => mockUseSubmitRegistrationMutation(),
  };
});

vi.mock('@/hooks/domain/members', async () => {
  const actual =
    await vi.importActual<typeof import('@/hooks/domain/members')>('@/hooks/domain/members');

  return {
    ...actual,
    useCurrentProfileQuery: () => mockUseCurrentProfileQuery(),
    useMemberLookupState: (...args: unknown[]) => mockUseMemberLookupState(...args),
  };
});

vi.mock('@/hooks/utils', async () => {
  const actual = await vi.importActual<typeof import('@/hooks/utils')>('@/hooks/utils');

  return {
    ...actual,
    useRfidAutoFocus: (...args: unknown[]) => {
      mockUseRfidAutoFocus(...args);
      return mockFocusMemberIdInput;
    },
    useErrorWithFadeout: (...args: unknown[]) => mockUseErrorWithFadeout(...args),
    useScanBuffer: (...args: unknown[]) => {
      mockUseScanBuffer(...args);

      const [handler] = args as [(scanValue: string) => void];
      mockScanBufferHandler.current = handler;
    },
    useKioskInactivityReset: (...args: unknown[]) => mockUseKioskInactivityReset(...args),
  };
});

vi.mock('@/components/ui/EventHeaderCard', () => ({
  EventHeaderCard: () => <div>Event Header</div>,
}));

vi.mock('@/pages/events/[slug]/register/components', () => ({
  MemberLookupStepCard: () => <div>Member Lookup</div>,
  ProfileStepCard: (props: {
    onContinueToStepThree?: () => void;
    onTimeout?: () => void;
    countdownMs?: number;
  }) => {
    mockProfileStepCard(props);
    return (
      <div>
        <div>Profile Step</div>
        {props.onContinueToStepThree && (
          <button onClick={props.onContinueToStepThree} type="button">
            Continue to Step 3
          </button>
        )}
        {props.onTimeout && (
          <button onClick={props.onTimeout} type="button">
            Trigger Step 2 Timeout
          </button>
        )}
      </div>
    );
  },
  LockedGateCard: () => <div>Locked Gate</div>,
  DynamicFieldsStepCard: (props: {
    submitButtonLabel?: string;
    submitErrorMessage: string | null;
    submitSuccessMessage: string | null;
    isRegistrationConfirmed?: boolean;
    onConfirmAcknowledged?: () => void;
    onSubmit: (values: Record<string, unknown>) => void | Promise<void>;
    onCountdownTimeout?: () => void;
    onInactivityTimeout?: () => void;
  }) => {
    mockDynamicFieldsStepCard(props);

    return (
      <div>
        <div>{props.submitButtonLabel}</div>
        {props.submitErrorMessage && <div>{props.submitErrorMessage}</div>}
        {props.submitSuccessMessage && <div>{props.submitSuccessMessage}</div>}
        <button onClick={() => void props.onSubmit({ team_name: 'A-Team' })} type="button">
          Trigger Submit
        </button>
        {props.onCountdownTimeout && (
          <button onClick={props.onCountdownTimeout} type="button">
            Trigger Step 3 Countdown
          </button>
        )}
        {props.onInactivityTimeout && (
          <button onClick={props.onInactivityTimeout} type="button">
            Trigger Step 3 Inactivity
          </button>
        )}
      </div>
    );
  },
}));

describe('EventRegistrationPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useRealTimers();
    mockUseParams.mockReturnValue({ slug: 'sample-event' });
    mockUseAdminAuthQuery.mockReturnValue({
      data: { isAuthenticated: false, session: null, adminRole: null, permissions: [] },
      isLoading: false,
    });
    mockUseCurrentProfileQuery.mockReturnValue({ data: null, isLoading: false });
    mockUseRfidAutoFocus.mockReturnValue(mockFocusMemberIdInput);
    mockUseErrorWithFadeout.mockReturnValue({
      error: null,
      isFadingOut: false,
      showError: vi.fn(),
      clearError: vi.fn(),
    });
    mockUseKioskInactivityReset.mockReturnValue({ secondsRemaining: 180 });
    mockUseSubmitRegistrationMutation.mockReturnValue({
      mutateAsync: mockSubmitMutateAsync,
      isPending: false,
    });
    mockUseMemberLookupState.mockReturnValue(memberLookupState);
    mockScanBufferHandler.current = null;
    mockUsePublicEventFieldsQuery.mockReturnValue({
      data: {
        validFields: [
          {
            id: 'field-1',
            event_id: 'event-1',
            field_key: 'team_name',
            label: 'Team Name',
            field_type: 'text',
            is_required: true,
            is_active: true,
            placeholder: null,
            help_text: null,
            options: [],
            validation_rules: {},
            display_order: 0,
          },
        ],
        issues: [],
      },
      isLoading: false,
      isError: false,
    });
    mockUseEventSlotAvailabilityQuery.mockReturnValue({
      data: {
        success: true,
        event_id: 'event-1',
        fields: [],
      },
      isLoading: false,
      isError: false,
    });

    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockReturnValue({ matches: false }),
    });
    vi.spyOn(globalThis.crypto, 'randomUUID').mockReturnValue(
      '11111111-1111-1111-1111-111111111111',
    );
  });

  it('renders locked gate when event is unavailable', () => {
    mockUsePublicEventQuery.mockReturnValue({
      data: { status: 'unavailable', reason: 'registration_closed' },
      isLoading: false,
      isError: false,
    });

    render(<EventRegistrationPage />);

    expect(screen.getByText('Registration Is Not Open Yet')).toBeInTheDocument();
  });

  it('submits registration successfully in update mode and surfaces success message', async () => {
    mockUseMemberLookupState.mockReturnValue({
      ...memberLookupState,
      isUpdateMode: true,
      prefillResponses: { team_name: 'Old Team' },
    });
    mockUsePublicEventQuery.mockReturnValue({
      data: {
        status: 'available',
        event: {
          id: 'event-1',
          slug: 'sample-event',
          title: 'Sample Event',
          description: null,
          location: null,
          starts_at: null,
          ends_at: null,
          registration_opens_at: null,
          registration_closes_at: null,
          registration_mode: 'open',
        },
        registration_count: 5,
      },
      isLoading: false,
      isError: false,
    });
    mockSubmitMutateAsync.mockResolvedValueOnce({
      success: true,
      registration_id: 'reg-1',
      status: 'updated',
      is_new: false,
      message: 'Updated',
    });

    render(<EventRegistrationPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Continue to Step 3' }));

    expect(screen.getByText('Update')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Trigger Submit' }));

    await waitFor(() => {
      expect(mockSubmitMutateAsync).toHaveBeenCalledWith({
        event_slug: 'sample-event',
        member_token: 'WC-001',
        responses: { team_name: 'A-Team' },
        idempotency_key: '11111111-1111-1111-1111-111111111111',
      });
    });

    await waitFor(() => {
      expect(
        screen.getByText('Registration submitted successfully. ID: reg-1'),
      ).toBeInTheDocument();
    });

    expect(mockToastSuccess).toHaveBeenCalledWith('Registration submitted successfully!');
  });

  it('surfaces duplicate-blocked submission errors', async () => {
    mockUsePublicEventQuery.mockReturnValue({
      data: {
        status: 'available',
        event: {
          id: 'event-1',
          slug: 'sample-event',
          title: 'Sample Event',
          description: null,
          location: null,
          starts_at: null,
          ends_at: null,
          registration_opens_at: null,
          registration_closes_at: null,
          registration_mode: 'open',
        },
        registration_count: 5,
      },
      isLoading: false,
      isError: false,
    });
    mockSubmitMutateAsync.mockResolvedValueOnce({
      success: false,
      error: 'Duplicate blocked',
      error_code: 'duplicate_blocked',
    });

    render(<EventRegistrationPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Continue to Step 3' }));

    fireEvent.click(screen.getByRole('button', { name: 'Trigger Submit' }));

    await waitFor(() => {
      expect(screen.getByText('You have already registered for this event.')).toBeInTheDocument();
    });

    expect(mockToastError).toHaveBeenCalledWith('Already registered for this event');
  });

  it('shows validation error when event slug is missing at submit time', async () => {
    mockUseParams.mockReturnValue({ slug: undefined });
    mockUsePublicEventQuery.mockReturnValue({
      data: {
        status: 'available',
        event: {
          id: 'event-1',
          slug: 'sample-event',
          title: 'Sample Event',
          description: null,
          location: null,
          starts_at: null,
          ends_at: null,
          registration_opens_at: null,
          registration_closes_at: null,
          registration_mode: 'open',
        },
        registration_count: 5,
      },
      isLoading: false,
      isError: false,
    });

    render(<EventRegistrationPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Continue to Step 3' }));

    fireEvent.click(screen.getByRole('button', { name: 'Trigger Submit' }));

    await waitFor(() => {
      expect(screen.getByText('Event slug is missing')).toBeInTheDocument();
    });

    expect(mockSubmitMutateAsync).not.toHaveBeenCalled();
  });

  it('shows unavailable-event error when submission is attempted while event is not available', async () => {
    mockUsePublicEventQuery.mockReturnValue({
      data: {
        status: 'unavailable',
        reason: 'registration_closed',
      },
      isLoading: false,
      isError: false,
    });

    render(<EventRegistrationPage />);

    expect(screen.getByText('Registration Is Not Open Yet')).toBeInTheDocument();
    expect(mockDynamicFieldsStepCard).not.toHaveBeenCalled();
  });

  it('runs scan-buffer success path and update-mode scroll branch', async () => {
    const runMemberLookupSubmit = vi.fn().mockResolvedValue({
      success: true,
      mode: 'update_registration',
    });

    mockUseMemberLookupState.mockReturnValue({
      ...memberLookupState,
      matchedMember: null,
      handleLookupSubmit: runMemberLookupSubmit,
    });

    mockUsePublicEventQuery.mockReturnValue({
      data: {
        status: 'available',
        event: {
          id: 'event-1',
          slug: 'sample-event',
          title: 'Sample Event',
          description: null,
          location: null,
          starts_at: null,
          ends_at: null,
          registration_opens_at: null,
          registration_closes_at: null,
          registration_mode: 'open',
        },
        registration_count: 5,
      },
      isLoading: false,
      isError: false,
    });

    render(<EventRegistrationPage />);

    expect(mockScanBufferHandler.current).toBeTypeOf('function');

    await mockScanBufferHandler.current?.('WC-100');

    expect(runMemberLookupSubmit).toHaveBeenCalledWith({ memberId: 'WC-100' });
  });

  it('keeps wizard update-mode lookups on step 2 before continuing', async () => {
    const runMemberLookupSubmit = vi.fn().mockResolvedValue({
      success: true,
      mode: 'update_registration',
    });

    mockUseMemberLookupState.mockReturnValue({
      ...memberLookupState,
      matchedMember: null,
      handleLookupSubmit: runMemberLookupSubmit,
    });

    mockUsePublicEventQuery.mockReturnValue({
      data: {
        status: 'available',
        event: {
          id: 'event-1',
          slug: 'sample-event',
          title: 'Sample Event',
          description: null,
          location: null,
          starts_at: null,
          ends_at: null,
          registration_opens_at: null,
          registration_closes_at: null,
          registration_mode: 'open',
        },
        registration_count: 5,
      },
      isLoading: false,
      isError: false,
    });

    render(<EventRegistrationPage />);

    await act(async () => {
      await mockScanBufferHandler.current?.('WC-100');
    });

    expect(screen.getByText('Profile Step')).toBeInTheDocument();
    expect(screen.queryByText('Update')).toBeNull();
    expect(screen.getByRole('button', { name: 'Continue to Step 3' })).toBeInTheDocument();
  });

  it('keeps blocked lookup results on wizard step 2 with the shared 15 second reset', async () => {
    const runMemberLookupSubmit = vi.fn().mockResolvedValue({
      success: false,
      error: 'You are already registered for this event.',
      reason: 'already_registered',
    });

    mockUseMemberLookupState.mockReturnValue({
      ...memberLookupState,
      matchedMember: null,
      isRegistrationBlocked: false,
      handleLookupSubmit: runMemberLookupSubmit,
    });

    mockUsePublicEventQuery.mockReturnValue({
      data: {
        status: 'available',
        event: {
          id: 'event-1',
          slug: 'sample-event',
          title: 'Sample Event',
          description: null,
          location: null,
          starts_at: null,
          ends_at: null,
          registration_opens_at: null,
          registration_closes_at: null,
          registration_mode: 'open',
        },
        registration_count: 5,
      },
      isLoading: false,
      isError: false,
    });

    render(<EventRegistrationPage />);

    await act(async () => {
      await mockScanBufferHandler.current?.('WC-102');
    });

    expect(screen.getByText('Profile Step')).toBeInTheDocument();
    expect(screen.queryByText('Member Lookup')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Trigger Step 2 Timeout' }));

    expect(screen.getByText('Member Lookup')).toBeInTheDocument();
  });

  it('keeps completed step badges styled when wizard reaches step 3', async () => {
    const runMemberLookupSubmit = vi.fn().mockResolvedValue({
      success: true,
      mode: 'new_registration',
    });

    mockUseMemberLookupState.mockReturnValue({
      ...memberLookupState,
      matchedMember: null,
      handleLookupSubmit: runMemberLookupSubmit,
    });

    mockUsePublicEventQuery.mockReturnValue({
      data: {
        status: 'available',
        event: {
          id: 'event-1',
          slug: 'sample-event',
          title: 'Sample Event',
          description: null,
          location: null,
          starts_at: null,
          ends_at: null,
          registration_opens_at: null,
          registration_closes_at: null,
          registration_mode: 'open',
        },
        registration_count: 5,
      },
      isLoading: false,
      isError: false,
    });

    render(<EventRegistrationPage />);

    await act(async () => {
      await mockScanBufferHandler.current?.('WC-101');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Continue to Step 3' }));

    expect(screen.getByText('Submit Registration')).toBeInTheDocument();
    expect(screen.getByText('1')).toHaveClass('bg-secondary');
    expect(screen.getByText('2')).toHaveClass('bg-secondary');
    expect(screen.getByText('3')).toHaveClass('bg-primary');
  });

  it('returns wizard users to step 1 if they stop on step 2 too long', async () => {
    const runMemberLookupSubmit = vi.fn().mockResolvedValue({
      success: true,
      mode: 'new_registration',
    });

    mockUseMemberLookupState.mockReturnValue({
      ...memberLookupState,
      matchedMember: null,
      handleLookupSubmit: runMemberLookupSubmit,
    });

    mockUsePublicEventQuery.mockReturnValue({
      data: {
        status: 'available',
        event: {
          id: 'event-1',
          slug: 'sample-event',
          title: 'Sample Event',
          description: null,
          location: null,
          starts_at: null,
          ends_at: null,
          registration_opens_at: null,
          registration_closes_at: null,
          registration_mode: 'open',
        },
        registration_count: 5,
      },
      isLoading: false,
      isError: false,
    });

    render(<EventRegistrationPage />);

    await act(async () => {
      await mockScanBufferHandler.current?.('WC-101');
    });

    expect(screen.getByText('Profile Step')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Trigger Step 2 Timeout' }));

    expect(screen.getByText('Member Lookup')).toBeInTheDocument();
  });

  it('returns wizard users to step 1 if they stop on step 3 for three minutes', async () => {
    const runMemberLookupSubmit = vi.fn().mockResolvedValue({
      success: true,
      mode: 'new_registration',
    });

    mockUseMemberLookupState.mockReturnValue({
      ...memberLookupState,
      matchedMember: null,
      handleLookupSubmit: runMemberLookupSubmit,
    });

    mockUsePublicEventQuery.mockReturnValue({
      data: {
        status: 'available',
        event: {
          id: 'event-1',
          slug: 'sample-event',
          title: 'Sample Event',
          description: null,
          location: null,
          starts_at: null,
          ends_at: null,
          registration_opens_at: null,
          registration_closes_at: null,
          registration_mode: 'open',
        },
        registration_count: 5,
      },
      isLoading: false,
      isError: false,
    });

    render(<EventRegistrationPage />);

    await act(async () => {
      await mockScanBufferHandler.current?.('WC-101');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Continue to Step 3' }));

    expect(screen.getByText('Submit Registration')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Trigger Step 3 Inactivity' }));

    expect(screen.getByText('Member Lookup')).toBeInTheDocument();
  });

  it('renders seamless verification loading state while verifying signed-in member', () => {
    mockUseCurrentProfileQuery.mockReturnValue({
      data: { member_id: 'MEM-100', full_name: signedInFullName },
      isLoading: true,
    });

    mockUseMemberLookupState.mockReturnValue({
      ...memberLookupState,
      matchedMember: null,
    });

    mockUsePublicEventQuery.mockReturnValue({
      data: {
        status: 'available',
        event: {
          id: 'event-1',
          slug: 'sample-event',
          title: 'Sample Event',
          registration_mode: 'open',
        },
      },
      isLoading: false,
      isError: false,
    });

    render(<EventRegistrationPage />);

    expect(screen.getByText('Verifying Registration Details')).toBeInTheDocument();
    expect(screen.getByText('Checking your member profile...')).toBeInTheDocument();
    expect(screen.queryByText('Member Lookup')).toBeNull();
  });

  it('renders Step 2 for signed-in members to confirm details before proceeding to Step 3 without Back to Step 2 button', async () => {
    mockUseCurrentProfileQuery.mockReturnValue({
      data: { member_id: 'MEM-100', full_name: signedInFullName },
      isLoading: false,
    });

    const runMemberLookupSubmit = vi.fn().mockResolvedValue({
      success: true,
      mode: 'new_registration',
    });

    mockUseMemberLookupState.mockReturnValue({
      ...memberLookupState,
      matchedMember: {
        user_id: 'user-signedin',
        full_name: signedInFullName,
        nickname: null,
        first_name: signedInFirstName,
        last_name: signedInLastName,
      },
      handleLookupSubmit: runMemberLookupSubmit,
    });

    mockUsePublicEventQuery.mockReturnValue({
      data: {
        status: 'available',
        event: {
          id: 'event-1',
          slug: 'sample-event',
          title: 'Sample Event',
          description: null,
          location: null,
          starts_at: null,
          ends_at: null,
          registration_opens_at: null,
          registration_closes_at: null,
          registration_mode: 'open',
        },
        registration_count: 5,
      },
      isLoading: false,
      isError: false,
    });

    render(<EventRegistrationPage />);

    await waitFor(() => {
      expect(screen.getByText('Profile Step')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Continue to Step 3' }));

    await waitFor(() => {
      expect(screen.getByText('Submit Registration')).toBeInTheDocument();
    });

    expect(screen.queryByText('Back to Step 2')).toBeNull();
  });

  it('shows Scan Another Member button on Step 2 when signed-in member is already registered and blocked', async () => {
    mockUseCurrentProfileQuery.mockReturnValue({
      data: { member_id: 'MEM-100', full_name: signedInFullName },
      isLoading: false,
    });

    const runMemberLookupSubmit = vi.fn().mockResolvedValue({
      success: false,
      error: 'Already registered for this event.',
      reason: 'already_registered',
    });

    mockUseMemberLookupState.mockReturnValue({
      ...memberLookupState,
      matchedMember: {
        user_id: 'user-signedin',
        full_name: signedInFullName,
        nickname: null,
        first_name: signedInFirstName,
        last_name: signedInLastName,
      },
      isRegistrationBlocked: true,
      handleLookupSubmit: runMemberLookupSubmit,
    });

    mockUsePublicEventQuery.mockReturnValue({
      data: {
        status: 'available',
        event: {
          id: 'event-1',
          slug: 'sample-event',
          title: 'Sample Event',
          description: null,
          location: null,
          starts_at: null,
          ends_at: null,
          registration_opens_at: null,
          registration_closes_at: null,
          registration_mode: 'open',
        },
        registration_count: 5,
      },
      isLoading: false,
      isError: false,
    });

    render(<EventRegistrationPage />);

    await waitFor(() => {
      expect(screen.getByText('Profile Step')).toBeInTheDocument();
    });

    const scanAnotherButton = screen.getByRole('button', { name: 'Scan Another Member' });
    expect(scanAnotherButton).toBeInTheDocument();
    fireEvent.click(scanAnotherButton);
    expect(memberLookupState.clearMember).toHaveBeenCalled();
  });

  it('renders public registration only banner when event public_registration_access is public and navigates to register-public on button click', () => {
    mockUsePublicEventQuery.mockReturnValue({
      data: {
        status: 'available',
        event: {
          id: 'event-1',
          slug: 'public-event',
          title: 'Public Only Event',
          description: null,
          location: null,
          starts_at: null,
          ends_at: null,
          registration_opens_at: null,
          registration_closes_at: null,
          registration_mode: 'open',
          allow_public_registrations: true,
          require_id_lookup: false,
          metadata: {
            public_registration_access: 'public',
          },
        },
        registration_count: 0,
      },
      isLoading: false,
      isError: false,
    });

    render(<EventRegistrationPage />);

    expect(screen.getByText('Public Registration Only')).toBeInTheDocument();
    expect(
      screen.getByText(
        'This event is only open for guest and public registrations. Member registration is not available for this event.',
      ),
    ).toBeInTheDocument();

    const guestButton = screen.getByRole('button', { name: 'Continue as Guest' });
    expect(guestButton).toBeInTheDocument();
    fireEvent.click(guestButton);

    expect(mockNavigate).toHaveBeenCalledWith('/events/sample-event/register-public');
  });

  it('shows Step 1 member lookup, keeps kiosk timers active, and skips Turnstile when logged in as kiosk', () => {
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
      data: { member_id: 'MEM-KIOSK', full_name: 'Test Kiosk Account' },
      isLoading: false,
    });
    mockUseMemberLookupState.mockReturnValue({
      ...memberLookupState,
      matchedMember: null,
    });
    mockUsePublicEventQuery.mockReturnValue({
      data: {
        status: 'available',
        event: {
          id: 'event-1',
          slug: 'sample-event',
          title: 'Sample Event',
          description: null,
          location: null,
          starts_at: null,
          ends_at: null,
          registration_opens_at: null,
          registration_closes_at: null,
          registration_mode: 'open',
          allow_public_registrations: false,
          require_id_lookup: true,
        },
        registration_count: 0,
      },
      isLoading: false,
      isError: false,
    });

    render(<EventRegistrationPage />);

    expect(screen.getByText('Member Lookup')).toBeInTheDocument();
    expect(screen.queryByText('Verifying Registration Details')).not.toBeInTheDocument();
    expect(memberLookupState.handleLookupSubmit).not.toHaveBeenCalled();
    expect(mockTurnstileWidget).toHaveBeenLastCalledWith({ enabled: false });
  });
});
