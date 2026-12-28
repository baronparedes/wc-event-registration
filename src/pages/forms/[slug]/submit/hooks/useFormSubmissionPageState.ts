import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useForm } from 'react-hook-form';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { z } from 'zod';

import { FORM_MESSAGES, ROUTE_PATHS, TIMING } from '@/config/constants';
import { useAdminAuthQuery } from '@/hooks/domain/auth';
import {
  useFormBySlugQuery,
  usePublicFormFieldsQuery,
  useSubmitFormMutation,
} from '@/hooks/domain/forms';
import { useCurrentProfileQuery, useMemberLookupState } from '@/hooks/domain/members';
import { useErrorWithFadeout, useRfidAutoFocus, useScanBuffer } from '@/hooks/utils';
import {
  type DynamicFieldResponseValues,
  buildDynamicFieldResponseSchema,
  createDynamicFieldDefaultValues,
} from '@/lib/domain/dynamic-fields';
import { filterVisibleFieldValues, isFieldVisible } from '@/lib/domain/field-visibility';
import {
  type FormField,
  getFormSubmissionAvailability,
  resolveFormMemberLookupMode,
} from '@/lib/domain/forms';
import { logger } from '@/lib/infrastructure';

import { type GuestInfoValues } from '../components';

const EMPTY_FORM_FIELDS: FormField[] = [];

export type RespondentType = 'member' | 'guest';

