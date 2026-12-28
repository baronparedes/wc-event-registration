import { useRef } from 'react';

import { AlertCircle, Clock } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

import { MemberSignInRequiredCard } from '@/components/domain/auth';
import {
  Button,
  EmptyState,
  LoadingState,
  SectionCard,
  Spinner,
  StepIndicator,
  TurnstileWidget,
} from '@/components/ui';
import { ROUTE_PATHS, TIMING } from '@/config/constants';
import { useWizardStepScroll } from '@/hooks/utils';
import { formatDateTime } from '@/lib/infrastructure';
import { MemberLookupStepCard, ProfileStepCard } from '@/pages/events/[slug]/register/components';

import {
  FormConfirmationStepCard,
  FormFieldsStepCard,
  FormHeaderCard,
  GuestInfoStepCard,
} from './components';
import { useFormSubmissionPageState } from './hooks/useFormSubmissionPageState';

export function FormSubmissionPage() {
  const navigate = useNavigate();
  const stepOneRef = useRef<HTMLDivElement | null>(null);
  const stepTwoRef = useRef<HTMLDivElement | null>(null);
  const stepThreeRef = useRef<HTMLDivElement | null>(null);

  const {
    formQuery,
    form,
    isAuthRequired,
    authReason,
    isSignedInMembersOnly,
    isPublished,
    submissionAvailability,
    audience,
    allowIdLookup,
    allowNameLookup,
    respondentType,
    activeWizardStep,
    fields,
    fieldsLoading,
    fieldsError,
    dynamicForm,
    // Member lookup
    memberLookup,
    memberIdInputRef,
    lookupErrorMessage,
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
    isSubmitting,
    submitErrorMessage,
    submitSuccessMessage,
    isSubmissionConfirmed,
    submissionResult,
    resetForm,
    goHome,
  } = useFormSubmissionPageState();

  useWizardStepScroll(activeWizardStep, [stepOneRef, stepTwoRef, stepThreeRef]);

  if (formQuery.isLoading) {
    return (
      <section className="mx-auto max-w-5xl space-y-6">
        <SectionCard
          title={
            <span className="inline-flex items-center gap-2">
              <Spinner size="sm" className="text-primary" aria-hidden="true" />
              <span>Loading Form...</span>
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

  if (isAuthRequired) {
    return <MemberSignInRequiredCard entityLabel="form" authReason={authReason} />;
  }

  if (formQuery.isError || !form || !isPublished) {
    return (
      <section className="mx-auto max-w-5xl space-y-6">
        <EmptyState
          icon={<AlertCircle className="h-6 w-6" />}
          title="Form Unavailable"
          description="This form is not currently active or available."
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

  if (submissionAvailability.status === 'unavailable') {
    const isNotOpenYet = submissionAvailability.reason === 'not_open_yet';
    const unavailableTitle = isNotOpenYet ? 'Submissions Not Open Yet' : 'Submissions Closed';
    let unavailableDescription = 'Submissions for this form are currently closed.';
    if (isNotOpenYet) {
      unavailableDescription = form.submission_opens_at
        ? `This form opens for submissions on ${formatDateTime(form.submission_opens_at)}.`
        : 'This form is not open for submissions yet.';
    } else if (form.submission_closes_at) {
      unavailableDescription = `Submissions for this form closed on ${formatDateTime(form.submission_closes_at)}.`;
    }

    return (
      <section className="mx-auto max-w-5xl space-y-6">
        <FormHeaderCard
          form={form}
          isLoading={formQuery.isLoading}
          isError={formQuery.isError}
          defaultExpanded={true}
        />
        <SectionCard>
          <EmptyState
            icon={<Clock className="h-6 w-6" />}
            title={unavailableTitle}
            description={unavailableDescription}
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
        </SectionCard>
      </section>
    );
  }

  if (isSubmissionConfirmed && submissionResult) {
    return (
      <section className="mx-auto max-w-5xl space-y-6">
        <FormHeaderCard
          form={form}
          isLoading={formQuery.isLoading}
          isError={formQuery.isError}
          defaultExpanded={false}
        />
        <FormConfirmationStepCard
          submissionId={submissionResult.submission_id}
          status={submissionResult.status}
          message={submitSuccessMessage}
          onReset={isSignedInMembersOnly ? undefined : resetForm}
          onGoHome={goHome}
          countdownMs={isSignedIn ? undefined : TIMING.registrationWizardConfirmedResetMs}
          onCountdownTimeout={isSignedIn ? undefined : resetForm}
        />
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-5xl space-y-6">
      <FormHeaderCard
        form={form}
        isLoading={formQuery.isLoading}
        isError={formQuery.isError}
        defaultExpanded={false}
      />

      <div className="space-y-6">
        {respondentType === 'member' ? (
          <StepIndicator
            currentStep={activeWizardStep}
            totalSteps={3}
            labels={['Identify', 'Confirm', 'Questions']}
            categoryLabel="Form steps"
          />
        ) : (
          <StepIndicator
            currentStep={activeWizardStep}
            totalSteps={2}
            labels={['Your Info', 'Questions']}
            categoryLabel="Form steps"
          />
        )}

        {/* Member Flow */}
        {respondentType === 'member' && (
          <>
            {activeWizardStep === 1 && (
              <div ref={stepOneRef} className="space-y-4 scroll-mt-24">
                {isVerifyingSignedInMember || isSignedInMembersOnly ? (
                  <SectionCard title="Verifying Profile">
                    <LoadingState
                      layout="horizontal"
                      message="Checking your member profile..."
                      className="py-4"
                    />
                  </SectionCard>
                ) : (
                  <MemberLookupStepCard
                    lookupForm={memberLookup.lookupForm}
                    onLookupSubmit={handleLookupSubmit}
                    isLookupPending={memberLookup.isLookupPending}
                    lookupErrorMessage={lookupErrorMessage}
                    suppressLookupWarning={memberLookup.isRegistrationBlocked}
                    memberIdInputRef={memberIdInputRef}
                    shouldHighlightInput={memberLookup.memberIdHighlight}
                    onDismissLookupError={clearLookupError}
                    allowIdLookup={allowIdLookup}
                    allowNameLookup={allowNameLookup}
                    allowMemberRegistration={audience !== 'public'}
                    allowPublicRegistration={audience === 'members_and_public'}
                    onGuestClick={switchToGuestMode}
                    guestButtonLabel="Fill out as Guest"
                  />
                )}
              </div>
            )}

            {activeWizardStep === 2 && (
              <div ref={stepTwoRef} className="space-y-4 scroll-mt-24">
                <ProfileStepCard
                  matchedMember={memberLookup.matchedMember}
                  isUpdateMode={memberLookup.isUpdateMode}
                  isRegistrationBlocked={memberLookup.isRegistrationBlocked}
                  shouldFadeDetails={false}
                  countdownMs={isSignedIn ? undefined : TIMING.registrationWizardConfirmTimeoutMs}
                  onTimeout={isSignedIn ? undefined : resetForm}
                  onContinueToStepThree={
                    memberLookup.isRegistrationBlocked ? undefined : continueToQuestions
                  }
                />

                {!isSignedInMembersOnly && (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      className="w-full"
                      onClick={handleBackToStepOne}
                      size="lg"
                      type="button"
                      variant={memberLookup.isRegistrationBlocked ? 'accent' : 'primaryOutline'}
                    >
                      Scan Another Member
                    </Button>
                  </div>
                )}
              </div>
            )}

            {activeWizardStep === 3 && (
              <div ref={stepThreeRef} className="space-y-4 scroll-mt-24">
                {renderFormQuestionsStep({
                  fieldsLoading,
                  fieldsError,
                  fields,
                  dynamicForm,
                  onSubmit: handleSubmitForm,
                  isSubmitting,
                  submitErrorMessage,
                  submitButtonLabel: memberLookup.isUpdateMode
                    ? 'Update Submission'
                    : 'Submit Form',
                  onBack: isSignedIn ? undefined : handleBackToStepTwo,
                  inactivityTimeoutMs: isSignedIn ? undefined : TIMING.kioskInactivityResetMs,
                  onInactivityTimeout: isSignedIn ? undefined : resetForm,
                })}
              </div>
            )}
          </>
        )}

        {/* Guest Flow */}
        {respondentType === 'guest' && (
          <>
            {activeWizardStep === 1 && (
              <div ref={stepOneRef} className="space-y-4 scroll-mt-24">
                <GuestInfoStepCard
                  onSubmit={handleGuestInfoSubmit}
                  defaultValues={guestInfo ?? undefined}
                  allowSwitchToMember={audience === 'members_and_public'}
                  onSwitchToMember={switchToMemberMode}
                />
              </div>
            )}

            {activeWizardStep === 2 && (
              <div ref={stepTwoRef} className="space-y-4 scroll-mt-24">
                {renderFormQuestionsStep({
                  fieldsLoading,
                  fieldsError,
                  fields,
                  dynamicForm,
                  onSubmit: handleSubmitForm,
                  isSubmitting,
                  submitErrorMessage,
                  submitButtonLabel: 'Submit Form',
                  onBack: handleBackToStepOne,
                  inactivityTimeoutMs: isSignedIn ? undefined : TIMING.kioskInactivityResetMs,
                  onInactivityTimeout: isSignedIn ? undefined : resetForm,
                })}
              </div>
            )}
          </>
        )}
        <TurnstileWidget enabled={!shouldSkipCaptcha} />
      </div>
    </section>
  );
}

function renderFormQuestionsStep({
  fieldsLoading,
  fieldsError,
  fields,
  dynamicForm,
  onSubmit,
  isSubmitting,
  submitErrorMessage,
  submitButtonLabel,
  onBack,
  inactivityTimeoutMs,
  onInactivityTimeout,
}: {
  fieldsLoading: boolean;
  fieldsError: boolean;
  fields: React.ComponentProps<typeof FormFieldsStepCard>['fields'];
  dynamicForm: React.ComponentProps<typeof FormFieldsStepCard>['dynamicForm'];
  onSubmit: React.ComponentProps<typeof FormFieldsStepCard>['onSubmit'];
  isSubmitting: boolean;
  submitErrorMessage: string | null;
  submitButtonLabel: string;
  onBack?: () => void;
  inactivityTimeoutMs?: number;
  onInactivityTimeout?: () => void;
}) {
  if (fieldsLoading) {
    return (
      <SectionCard
        title={
          <span className="inline-flex items-center gap-2">
            <Spinner size="sm" className="text-primary" aria-hidden="true" />
            <span>Loading Questions...</span>
          </span>
        }
      >
        <div className="animate-pulse space-y-3">
          <div className="h-4 w-full rounded bg-muted" />
          <div className="h-4 w-5/6 rounded bg-muted" />
        </div>
      </SectionCard>
    );
  }

  if (fieldsError) {
    return (
      <SectionCard title="Error">
        <p className="text-sm text-danger">Failed to load form questions.</p>
      </SectionCard>
    );
  }

  return (
    <FormFieldsStepCard
      fields={fields}
      dynamicForm={dynamicForm}
      onSubmit={onSubmit}
      isSubmitting={isSubmitting}
      submitErrorMessage={submitErrorMessage}
      submitButtonLabel={submitButtonLabel}
      onBack={onBack}
      inactivityTimeoutMs={inactivityTimeoutMs}
      onInactivityTimeout={onInactivityTimeout}
    />
  );
}
