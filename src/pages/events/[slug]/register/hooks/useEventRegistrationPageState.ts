import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useForm } from 'react-hook-form';
import { useNavigate, useParams } from 'react-router-dom';

import { FORM_MESSAGES, ROUTE_PATHS, TIMING } from '@/config/constants';
import { useAdminAuthQuery } from '@/hooks/domain/auth';
import {
  useEventSlotAvailabilityQuery,
  usePublicEventFieldsQuery,
} from '@/hooks/domain/event-fields';
import { usePublicEventQuery } from '@/hooks/domain/events';
import { useCurrentProfileQuery, useMemberLookupState } from '@/hooks/domain/members';
import { useSubmitRegistrationMutation } from '@/hooks/domain/registrations';
import { useErrorWithFadeout, useRfidAutoFocus, useScanBuffer } from '@/hooks/utils';
import {
  type DynamicFieldResponseValues,
  type PublicEventField,
  createDynamicFieldDefaultValues,
} from '@/lib/domain/event-fields';
import { type PublicRegistrationAccess, derivePublicRegistrationAccess } from '@/lib/domain/events';

import {
  type WizardStep,
  buildRemainingSlotsByFieldOption,
  buildRemainingSlotsByRoleByFieldOption,
  formatUtcDateTime,
  normalizePrefillValueForField,
  stepBadgeClassName,
} from './registrationFieldUtils';
import { useRegistrationSubmission } from './useRegistrationSubmission';
import { useSignedInAutoLookup } from './useSignedInAutoLookup';

export { type WizardStep, stepBadgeClassName };

const EMPTY_PUBLIC_EVENT_FIELDS: PublicEventField[] = [];

