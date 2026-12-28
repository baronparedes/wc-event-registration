import { useRef } from 'react';

import { AlertCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

import { MemberSignInRequiredCard } from '@/components/domain/auth';
import {
  EmptyState,
  LoadingState,
  SectionCard,
  Spinner,
  StepIndicator,
  TurnstileWidget,
} from '@/components/ui';
import { Button } from '@/components/ui/Button';
import { EventHeaderCard } from '@/components/ui/EventHeaderCard';
import { ROUTE_PATHS, TIMING } from '@/config/constants';
import { useWizardStepScroll } from '@/hooks/utils';

import { DynamicFieldsStepCard, MemberLookupStepCard, ProfileStepCard } from './components';
import { useEventRegistrationPageState } from './hooks';

export function EventRegistrationPage() {
  const stepOneRef = useRef<HTMLDivElement | null>(null);
  const stepTwoRef = useRef<HTMLDivElement | null>(null);

  const navigate = useNavigate();

  const {
    slug,
    eventQuery,
    availability,
    isGateReady,
    eventWindowText,
    activeWizardStep,
    memberLookup,
    handleLookupSubmit,
    lookupErrorMessage,
    lookupErrorFadeOut,
    memberIdInputRef,
    clearLookupError,
    enterWizardCompleteStep,
    resetToStepOne,
    dynamicFieldsStepRef,
    titleAnchorRef,
    eventFieldsQuery,
    activeFields,
    remainingSlotsByFieldOption,
    remainingSlotsByRoleByFieldOption,
    dynamicForm,
    handleSubmitRegistration,
    fieldErrorMessage,
    submitMutation,
    submitErrorMessage,
    submitSuccessMessage,
    isRegistrationConfirmed,
    handleCancelUpdate,
    handleConfirmAcknowledged,
    enterWizardConfirmStep,
    isEffectiveRegistrationBlocked,
    shouldBypassDynamicFieldsStepCard,
    isSignedIn,
    shouldSkipCaptcha,
    isVerifyingSignedInMember,
    publicRegistrationAccess,
    isPublicOnly,
    isSignedInMembersOnly,
  } = useEventRegistrationPageState();

  useWizardStepScroll(activeWizardStep, [stepOneRef, stepTwoRef, dynamicFieldsStepRef]);

  if (eventQuery.isLoading) {
    return (
      <section className="mx-auto max-w-5xl space-y-6">
        <SectionCard
          title={
            <span className="inline-flex items-center gap-2">
              <Spinner size="sm" className="text-primary" aria-hidden="true" />
              <span>Loading...</span>
            </span>
          }
        >
          <div className="animate-pulse space-y-4">
            <div className="h-8 w-3/4 rounded bg-muted" />
            <div className="h-4 w-full rounded bg-muted" />
            <div className="h-4 w-full rounded bg-muted" />
          </div>
        </SectionCard>
      </section>
    );
  }

  if (eventQuery.data?.status === 'unavailable' && eventQuery.data?.reason === 'auth_required') {
    return (
      <MemberSignInRequiredCard entityLabel="event" authReason={eventQuery.data.auth_reason} />
    );
  }

  if (
    eventQuery.data?.status === 'unavailable' &&
    eventQuery.data?.reason === 'not_found_or_unpublished'
  ) {
    return (
      <section className="mx-auto max-w-5xl space-y-6">
        <EmptyState
          icon={<AlertCircle />}
          title="Registration Unavailable"
          description="This event is not available."
          action={
            <div className="flex gap-3 pt-2">
              <Button onClick={() => navigate(ROUTE_PATHS.home)} variant="default">
                Go Home
              </Button>
              <Button onClick={() => navigate(-1)} variant="primaryOutline">
                Go Back
              </Button>
            </div>
          }
        />
      </section>
    );
  }
  return (
    <section ref={titleAnchorRef} className="mx-auto max-w-5xl space-y-6">
      <EventHeaderCard
        slug={slug}
        isLoading={eventQuery.isLoading}
        isError={eventQuery.isError}
        availability={availability}
        isGateReady={isGateReady}
        eventWindowText={eventWindowText}
        defaultExpanded={false}
      />

      {!isGateReady && (
        <SectionCard
          title="Registration Is Not Open Yet"
          wrapperClassName="rounded-2xl border border-dashed border-primary/35 bg-primary/5 p-6"
        >
          <p className="text-sm text-muted">
            This event is not accepting registrations right now. Please check back later.
          </p>
        </SectionCard>
      )}

      {isGateReady && isPublicOnly && (
        <SectionCard
          title="Public Registration Only"
          wrapperClassName="rounded-2xl border border-border bg-surface p-6 shadow-sm"
        >
          <div className="space-y-4">
            <p className="text-sm text-muted">
              This event is only open for guest and public registrations. Member registration is not
              available for this event.
            </p>
            <Button
              className="w-full"
              onClick={() => navigate(`/events/${slug}/register-public`)}
              size="lg"
              type="button"
              variant="default"
            >
              Continue as Guest
            </Button>
          </div>
        </SectionCard>
      )}

      {isGateReady && !isPublicOnly && (
        <div className="space-y-6">
          <StepIndicator
            currentStep={activeWizardStep}
            totalSteps={3}
            labels={['Scan', 'Confirm', 'Complete']}
            categoryLabel="Registration steps"
          />

          {activeWizardStep === 1 && (
            <div ref={stepOneRef} className="space-y-4 scroll-mt-24">
              {isVerifyingSignedInMember || isSignedInMembersOnly ? (
                <SectionCard title="Verifying Registration Details">
                  <LoadingState
                    layout="horizontal"
                    message="Checking your member profile..."
                    className="py-4"
                  />
                </SectionCard>
              ) : (
                <MemberLookupStepCard
                  slug={slug}
                  lookupForm={memberLookup.lookupForm}
                  onLookupSubmit={handleLookupSubmit}
                  isLookupPending={memberLookup.isLookupPending}
                  lookupErrorMessage={lookupErrorMessage}
                  suppressLookupWarning={memberLookup.isRegistrationBlocked}
                  memberIdInputRef={memberIdInputRef}
                  shouldHighlightInput={memberLookup.memberIdHighlight}
                  onDismissLookupError={clearLookupError}
                  allowNameLookup={
                    availability?.status === 'available' && availability.event
                      ? Boolean(availability.event.metadata?.allow_name_lookup)
                      : false
                  }
                  allowMemberRegistration={publicRegistrationAccess !== 'public'}
                  allowPublicRegistration={
                    publicRegistrationAccess === 'members_and_public' ||
                    publicRegistrationAccess === 'public'
                  }
                />
              )}
            </div>
          )}

          {activeWizardStep === 2 && (
            <div ref={stepTwoRef} className="space-y-4 scroll-mt-24">
              <ProfileStepCard
                matchedMember={memberLookup.matchedMember}
                isUpdateMode={memberLookup.isUpdateMode}
                isRegistrationBlocked={isEffectiveRegistrationBlocked}
                shouldFadeDetails={false}
                countdownMs={isSignedIn ? undefined : TIMING.registrationWizardConfirmTimeoutMs}
                onTimeout={isSignedIn ? undefined : resetToStepOne}
                onContinueToStepThree={
                  isEffectiveRegistrationBlocked ? undefined : enterWizardCompleteStep
                }
              />

              {!isSignedInMembersOnly && (
                <div className="flex flex-wrap gap-2">
                  <Button
                    className="w-full"
                    onClick={resetToStepOne}
                    size="lg"
                    type="button"
                    variant={isEffectiveRegistrationBlocked ? 'accent' : 'primaryOutline'}
                  >
                    Scan Another Member
                  </Button>
                </div>
              )}
            </div>
          )}

          {activeWizardStep === 3 && (
            <div ref={dynamicFieldsStepRef} className="space-y-4 scroll-mt-24">
              {shouldBypassDynamicFieldsStepCard ? (
                <div className="rounded-2xl border border-border bg-surface p-6 shadow-sm">
                  <p className="text-lg font-semibold text-text">Submitting registration...</p>
                  <p className="mt-1 text-sm text-muted">
                    No additional questions are required for this event.
                  </p>
                </div>
              ) : (
                <DynamicFieldsStepCard
                  matchedMember={memberLookup.matchedMember}
                  isLocked={memberLookup.isRegistrationBlocked}
                  shouldFadeLockedState={memberLookup.isRegistrationBlocked && lookupErrorFadeOut}
                  lockedMessage={memberLookup.lockedStepMessage}
                  onCancelUpdate={handleCancelUpdate}
                  isLoadingFields={eventFieldsQuery.isLoading}
                  isFieldsError={eventFieldsQuery.isError}
                  fieldConfigIssues={eventFieldsQuery.data?.issues ?? []}
                  activeFields={activeFields}
                  remainingSlotsByFieldOption={remainingSlotsByFieldOption}
                  remainingSlotsByRoleByFieldOption={remainingSlotsByRoleByFieldOption}
                  dynamicForm={dynamicForm}
                  onSubmit={handleSubmitRegistration}
                  fieldErrorMessage={fieldErrorMessage}
                  isSubmitPending={submitMutation.isPending}
                  submitButtonLabel={getRegisterSubmitButtonLabel(
                    memberLookup.isUpdateMode,
                    activeFields.length === 0,
                  )}
                  submitErrorMessage={submitErrorMessage}
                  submitSuccessMessage={submitSuccessMessage}
                  isRegistrationConfirmed={isRegistrationConfirmed}
                  onConfirmAcknowledged={handleConfirmAcknowledged}
                  confirmAcknowledgedLabel={'Ready for Next Attendee'}
                  countdownMs={isSignedIn ? undefined : TIMING.registrationWizardConfirmedResetMs}
                  onCountdownTimeout={isSignedIn ? undefined : resetToStepOne}
                  inactivityTimeoutMs={isSignedIn ? undefined : TIMING.kioskInactivityResetMs}
                  onInactivityTimeout={isSignedIn ? undefined : resetToStepOne}
                />
              )}

              {isRegistrationConfirmed && isSignedIn && (
                <Button
                  className="w-full hover:bg-surface"
                  onClick={handleCancelUpdate}
                  size="lg"
                  type="button"
                  variant="primaryOutline"
                >
                  Back to Events
                </Button>
              )}

              {!isRegistrationConfirmed && !isSignedIn && (
                <Button
                  className="hover:bg-surface"
                  onClick={enterWizardConfirmStep}
                  size="lg"
                  type="button"
                  variant="primaryOutline"
                >
                  Back to Step 2
                </Button>
              )}
            </div>
          )}
        </div>
      )}
      <TurnstileWidget enabled={!shouldSkipCaptcha} />
    </section>
  );
}

function getRegisterSubmitButtonLabel(isUpdateMode: boolean, hasNoFields: boolean): string {
  if (isUpdateMode) return 'Update';
  return hasNoFields ? 'Confirm Registration' : 'Submit Registration';
}
