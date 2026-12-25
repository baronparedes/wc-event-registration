import { faker } from '@faker-js/faker';
import { act, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderHookWithClient } from '@/__tests__/unit-test-utils';
import { FORM_MESSAGES, TOAST_MESSAGES } from '@/config/constants';
import {
  stepBadgeClassName,
  useEventRegistrationPageState,
} from '@/pages/events/[slug]/register/hooks';

const memberFirstName = faker.person.firstName();
const memberLastName = faker.person.lastName();
const memberFullName = `${memberFirstName} ${memberLastName}`;

const {
  mockUseParams,
  mockNavigate,
  mockUseAdminAuthQuery,
  mockUsePublicEventQuery,
  mockUsePublicEventFieldsQuery,
  mockUseEventSlotAvailabilityQuery,
  mockUseSubmitRegistrationMutation,
  mockUseCurrentProfileQuery,
  mockUseMemberLookupState,
  mockUseRfidAutoFocus,
  mockUseErrorWithFadeout,
  mockUseScanBuffer,
  mockUseKioskInactivityReset,
  mockShowLookupError,
  mockClearLookupError,
  mockFocusMemberIdInput,
  mockSubmitMutateAsync,
  mockToastError,
  mockToastSuccess,
  mockScanHandler,
  memberLookupState,
} = vi.hoisted(() => {
  const state = {
    matchedMember: null as {
      user_id: string;
      full_name: string;
      nickname: string | null;
      first_name: string;
      last_name: string;
    } | null,
    verifiedMemberCredential: null as string | null,
    memberIdHighlight: false,
    isRegistrationBlocked: false,
    isUpdateMode: false,
    lockedStepMessage: null as string | null,
    prefillResponses: null as Record<string, unknown> | null,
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
    mockNavigate: vi.fn(),
    mockUseAdminAuthQuery: vi.fn(),
    mockUsePublicEventQuery: vi.fn(),
    mockUsePublicEventFieldsQuery: vi.fn(),
    mockUseEventSlotAvailabilityQuery: vi.fn(),
    mockUseSubmitRegistrationMutation: vi.fn(),
    mockUseCurrentProfileQuery: vi.fn(),
    mockUseMemberLookupState: vi.fn(),
    mockUseRfidAutoFocus: vi.fn(),
    mockUseErrorWithFadeout: vi.fn(),
    mockUseScanBuffer: vi.fn(),
    mockUseKioskInactivityReset: vi.fn(),
    mockShowLookupError: vi.fn(),
    mockClearLookupError: vi.fn(),
    mockFocusMemberIdInput: vi.fn(),
    mockSubmitMutateAsync: vi.fn(),
    mockToastError: vi.fn(),
    mockToastSuccess: vi.fn(),
    mockScanHandler: { current: null as null | ((scanValue: string) => void) },
    memberLookupState: state,
  };
});

vi.mock('sonner', () => ({
  toast: {
    error: mockToastError,
    success: mockToastSuccess,
  },
}));

vi.mock('@/config/env', () => ({
  env: {
    supabaseUrl: 'http://127.0.0.1:54321',
    supabasePublishableKey: 'anon-key',
  },
}));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');

  return {
    ...actual,
    useParams: () => mockUseParams(),
    useNavigate: () => mockNavigate,
  };
});

vi.mock('@/hooks/domain/auth', () => ({
  useAdminAuthQuery: () => mockUseAdminAuthQuery(),
}));

vi.mock('@/hooks/domain/events', () => ({
  usePublicEventQuery: (...args: unknown[]) => mockUsePublicEventQuery(...args),
}));

vi.mock('@/hooks/domain/event-fields', () => ({
  usePublicEventFieldsQuery: (...args: unknown[]) => mockUsePublicEventFieldsQuery(...args),
  useEventSlotAvailabilityQuery: (...args: unknown[]) => mockUseEventSlotAvailabilityQuery(...args),
}));

vi.mock('@/hooks/domain/registrations', () => ({
  useSubmitRegistrationMutation: () => mockUseSubmitRegistrationMutation(),
}));

vi.mock('@/hooks/domain/members', () => ({
  useCurrentProfileQuery: () => mockUseCurrentProfileQuery(),
  useMemberLookupState: (...args: unknown[]) => mockUseMemberLookupState(...args),
}));