export function useEventRegistrationPageState() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const memberIdInputRef = useRef<HTMLInputElement | null>(null);
  const dynamicFieldsStepRef = useRef<HTMLDivElement | null>(null);
  const titleAnchorRef = useRef<HTMLElement | null>(null);
  const [wizardStep, setWizardStep] = useState<WizardStep>(1);
  const [isWizardBlockedResult, setIsWizardBlockedResult] = useState(false);

  useEffect(() => {
    if (slug === 'excuse-request-2026') {
      navigate(ROUTE_PATHS.excuseRequest, { replace: true });
    }
  }, [slug, navigate]);

  const adminAuthQuery = useAdminAuthQuery();
  const profileQuery = useCurrentProfileQuery();
  const isAdminAuthLoading = adminAuthQuery.isLoading;
  const isKioskSession = adminAuthQuery.isKioskSession;
  const hasAuthSession = Boolean(adminAuthQuery.data?.session);
  const currentProfile = isKioskSession ? null : profileQuery.data;
  const isSignedIn = !isAdminAuthLoading && !isKioskSession && Boolean(currentProfile?.member_id);
  const shouldSkipCaptcha = isSignedIn || hasAuthSession;
  let eventAuthScope = 'anon';
  if (isSignedIn) {
    eventAuthScope = `member:${currentProfile?.member_id}`;
  } else if (hasAuthSession) {
    eventAuthScope = `user:${adminAuthQuery.data?.session?.user?.id ?? 'session'}`;
  }

  const eventQuery = usePublicEventQuery(slug ?? null, eventAuthScope);
  const availability = eventQuery.data;
  const isGateReady = availability?.status === 'available';

  const submitMutation = useSubmitRegistrationMutation(
    isGateReady ? availability.event?.id : undefined,
  );
  const memberLookup = useMemberLookupState(slug);
  const dynamicForm = useForm<DynamicFieldResponseValues>({
    defaultValues: {},
  });

  const { clearMember, lookupForm, handleLookupSubmit: runMemberLookupSubmit } = memberLookup;

  const activeWizardStep: WizardStep =
    wizardStep === 1 && memberLookup.matchedMember ? 2 : wizardStep;
  const isEffectiveRegistrationBlocked =
    memberLookup.isRegistrationBlocked || isWizardBlockedResult;

  const publicRegistrationAccess = useMemo<PublicRegistrationAccess>(() => {
    if (!availability || availability.status !== 'available' || !availability.event) {
      return 'members';
    }

    return derivePublicRegistrationAccess({
      public_registration_access: availability.event.metadata?.public_registration_access,
      allow_public_registrations: availability.event.allow_public_registrations,
      require_id_lookup: availability.event.require_id_lookup,
    });
  }, [availability]);
  const isPublicOnly = publicRegistrationAccess === 'public';
  const isSignedInMembersOnly = publicRegistrationAccess === 'signed_in_members';

  const isDynamicFieldGateReady =
    isGateReady &&
    !isPublicOnly &&
    Boolean(memberLookup.matchedMember) &&
    !memberLookup.isRegistrationBlocked;

  const eventWindowText = useMemo(() => {
    if (!availability || availability.status !== 'available') {
      return null;
    }

    return {
      opens: formatUtcDateTime(availability.event!.registration_opens_at),
      closes: formatUtcDateTime(availability.event!.registration_closes_at),
    };
  }, [availability]);

  const eventFieldsQuery = usePublicEventFieldsQuery(
    isDynamicFieldGateReady ? availability?.event!.id : undefined,
    'members',
  );
  const slotAvailabilityQuery = useEventSlotAvailabilityQuery(
    isGateReady ? availability.event!.id : undefined,
  );

  const activeFields = eventFieldsQuery.data?.validFields ?? EMPTY_PUBLIC_EVENT_FIELDS;
  const uniqueComponentFieldKeys = useMemo(
    () =>
      activeFields
        .filter((field) => field.validation_rules.unique_key_component === true)
        .map((field) => field.field_key),
    [activeFields],
  );
  const remainingSlotsByFieldOption = useMemo(
    () => buildRemainingSlotsByFieldOption(slotAvailabilityQuery.data?.fields ?? []),
    [slotAvailabilityQuery.data?.fields],
  );
  const remainingSlotsByRoleByFieldOption = useMemo(
    () => buildRemainingSlotsByRoleByFieldOption(slotAvailabilityQuery.data?.fields ?? []),
    [slotAvailabilityQuery.data?.fields],
  );

  const scrollToTitleAnchor = useCallback(() => {
    const scrollBehavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? 'auto'
      : 'smooth';
    if (titleAnchorRef.current) {
      titleAnchorRef.current.scrollIntoView({ behavior: scrollBehavior, block: 'start' });
    } else {
      window.scrollTo({ top: 0, behavior: scrollBehavior });
    }
  }, []);

  const scrollToDynamicFieldsStep = useCallback(() => {
    const scrollBehavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? 'auto'
      : 'smooth';
    dynamicFieldsStepRef.current?.scrollIntoView({ behavior: scrollBehavior, block: 'start' });
  }, []);

  const onSubmissionSuccess = useCallback(() => {
    setIsWizardBlockedResult(false);
    setWizardStep(3);
    scrollToDynamicFieldsStep();
  }, [scrollToDynamicFieldsStep]);

  const {
    submitErrorMessage,
    submitSuccessMessage,
    isRegistrationConfirmed,
    resetSubmissionState,
    handleSubmitRegistration,
  } = useRegistrationSubmission({
    slug,
    isEventAvailable: Boolean(
      availability && availability.status === 'available' && availability.event,
    ),
    hasMatchedMember: Boolean(memberLookup.matchedMember),
    verifiedMemberCredential: memberLookup.verifiedMemberCredential,
    activeFields,
    uniqueComponentFieldKeys,
    dynamicForm,
    submitMutation,
    onSubmissionSuccess,
  });

  const isRfidCaptureActive =
    isGateReady &&
    !isPublicOnly &&
    !isSignedInMembersOnly &&
    activeWizardStep === 1 &&
    memberLookup.matchedMember === null &&
    !memberLookup.isLookupPending;
  const isConfirmedStepScanCaptureActive =
    isGateReady &&
    !isPublicOnly &&
    !isSignedInMembersOnly &&
    activeWizardStep === 3 &&
    isRegistrationConfirmed;
  const isScanCaptureActive = isRfidCaptureActive || isConfirmedStepScanCaptureActive;
  const focusMemberIdInput = useRfidAutoFocus(memberIdInputRef, isRfidCaptureActive);

  const {
    error: lookupErrorMessage,
    isFadingOut: lookupErrorFadeOut,
    showError: showLookupError,
    clearError: clearLookupError,
  } = useErrorWithFadeout({
    fadeOutDelay: TIMING.registrationLookupFadeOutDelayMs,
    clearDelay: TIMING.registrationLookupClearDelayMs,
    autoFadeOut: true,
    onFadeStart: () => {
      if (titleAnchorRef.current) {
        titleAnchorRef.current.scrollIntoView({ behavior: 'auto', block: 'start' });
      } else {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    },
    onClear: () => {
      clearMember();
    },
  });

  const enterWizardConfirmStep = useCallback(() => {
    setIsWizardBlockedResult(false);
    setWizardStep(2);
  }, []);

  const resetToStepOne = useCallback(() => {
    clearMember();
    lookupForm.reset({ memberId: '' });
    resetSubmissionState();
    setIsWizardBlockedResult(false);
    clearLookupError();
    setWizardStep(1);
    focusMemberIdInput();
  }, [clearMember, lookupForm, resetSubmissionState, clearLookupError, focusMemberIdInput]);

  const handleLookupSuccess = useCallback(
    (mode: 'new_registration' | 'update_registration') => {
      void mode;
      enterWizardConfirmStep();
    },
    [enterWizardConfirmStep],
  );

  const handleLookupFailure = useCallback(
    (
      error: string,
      autoFadeOut: boolean,
      reason?: 'not_found' | 'already_registered' | 'lookup_unavailable',
    ) => {
      const shouldUseWizardBlockedStep = reason === 'already_registered';

      if (shouldUseWizardBlockedStep) {
        setIsWizardBlockedResult(true);
        setWizardStep(2);
      } else {
        setIsWizardBlockedResult(false);
        setWizardStep(1);
      }

      focusMemberIdInput();
      showLookupError(error, { autoFadeOut: shouldUseWizardBlockedStep ? false : autoFadeOut });
    },
    [focusMemberIdInput, showLookupError],
  );

  const { isVerifyingSignedInMember } = useSignedInAutoLookup({
    isGateReady,
    isPublicOnly,
    isProfileLoading: profileQuery.isLoading || isAdminAuthLoading,
    memberId: currentProfile?.member_id,
    hasMatchedMember: Boolean(memberLookup.matchedMember),
    hasLookupError: Boolean(lookupErrorMessage),
    isSignedIn,
    runMemberLookupSubmit,
    clearLookupError,
    resetSubmissionState,
    onLookupFailure: handleLookupFailure,
    onAutoLookupSuccess: enterWizardConfirmStep,
  });

  const handleScan = useCallback(
    async (scannedMemberId: string) => {
      if (isPublicOnly) return;
      resetSubmissionState();
      clearLookupError();
      const result = await runMemberLookupSubmit({ memberId: scannedMemberId });

      if (!result.success) {
        handleLookupFailure(
          result.error || FORM_MESSAGES.memberLookupFailed,
          result.reason === 'already_registered',
          result.reason,
        );
        return;
      }

      handleLookupSuccess(result.mode);
    },
    [
      isPublicOnly,
      resetSubmissionState,
      clearLookupError,
      runMemberLookupSubmit,
      handleLookupFailure,
      handleLookupSuccess,
    ],
  );
  useScanBuffer(handleScan, isScanCaptureActive, memberIdInputRef);

  useEffect(() => {
    const defaults = createDynamicFieldDefaultValues(activeFields);
    const normalizedPrefillResponses = memberLookup.prefillResponses
      ? activeFields.reduce<Record<string, unknown>>((acc, field) => {
          if (!(field.field_key in memberLookup.prefillResponses!)) {
            return acc;
          }

          acc[field.field_key] = normalizePrefillValueForField(
            memberLookup.prefillResponses![field.field_key],
            field.field_type,
          );
          return acc;
        }, {})
      : null;

    const merged = normalizedPrefillResponses
      ? { ...defaults, ...normalizedPrefillResponses }
      : defaults;
    dynamicForm.reset(merged, { keepDefaultValues: false });
    dynamicForm.clearErrors();
  }, [activeFields, memberLookup.prefillResponses, dynamicForm]);

  useEffect(() => {
    if (!isDynamicFieldGateReady) {
      dynamicForm.reset({});
    }
  }, [dynamicForm, isDynamicFieldGateReady]);

  const handleLookupSubmit = useCallback(
    async (values: Parameters<typeof runMemberLookupSubmit>[0]) => {
      if (isPublicOnly) return;
      resetSubmissionState();
      clearLookupError();
      const result = await runMemberLookupSubmit(values);

      if (!result.success) {
        handleLookupFailure(
          result.error || FORM_MESSAGES.memberLookupFailed,
          result.reason === 'already_registered',
          result.reason,
        );
        return;
      }

      handleLookupSuccess(result.mode);
    },
    [
      isPublicOnly,
      resetSubmissionState,
      clearLookupError,
      runMemberLookupSubmit,
      handleLookupFailure,
      handleLookupSuccess,
    ],
  );

  const shouldBypassDynamicFieldsStepCard =
    !isSignedIn &&
    wizardStep === 3 &&
    Boolean(memberLookup.matchedMember) &&
    !isEffectiveRegistrationBlocked &&
    !eventFieldsQuery.isLoading &&
    !eventFieldsQuery.isError &&
    (eventFieldsQuery.data?.issues?.length ?? 0) === 0 &&
    activeFields.length === 0 &&
    !isRegistrationConfirmed;

  const enterWizardCompleteStep = useCallback(() => {
    setIsWizardBlockedResult(false);
    setWizardStep(3);
    scrollToDynamicFieldsStep();

    const shouldAutoSubmitNoFields =
      !isSignedIn &&
      !isRegistrationConfirmed &&
      !isEffectiveRegistrationBlocked &&
      !eventFieldsQuery.isLoading &&
      !eventFieldsQuery.isError &&
      (eventFieldsQuery.data?.issues?.length ?? 0) === 0 &&
      activeFields.length === 0 &&
      !submitMutation.isPending &&
      submitErrorMessage === null;

    if (shouldAutoSubmitNoFields) {
      void handleSubmitRegistration({} as DynamicFieldResponseValues);
    }
  }, [
    activeFields.length,
    eventFieldsQuery.data?.issues?.length,
    eventFieldsQuery.isError,
    eventFieldsQuery.isLoading,
    handleSubmitRegistration,
    isEffectiveRegistrationBlocked,
    isRegistrationConfirmed,
    isSignedIn,
    scrollToDynamicFieldsStep,
    submitErrorMessage,
    submitMutation.isPending,
  ]);

  const fieldErrorMessage = useCallback(
    (fieldKey: string): string | undefined => {
      const maybeError = dynamicForm.formState.errors[fieldKey];
      if (!maybeError) {
        return undefined;
      }

      return typeof maybeError.message === 'string' ? maybeError.message : 'This field is invalid.';
    },
    [dynamicForm.formState.errors],
  );

  const handleCancelUpdate = useCallback(() => {
    if (isSignedIn) {
      navigate(ROUTE_PATHS.home);
      return;
    }

    dynamicForm.reset(createDynamicFieldDefaultValues(activeFields));
    memberLookup.reset();
    clearLookupError();
    resetSubmissionState();
    setIsWizardBlockedResult(false);
    setWizardStep(1);
    scrollToTitleAnchor();
  }, [
    isSignedIn,
    navigate,
    dynamicForm,
    activeFields,
    memberLookup,
    clearLookupError,
    resetSubmissionState,
    scrollToTitleAnchor,
  ]);

  const handleConfirmAcknowledged = useCallback(() => {
    resetToStepOne();
  }, [resetToStepOne]);

  return {
    slug,
    availability,
    eventQuery,
    eventWindowText,
    isGateReady,
    memberLookup,
    memberIdInputRef,
    dynamicFieldsStepRef,
    titleAnchorRef,
    lookupErrorMessage,
    lookupErrorFadeOut,
    clearLookupError,
    activeFields,
    remainingSlotsByFieldOption,
    remainingSlotsByRoleByFieldOption,
    eventFieldsQuery,
    dynamicForm,
    submitMutation,
    submitErrorMessage,
    submitSuccessMessage,
    isRegistrationConfirmed,
    handleLookupSubmit,
    handleSubmitRegistration,
    fieldErrorMessage,
    handleCancelUpdate,
    handleConfirmAcknowledged,
    resetToStepOne,
    activeWizardStep,
    isEffectiveRegistrationBlocked,
    enterWizardConfirmStep,
    enterWizardCompleteStep,
    setWizardStep,
    scrollToDynamicFieldsStep,
    shouldBypassDynamicFieldsStepCard,
    isSignedIn,
    shouldSkipCaptcha,
    currentProfile,
    isVerifyingSignedInMember,
    publicRegistrationAccess,
    isPublicOnly,
    isSignedInMembersOnly,
  };
}
