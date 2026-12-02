import { useEffect, useRef, useState } from 'react';

import { FORM_MESSAGES } from '@/config/constants';

type LookupFailureReason = 'not_found' | 'already_registered' | 'lookup_unavailable';

type LookupSubmitResult =
  | { success: true; mode: 'new_registration' | 'update_registration' }
  | { success: false; error?: string; reason?: LookupFailureReason };

function getLookupFailureDetails(result: LookupSubmitResult | undefined): {
  error: string;
  autoFadeOut: boolean;
  reason?: LookupFailureReason;
} | null {
  if (result?.success) return null;
  return {
    error: result?.error || FORM_MESSAGES.memberLookupFailed,
    autoFadeOut: result?.reason === 'already_registered',
    reason: result?.reason,
  };
}

export interface UseSignedInAutoLookupParams {
  isGateReady: boolean;
  isPublicOnly: boolean;
  isProfileLoading: boolean;
  memberId?: string | null;
  hasMatchedMember: boolean;
  hasLookupError: boolean;
  isSignedIn: boolean;
  runMemberLookupSubmit: (input: { memberId: string }) => Promise<LookupSubmitResult | undefined>;
  clearLookupError: () => void;
  resetSubmissionState: () => void;
  onLookupFailure: (error: string, autoFadeOut: boolean, reason?: LookupFailureReason) => void;
  onAutoLookupSuccess: () => void;
}

export function useSignedInAutoLookup({
  isGateReady,
  isPublicOnly,
  isProfileLoading,
  memberId,
  hasMatchedMember,
  hasLookupError,
  isSignedIn,
  runMemberLookupSubmit,
  clearLookupError,
  resetSubmissionState,
  onLookupFailure,
  onAutoLookupSuccess,
}: UseSignedInAutoLookupParams) {
  const [autoLookupStatus, setAutoLookupStatus] = useState<'idle' | 'executing' | 'completed'>(
    'idle',
  );
  const autoLookupAttemptedRef = useRef(false);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (
      !isGateReady ||
      isPublicOnly ||
      isProfileLoading ||
      !memberId ||
      hasMatchedMember ||
      autoLookupAttemptedRef.current
    ) {
      return;
    }

    autoLookupAttemptedRef.current = true;
    setAutoLookupStatus('executing');

    void Promise.resolve().then(async () => {
      try {
        if (!isMountedRef.current) return;

        resetSubmissionState();
        clearLookupError();

        const result = await runMemberLookupSubmit({ memberId });
        if (!isMountedRef.current) return;

        setAutoLookupStatus('completed');

        const failure = getLookupFailureDetails(result);
        if (failure) {
          onLookupFailure(failure.error, failure.autoFadeOut, failure.reason);
          return;
        }

        onAutoLookupSuccess();
      } catch {
        if (!isMountedRef.current) return;
        setAutoLookupStatus('completed');
        onLookupFailure(FORM_MESSAGES.memberLookupFailed, false, 'lookup_unavailable');
      }
    });
  }, [
    isGateReady,
    isPublicOnly,
    isProfileLoading,
    memberId,
    hasMatchedMember,
    runMemberLookupSubmit,
    clearLookupError,
    resetSubmissionState,
    onLookupFailure,
    onAutoLookupSuccess,
  ]);

  const isVerifyingSignedInMember =
    isGateReady &&
    !isPublicOnly &&
    !hasMatchedMember &&
    !hasLookupError &&
    (isProfileLoading || (isSignedIn && autoLookupStatus === 'executing'));

  return { isVerifyingSignedInMember };
}