vi.mock('@/hooks/utils', () => ({
  useRfidAutoFocus: (...args: unknown[]) => {
    mockUseRfidAutoFocus(...args);
    return mockFocusMemberIdInput;
  },
  useErrorWithFadeout: (...args: unknown[]) => mockUseErrorWithFadeout(...args),
  useScanBuffer: (...args: unknown[]) => {
    mockUseScanBuffer(...args);
    const [handler] = args as [(scanValue: string) => void];
    mockScanHandler.current = handler;
  },
  useKioskInactivityReset: (...args: unknown[]) => mockUseKioskInactivityReset(...args),
}));

describe('useEventRegistrationPageState', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    memberLookupState.matchedMember = null;
    memberLookupState.verifiedMemberCredential = null;
    memberLookupState.isRegistrationBlocked = false;
    memberLookupState.isUpdateMode = false;
    memberLookupState.prefillResponses = null;
    memberLookupState.handleLookupSubmit.mockReset();
    memberLookupState.clearMember.mockReset();
    memberLookupState.reset.mockReset();
    memberLookupState.lookupForm.reset.mockReset();

    mockUseParams.mockReturnValue({ slug: 'sample-event' });
    mockUseAdminAuthQuery.mockReturnValue({
      data: { isAuthenticated: false, session: null, adminRole: null, permissions: [] },
      isLoading: false,
    });
    mockUseCurrentProfileQuery.mockReturnValue({ data: null, isLoading: false });
    mockUsePublicEventQuery.mockReturnValue({
      data: {
        status: 'available',
        event: {
          id: 'event-1',
          registration_opens_at: '2026-06-28T10:00:00.000Z',
          registration_closes_at: '2026-06-28T22:00:00.000Z',
        },
      },
      isLoading: false,
      isError: false,
    });
    mockUsePublicEventFieldsQuery.mockReturnValue({
      data: {
        validFields: [],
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
    mockSubmitMutateAsync.mockReset();
    mockToastError.mockReset();
    mockToastSuccess.mockReset();
    mockScanHandler.current = null;
    mockUseSubmitRegistrationMutation.mockReturnValue({
      mutateAsync: mockSubmitMutateAsync,
      isPending: false,
    });
    mockUseMemberLookupState.mockReturnValue(memberLookupState);
    mockUseRfidAutoFocus.mockReturnValue(mockFocusMemberIdInput);
    mockUseErrorWithFadeout.mockReturnValue({
      error: null,
      isFadingOut: false,
      showError: mockShowLookupError,
      clearError: mockClearLookupError,
    });
    mockUseKioskInactivityReset.mockReturnValue({ secondsRemaining: 120 });

    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockReturnValue({ matches: false }),
    });
  });

  it('returns badge styles by step state', () => {
    expect(stepBadgeClassName(2, 2)).toContain('bg-primary');
    expect(stepBadgeClassName(3, 1)).toContain('bg-secondary');
    expect(stepBadgeClassName(1, 3)).toContain('border-border');
  });

  it('derives wizard step 2 when member is matched so they confirm details before step 3', () => {
    memberLookupState.matchedMember = {
      user_id: 'user-1',
      full_name: memberFullName,
      nickname: null,
      first_name: memberFirstName,
      last_name: memberLastName,
    };
    memberLookupState.isRegistrationBlocked = false;

    const { result } = renderHookWithClient(() => useEventRegistrationPageState());

    expect(result.current.activeWizardStep).toBe(2);
  });

  it('builds remaining slots by role map and falls back to empty object when role allotments are missing', () => {
    mockUseEventSlotAvailabilityQuery.mockReturnValue({
      data: {
        success: true,
        event_id: 'event-1',
        fields: [
          {
            field_id: 'field-1',
            field_key: 'service_slot',
            field_label: 'Service Slot',
            options: [
              {
                value: 'morning',
                label: 'Morning',
                allotted_slots: 10,
                used_slots: 2,
                remaining_slots: 8,
                remaining_slots_by_role: {
                  volunteer: 5,
                },
              },
              {
                value: 'afternoon',
                label: 'Afternoon',
                allotted_slots: 10,
                used_slots: 3,
                remaining_slots: 7,
              },
            ],
          },
        ],
      },
      isLoading: false,
      isError: false,
    });

    const { result } = renderHookWithClient(() => useEventRegistrationPageState());

    expect(result.current.remainingSlotsByRoleByFieldOption).toEqual({
      service_slot: {
        morning: { volunteer: 5 },
        afternoon: {},
      },
    });
  });

  it('moves to blocked confirm step on already registered lookup failure', async () => {
    memberLookupState.handleLookupSubmit.mockResolvedValue({
      success: false,
      error: 'Already registered',
      reason: 'already_registered',
    });

    const { result } = renderHookWithClient(() => useEventRegistrationPageState());

    await act(async () => {
      await result.current.handleLookupSubmit({ memberId: 'WC-1' });
    });

    await waitFor(() => {
      expect(result.current.activeWizardStep).toBe(2);
    });
    expect(result.current.isEffectiveRegistrationBlocked).toBe(true);
    expect(mockShowLookupError).toHaveBeenCalledWith('Already registered', {
      autoFadeOut: false,
    });
  });

  it('sets submit error when slug is missing', async () => {
    mockUseParams.mockReturnValue({});
    memberLookupState.matchedMember = {
      user_id: 'user-1',
      full_name: memberFullName,
      nickname: null,
      first_name: memberFirstName,
      last_name: memberLastName,
    };
    memberLookupState.verifiedMemberCredential = 'WC-001';

    const { result } = renderHookWithClient(() => useEventRegistrationPageState());

    await act(async () => {
      await result.current.handleSubmitRegistration({});
    });

    expect(result.current.submitErrorMessage).toBe(FORM_MESSAGES.eventSlugMissing);
    expect(mockSubmitMutateAsync).not.toHaveBeenCalled();
  });

  it('handles lookup success by entering wizard confirm step', async () => {
    memberLookupState.handleLookupSubmit.mockResolvedValue({
      success: true,
      mode: 'update_registration',
    });

    const { result } = renderHookWithClient(() => useEventRegistrationPageState());

    await act(async () => {
      await result.current.handleLookupSubmit({ memberId: 'WC-1' });
    });

    expect(result.current.activeWizardStep).toBe(2);
    expect(mockFocusMemberIdInput).not.toHaveBeenCalled();
  });

  it('handles new registration lookup success by entering wizard confirm step', async () => {
    memberLookupState.handleLookupSubmit.mockResolvedValue({
      success: true,
      mode: 'new_registration',
    });

    const { result } = renderHookWithClient(() => useEventRegistrationPageState());

    await act(async () => {
      await result.current.handleLookupSubmit({ memberId: 'WC-1' });
    });

    expect(result.current.activeWizardStep).toBe(2);
  });

  it('handles non-blocking lookup failure by returning to step 1 in wizard', async () => {
    memberLookupState.handleLookupSubmit.mockResolvedValue({
      success: false,
      error: 'Not found',
      reason: 'not_found',
    });

    const { result } = renderHookWithClient(() => useEventRegistrationPageState());

    act(() => {
      result.current.setWizardStep(3);
    });

    await act(async () => {
      await result.current.handleLookupSubmit({ memberId: 'WC-404' });
    });

    expect(result.current.activeWizardStep).toBe(1);
    expect(result.current.isEffectiveRegistrationBlocked).toBe(false);
    expect(mockShowLookupError).toHaveBeenCalledWith('Not found', { autoFadeOut: false });
  });

  it('sets submit errors for missing member context and unavailable event', async () => {
    const { result } = renderHookWithClient(() => useEventRegistrationPageState());

    await act(async () => {
      await result.current.handleSubmitRegistration({});
    });
    expect(result.current.submitErrorMessage).toBe(FORM_MESSAGES.memberLookupRequired);

    memberLookupState.matchedMember = {
      user_id: 'user-1',
      full_name: memberFullName,
      nickname: null,
      first_name: memberFirstName,
      last_name: memberLastName,
    };
    memberLookupState.verifiedMemberCredential = 'WC-001';
    mockUsePublicEventQuery.mockReturnValue({
      data: { status: 'unavailable', reason: 'registration_closed' },
      isLoading: false,
      isError: false,
    });

    const rerendered = renderHookWithClient(() => useEventRegistrationPageState());
    await act(async () => {
      await rerendered.result.current.handleSubmitRegistration({});
    });

    expect(rerendered.result.current.submitErrorMessage).toBe(FORM_MESSAGES.eventNotAvailable);
  });

  it('handles submit failure and success paths including cancel update reset', async () => {
    memberLookupState.matchedMember = {
      user_id: 'user-1',
      full_name: memberFullName,
      nickname: null,
      first_name: memberFirstName,
      last_name: memberLastName,
    };
    memberLookupState.verifiedMemberCredential = 'WC-001';
    mockSubmitMutateAsync
      .mockResolvedValueOnce({
        success: false,
        error: 'Server unavailable',
      })
      .mockResolvedValueOnce({
        success: true,
        registration_id: 'reg-1',
      });

    const { result } = renderHookWithClient(() => useEventRegistrationPageState());
    const mockScrollIntoView = vi.fn();
    (result.current.titleAnchorRef as { current: unknown }).current = {
      scrollIntoView: mockScrollIntoView,
    };

    await act(async () => {
      await result.current.handleSubmitRegistration({});
    });
    expect(result.current.submitErrorMessage).toBe('Server unavailable');
    expect(mockToastError).toHaveBeenCalledWith('Server unavailable');

    await act(async () => {
      await result.current.handleSubmitRegistration({});
    });
    expect(result.current.submitSuccessMessage).toContain('reg-1');
    expect(result.current.isRegistrationConfirmed).toBe(true);
    expect(result.current.activeWizardStep).toBe(3);
    expect(mockFocusMemberIdInput).not.toHaveBeenCalled();
    expect(result.current.fieldErrorMessage('unknown')).toBeUndefined();

    act(() => {
      result.current.handleCancelUpdate();
    });
    expect(memberLookupState.reset).toHaveBeenCalled();
    expect(mockClearLookupError).toHaveBeenCalled();
  });

  it('maps duplicate blocked submission errors to the dedicated user message', async () => {
    memberLookupState.matchedMember = {
      user_id: 'user-1',
      full_name: memberFullName,
      nickname: null,
      first_name: memberFirstName,
      last_name: memberLastName,
    };
    memberLookupState.verifiedMemberCredential = 'WC-001';
    mockSubmitMutateAsync.mockResolvedValueOnce({
      success: false,
      error_code: 'duplicate_blocked',
      error: 'ignored',
    });

    const { result } = renderHookWithClient(() => useEventRegistrationPageState());

    await act(async () => {
      await result.current.handleSubmitRegistration({});
    });

    expect(result.current.submitErrorMessage).toBe('You have already registered for this event.');
    expect(mockToastError).toHaveBeenCalledWith(TOAST_MESSAGES.registration.alreadyRegistered);
  });

  it('maps duplicate compound key errors to inline unique field errors', async () => {
    memberLookupState.matchedMember = {
      user_id: 'user-1',
      full_name: memberFullName,
      nickname: null,
      first_name: memberFirstName,
      last_name: memberLastName,
    };
    memberLookupState.verifiedMemberCredential = 'WC-001';
    mockUsePublicEventFieldsQuery.mockReturnValue({
      data: {
        validFields: [
          {
            id: 'field-1',
            event_id: 'event-1',
            field_key: 'request_date',
            label: 'Request Date',
            field_type: 'date',
            is_required: true,
            is_active: true,
            placeholder: null,
            help_text: null,
            options: [],
            validation_rules: {
              unique_key_component: true,
            },
            display_order: 1,
          },
        ],
        issues: [],
      },
      isLoading: false,
      isError: false,
    });
    mockSubmitMutateAsync.mockResolvedValueOnce({
      success: false,
      error_code: 'duplicate_compound_key',
      error: 'ignored',
    });

    const { result } = renderHookWithClient(() => useEventRegistrationPageState());

    await act(async () => {
      await result.current.handleSubmitRegistration({ request_date: '2026-07-05' });
    });

    expect(result.current.fieldErrorMessage('request_date')).toBe(
      'A registration with the same unique field values already exists.',
    );
    expect(result.current.submitErrorMessage).toBe(
      'A registration with the same unique field values already exists.',
    );
  });

  it('maps validation failed responses to field errors and generic submit message', async () => {
    memberLookupState.matchedMember = {
      user_id: 'user-1',
      full_name: memberFullName,
      nickname: null,
      first_name: memberFirstName,
      last_name: memberLastName,
    };
    memberLookupState.verifiedMemberCredential = 'WC-001';
    mockSubmitMutateAsync.mockResolvedValueOnce({
      success: false,
      error_code: 'VALIDATION_FAILED',
      errors: [{ fieldKey: 'team_name', message: 'Team name is required' }],
    });

    const { result } = renderHookWithClient(() => useEventRegistrationPageState());

    await act(async () => {
      await result.current.handleSubmitRegistration({ team_name: '' });
    });

    expect(result.current.submitErrorMessage).toBe(
      'Some answers need attention. Please review highlighted fields.',
    );
    expect(result.current.fieldErrorMessage('team_name')).toBe('Team name is required');
    expect(mockToastError).toHaveBeenCalledWith(
      'Some answers need attention. Please review highlighted fields.',
    );
  });

  it('returns a generic fallback when field error message is not a string', () => {
    const { result } = renderHookWithClient(() => useEventRegistrationPageState());

    act(() => {
      result.current.dynamicForm.setError('request_date', {
        type: 'manual',
        message: { detail: 'non-string' } as unknown as string,
      });
    });

    expect(result.current.fieldErrorMessage('request_date')).toBe('This field is invalid.');
  });

  it('keeps update-mode users on Step 3 confirmed state after successful submission', async () => {
    memberLookupState.matchedMember = {
      user_id: 'user-1',
      full_name: memberFullName,
      nickname: null,
      first_name: memberFirstName,
      last_name: memberLastName,
    };
    memberLookupState.verifiedMemberCredential = 'WC-001';
    memberLookupState.isUpdateMode = true;
    mockSubmitMutateAsync.mockResolvedValueOnce({
      success: true,
      registration_id: 'reg-2',
    });

    const { result } = renderHookWithClient(() => useEventRegistrationPageState());
    const mockScrollIntoView = vi.fn();
    (result.current.titleAnchorRef as { current: unknown }).current = {
      scrollIntoView: mockScrollIntoView,
    };

    await act(async () => {
      await result.current.handleSubmitRegistration({});
    });

    expect(result.current.isRegistrationConfirmed).toBe(true);
    expect(result.current.activeWizardStep).toBe(3);
    expect(mockScrollIntoView).not.toHaveBeenCalled();
    expect(mockFocusMemberIdInput).not.toHaveBeenCalled();
  });

  it('does not bypass dynamic step when user has not explicitly entered step 3', () => {
    memberLookupState.matchedMember = {
      user_id: 'user-1',
      full_name: memberFullName,
      nickname: null,
      first_name: memberFirstName,
      last_name: memberLastName,
    };
    memberLookupState.verifiedMemberCredential = 'WC-001';
    mockUsePublicEventFieldsQuery.mockReturnValue({
      data: {
        validFields: [],
        issues: [],
      },
      isLoading: false,
      isError: false,
    });

    const { result } = renderHookWithClient(() => useEventRegistrationPageState());

    expect(result.current.shouldBypassDynamicFieldsStepCard).toBe(false);
    expect(mockSubmitMutateAsync).not.toHaveBeenCalled();
  });

  it('auto-submits once when user enters step 3 and there are no active fields', async () => {
    memberLookupState.matchedMember = {
      user_id: 'user-1',
      full_name: memberFullName,
      nickname: null,
      first_name: memberFirstName,
      last_name: memberLastName,
    };
    memberLookupState.verifiedMemberCredential = 'WC-001';
    mockUsePublicEventFieldsQuery.mockReturnValue({
      data: {
        validFields: [],
        issues: [],
      },
      isLoading: false,
      isError: false,
    });
    mockSubmitMutateAsync.mockResolvedValueOnce({
      success: true,
      registration_id: 'reg-no-fields',
    });

    const { result } = renderHookWithClient(() => useEventRegistrationPageState());

    act(() => {
      result.current.enterWizardCompleteStep();
    });

    await waitFor(() => {
      expect(mockSubmitMutateAsync).toHaveBeenCalledTimes(1);
    });

    await waitFor(() => {
      expect(result.current.isRegistrationConfirmed).toBe(true);
    });
  });
});