export function useFormSubmissionPageState() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();

  // Profile auto-detection for signed-in members (disabled for kiosk sessions)
  const { data: adminAuth, isLoading: isAdminAuthLoading, isKioskSession } = useAdminAuthQuery();
  const { data: rawCurrentProfile, isLoading: isProfileLoading } = useCurrentProfileQuery();
  const hasAuthSession = Boolean(adminAuth?.session);
  const currentProfile = isKioskSession ? null : rawCurrentProfile;
  const isSignedIn = !isAdminAuthLoading && !isKioskSession && Boolean(currentProfile?.member_id);
  const shouldSkipCaptcha = isSignedIn || hasAuthSession;
  let formAuthScope = 'anon';
  if (isSignedIn) {
    formAuthScope = `member:${currentProfile?.member_id}`;
  } else if (hasAuthSession) {
    formAuthScope = `user:${adminAuth?.session?.user?.id ?? 'session'}`;
  }

  const formQuery = useFormBySlugQuery(slug, formAuthScope);
  const form = formQuery.data?.form ?? null;
  const isAuthRequired = formQuery.data?.authRequired === true;
  const authReason = formQuery.data?.authReason;
  const isPublished = form?.status === 'published';
  const submissionAvailability = getFormSubmissionAvailability(form);
  const isSubmissionOpen = submissionAvailability.status === 'open';
  const audience = form?.audience ?? 'members';
  const isSignedInMembersOnly = audience === 'signed_in_members';
  const memberLookupMode = resolveFormMemberLookupMode(
    form?.metadata as Record<string, unknown> | null | undefined,
  );
  const allowIdLookup = !isSignedInMembersOnly && memberLookupMode !== 'name';
  const allowNameLookup = !isSignedInMembersOnly && memberLookupMode !== 'rfid';

  // Respondent mode: user override or default to audience setting
  const [userSelectedRespondentType, setUserSelectedRespondentType] =
    useState<RespondentType | null>(null);
  const respondentType: RespondentType =
    userSelectedRespondentType ?? (audience === 'public' ? 'guest' : 'member');

  // Wizard step: 1 (identity/info), 2 (profile confirm or questions), 3 (questions or complete)
  const [activeWizardStep, setActiveWizardStep] = useState<number>(1);

  // Guest info state
  const [guestInfo, setGuestInfo] = useState<GuestInfoValues | null>(null);

  // Member lookup state with formSlug
  const memberLookupConfig = useMemo(() => ({ formSlug: slug }), [slug]);
  const memberLookup = useMemberLookupState(memberLookupConfig);
  const {
    handleLookupSubmit: runMemberLookupSubmit,
    clearMember,
    reset: resetMemberLookup,
    matchedMember,
    verifiedMemberCredential,
    prefillResponses,
  } = memberLookup;

  const {
    error: lookupErrorMessage,
    isFadingOut: lookupErrorFadeOut,
    showError: showLookupError,
    clearError: clearLookupError,
  } = useErrorWithFadeout({
    fadeOutDelay: TIMING.registrationLookupFadeOutDelayMs,
    clearDelay: TIMING.registrationLookupClearDelayMs,
    autoFadeOut: true,
    onClear: () => {
      clearMember();
    },
  });

  const memberIdInputRef = useRef<HTMLInputElement | null>(null);
  const isMountedRef = useRef(true);
  const autoLookupAttemptedRef = useRef(false);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const [autoLookupStatus, setAutoLookupStatus] = useState<'idle' | 'executing' | 'completed'>(
    'idle',
  );
  const isVerifyingSignedInMember =
    isSignedIn && respondentType === 'member' && autoLookupStatus === 'executing';

  // Active fields query
  const audienceFilter = respondentType === 'member' ? 'members' : 'public';
  const formFieldsQuery = usePublicFormFieldsQuery(form?.id, audienceFilter);
  const fields = formFieldsQuery.data ?? EMPTY_FORM_FIELDS;

  // Compute form values during render instead of using useEffect to sync
  const formValues = useMemo(() => {
    const defaults = createDynamicFieldDefaultValues(fields);
    const prefill = prefillResponses ?? {};
    return { ...defaults, ...prefill };
  }, [fields, prefillResponses]);

  // Dynamic field responses form
  const dynamicForm = useForm<DynamicFieldResponseValues>({
    mode: 'onBlur',
    values: formValues,
  });

  // Submission mutation & state
  const submitMutation = useSubmitFormMutation();
  const [submitErrorMessage, setSubmitErrorMessage] = useState<string | null>(null);
  const [submitSuccessMessage, setSubmitSuccessMessage] = useState<string | null>(null);
  const [isSubmissionConfirmed, setIsSubmissionConfirmed] = useState(false);
  const [submissionResult, setSubmissionResult] = useState<{
    submission_id: string;
    status: 'submitted' | 'updated' | 'pending_approval';
  } | null>(null);

  // Continuous RFID capture & auto-focus (matches Event Registration kiosk behavior)
  const isPublicOnly = audience === 'public';
  const isRfidCaptureActive =
    isSubmissionOpen &&
    allowIdLookup &&
    respondentType === 'member' &&
    !isSubmissionConfirmed &&
    activeWizardStep === 1 &&
    matchedMember === null &&
    !memberLookup.isLookupPending &&
    !isVerifyingSignedInMember;
  const isConfirmedStepScanCaptureActive =
    isSubmissionOpen && !isPublicOnly && allowIdLookup && isSubmissionConfirmed;
  const isScanCaptureActive = isRfidCaptureActive || isConfirmedStepScanCaptureActive;
  const focusMemberIdInput = useRfidAutoFocus(memberIdInputRef, isRfidCaptureActive);

  const handleLookupFailure = useCallback(
    (error: string, reason?: 'not_found' | 'already_registered' | 'lookup_unavailable') => {
      const isAlreadyRegistered = reason === 'already_registered';
      setActiveWizardStep(isAlreadyRegistered ? 2 : 1);
      focusMemberIdInput();
      showLookupError(error, { autoFadeOut: !isAlreadyRegistered });
    },
    [focusMemberIdInput, showLookupError],
  );

  // Handle member lookup submit
  const handleLookupSubmit = useCallback(
    async (values: Parameters<typeof runMemberLookupSubmit>[0]) => {
      setSubmitErrorMessage(null);
      setSubmitSuccessMessage(null);
      setIsSubmissionConfirmed(false);
      setSubmissionResult(null);
      clearLookupError();

      const result = await runMemberLookupSubmit(values);

      if (!result.success) {
        handleLookupFailure(result.error || FORM_MESSAGES.memberLookupFailed, result.reason);
        return;
      }

      setActiveWizardStep(2);
    },
    [clearLookupError, handleLookupFailure, runMemberLookupSubmit],
  );

  // Global RFID scan handler (Step 1 & Confirmation screen)
  const handleScan = useCallback(
    async (scannedMemberId: string) => {
      if (!isSubmissionOpen || isPublicOnly || !allowIdLookup) return;

      setGuestInfo(null);
      setUserSelectedRespondentType(null);
      setSubmitErrorMessage(null);
      setSubmitSuccessMessage(null);
      setIsSubmissionConfirmed(false);
      setSubmissionResult(null);
      clearLookupError();

      const result = await runMemberLookupSubmit({ memberId: scannedMemberId });

      if (!result.success) {
        handleLookupFailure(result.error || FORM_MESSAGES.memberLookupFailed, result.reason);
        return;
      }

      setActiveWizardStep(2);
    },
    [
      allowIdLookup,
      clearLookupError,
      handleLookupFailure,
      isPublicOnly,
      isSubmissionOpen,
      runMemberLookupSubmit,
    ],
  );
  useScanBuffer(handleScan, isScanCaptureActive, memberIdInputRef);

  // Auto-verify signed-in member
  useEffect(() => {
    if (
      !form ||
      !isSubmissionOpen ||
      respondentType !== 'member' ||
      isProfileLoading ||
      isAdminAuthLoading ||
      isKioskSession ||
      !currentProfile?.member_id ||
      matchedMember ||
      autoLookupAttemptedRef.current
    ) {
      return;
    }

    autoLookupAttemptedRef.current = true;
    setAutoLookupStatus('executing');

    void Promise.resolve().then(async () => {
      const result = await runMemberLookupSubmit({ memberId: currentProfile.member_id });
      if (!isMountedRef.current) return;

      setAutoLookupStatus('completed');
      if (result.success) {
        setActiveWizardStep(3);
      } else if (result.reason === 'already_registered') {
        setActiveWizardStep(2);
      } else {
        showLookupError(result.error || FORM_MESSAGES.memberLookupFailed);
        setActiveWizardStep(1);
      }
    });
  }, [
    form,
    isSubmissionOpen,
    respondentType,
    isProfileLoading,
    isAdminAuthLoading,
    isKioskSession,
    currentProfile?.member_id,
    matchedMember,
    runMemberLookupSubmit,
    showLookupError,
  ]);

  // Handle guest info submit
  const handleGuestInfoSubmit = useCallback((data: GuestInfoValues) => {
    setGuestInfo(data);
    setSubmitErrorMessage(null);
    setSubmitSuccessMessage(null);
    setIsSubmissionConfirmed(false);
    setActiveWizardStep(2);
  }, []);

  // Switch between member and guest mode
  const switchToGuestMode = useCallback(() => {
    resetMemberLookup();
    clearLookupError();
    setUserSelectedRespondentType('guest');
    setActiveWizardStep(1);
  }, [clearLookupError, resetMemberLookup]);

  const switchToMemberMode = useCallback(() => {
    setGuestInfo(null);
    setUserSelectedRespondentType('member');
    setActiveWizardStep(1);
  }, []);

  // Continue from Step 2 to Step 3 for member flow
  const continueToQuestions = useCallback(() => {
    setActiveWizardStep(3);
  }, []);

  // Back navigation
  const handleBackToStepOne = useCallback(() => {
    resetMemberLookup();
    clearLookupError();
    setActiveWizardStep(1);
    focusMemberIdInput();
  }, [clearLookupError, focusMemberIdInput, resetMemberLookup]);

  const handleBackToStepTwo = useCallback(() => {
    setActiveWizardStep(2);
  }, []);

  // Submit form responses
  const handleSubmitForm = useCallback(
    async (values: DynamicFieldResponseValues) => {
      if (!slug || !form) {
        setSubmitErrorMessage('Form is not available.');
        return;
      }

      setSubmitErrorMessage(null);
      setSubmitSuccessMessage(null);
      dynamicForm.clearErrors();

      // Filter visible fields and validate against schema
      const formValues = dynamicForm.getValues();
      const visibleFields = fields.filter((field) => isFieldVisible(field, fields, formValues));
      const visibleSchema = buildDynamicFieldResponseSchema(visibleFields);

      const parsed = visibleSchema.safeParse(values);
      if (!parsed.success) {
        parsed.error.issues.forEach((issue: z.ZodIssue) => {
          const key = issue.path[0];
          if (typeof key === 'string') {
            dynamicForm.setError(key, {
              message: issue.message,
              type: 'manual',
            });
          }
        });
        return;
      }

      const cleanedResponses = filterVisibleFieldValues(fields, parsed.data);
      const idempotencyKey = crypto.randomUUID();

      let memberIdToSubmit: string | undefined;
      if (respondentType === 'member') {
        memberIdToSubmit = verifiedMemberCredential ?? currentProfile?.member_id ?? undefined;
        if (!memberIdToSubmit) {
          setSubmitErrorMessage(FORM_MESSAGES.memberLookupRequired);
          return;
        }
      }

      let guestInfoToSubmit: GuestInfoValues | undefined;
      if (respondentType === 'guest') {
        if (!guestInfo) {
          setSubmitErrorMessage('Guest information is required.');
          return;
        }
        guestInfoToSubmit = guestInfo;
      }

      const publicRegistrantInfoToSubmit = guestInfoToSubmit
        ? {
            first_name: guestInfoToSubmit.first_name,
            last_name: guestInfoToSubmit.last_name,
            email: guestInfoToSubmit.email,
            phone: guestInfoToSubmit.phone,
          }
        : undefined;

      let result: Awaited<ReturnType<typeof submitMutation.mutateAsync>>;
      try {
        result = await submitMutation.mutateAsync({
          form_slug: slug,
          member_id: memberIdToSubmit,
          public_registrant_info: publicRegistrantInfoToSubmit,
          responses: cleanedResponses,
          idempotency_key: idempotencyKey,
        });
      } catch (error) {
        logger.error('Form submission error:', error);
        let message = 'Failed to submit form.';
        if (error instanceof Error) {
          message = error.message;
        }
        if (message.includes('already submitted') || message.includes('duplicate_blocked')) {
          setSubmitErrorMessage('You have already submitted this form.');
          toast.error('You have already submitted this form.');
        } else {
          setSubmitErrorMessage(message);
          toast.error(message);
        }
        return;
      }

      if (!result.success) {
        if (result.error_code === 'duplicate_blocked') {
          setSubmitErrorMessage('You have already submitted this form.');
          toast.error('You have already submitted this form.');
        } else if (result.error_code === 'VALIDATION_FAILED' && Array.isArray(result.errors)) {
          result.errors.forEach((err: { fieldKey: string; message: string }) => {
            dynamicForm.setError(err.fieldKey, {
              type: 'manual',
              message: err.message,
            });
          });
          setSubmitErrorMessage('Some answers need attention. Please review highlighted fields.');
          toast.error('Some answers need attention. Please review highlighted fields.');
        } else {
          const fallbackError = result.error || 'Failed to submit form.';
          setSubmitErrorMessage(fallbackError);
          toast.error(fallbackError);
        }
        return;
      }

      setSubmissionResult({
        submission_id: result.submission_id,
        status: result.status,
      });
      setIsSubmissionConfirmed(true);
      setSubmitSuccessMessage(result.message);
      toast.success(result.message || 'Form submitted successfully!');
    },
    [
      slug,
      form,
      dynamicForm,
      fields,
      respondentType,
      verifiedMemberCredential,
      currentProfile?.member_id,
      guestInfo,
      submitMutation,
    ],
  );

  // Full reset
  const resetForm = useCallback(() => {
    resetMemberLookup();
    clearLookupError();
    setGuestInfo(null);
    setUserSelectedRespondentType(null);
    setIsSubmissionConfirmed(false);
    setSubmissionResult(null);
    setSubmitErrorMessage(null);
    setSubmitSuccessMessage(null);
    dynamicForm.reset(createDynamicFieldDefaultValues(fields));
    setActiveWizardStep(1);
    focusMemberIdInput();
  }, [clearLookupError, dynamicForm, fields, focusMemberIdInput, resetMemberLookup]);

  const fieldErrorMessage = useCallback(
    (fieldKey: string): string | undefined => {
      const error = dynamicForm.formState.errors[fieldKey];
      if (!error) return undefined;
      return typeof error.message === 'string' ? error.message : 'This field is invalid.';
    },
    [dynamicForm.formState.errors],
  );

  return {
    slug,
    formQuery,
    form,
    isAuthRequired,
    authReason,
    isSignedInMembersOnly,
    isPublished,
    submissionAvailability,
    audience,
    memberLookupMode,
    allowIdLookup,
    allowNameLookup,
    respondentType,
    activeWizardStep,
    fields,
    fieldsLoading: formFieldsQuery.isLoading,
    fieldsError: formFieldsQuery.isError,
    dynamicForm,
    fieldErrorMessage,
    // Member lookup
    memberLookup,
    memberIdInputRef,
    lookupErrorMessage,
    lookupErrorFadeOut,
    handleLookupSubmit,
    clearLookupError,
    isSignedIn,
    shouldSkipCaptcha,
    isVerifyingSignedInMember,
    // Guest info
    guestInfo,
    handleGuestInfoSubmit,
    // Mode toggles & navigation
    switchToGuestMode,
    switchToMemberMode,
    continueToQuestions,
    handleBackToStepOne,
    handleBackToStepTwo,
    // Submission
    handleSubmitForm,
    isSubmitting: submitMutation.isPending,
    submitErrorMessage,
    submitSuccessMessage,
    isSubmissionConfirmed,
    submissionResult,
    resetForm,
    goHome: () => navigate(ROUTE_PATHS.home),
  };
}
