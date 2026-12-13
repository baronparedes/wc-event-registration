import { useRef } from 'react';

import { StepIndicator, TurnstileWidget } from '@/components/ui';
import { useWizardStepScroll } from '@/hooks/utils';

import {
  ExcuseConfirmationStepCard,
  ExcuseDetailsStepCard,
  ExcuseHeaderCard,
  ExcuseLookupStepCard,
  ExcuseProfileConfirmStepCard,
  ExcuseSubmitConfirmDialog,
} from './components';
import { useExcuseRequestPageState } from './hooks/useExcuseRequestPageState';

export function ExcuseRequestPage() {
  const stepOneRef = useRef<HTMLDivElement | null>(null);
  const stepTwoRef = useRef<HTMLDivElement | null>(null);
  const stepThreeRef = useRef<HTMLDivElement | null>(null);

  const {
    activeWizardStep,
    isVerifyingSignedInMember,
    lookupForm,
    handleLookupSubmit,
    isLookupPending,
    lookupErrorMessage,
    clearLookupError,
    isRegistrationBlocked,
    memberIdHighlight,
    handleBackToStepOne,
    matchedMember,
    isSignedIn,
    shouldSkipCaptcha,
    handleConfirmProfile,
    excuseForm,
    selectedRequestDate,
    selectedServices,
    handleSelectRequestDate,
    handleToggleService,
    pendingExcuseData,
    handleRequestSubmitConfirmation,
    handleConfirmExcuseSubmit,
    handleCancelExcuseConfirmation,
    isSubmitting,
    submitErrorMessage,
    sundayForecast,
    isForecastLoading,
    isForecastError,
    isCommitmentsLoading,
    hasAnyCommitments,
    hasLoadedCommitments,
    isSundayDateDisabled,
    committedSlotsForSelectedDate,
    goHome,
    isSubmissionConfirmed,
    submissionResult,
    volunteerName,
    volunteerMemberId,
    handleResetForm,
  } = useExcuseRequestPageState();

  useWizardStepScroll(activeWizardStep, [stepOneRef, stepTwoRef, stepThreeRef]);

  if (isSubmissionConfirmed && submissionResult) {
    return (
      <ExcuseConfirmationStepCard
        submissionResult={submissionResult}
        volunteerName={volunteerName}
        volunteerMemberId={volunteerMemberId}
        onSubmitAnother={handleResetForm}
        onGoHome={goHome}
      />
    );
  }

  return (
    <section className="mx-auto max-w-5xl space-y-6">
      <ExcuseHeaderCard defaultExpanded={false} />

      <div className="space-y-6">
        <StepIndicator
          currentStep={activeWizardStep}
          totalSteps={3}
          labels={['Identify', 'Confirm', 'Excuse Details']}
          categoryLabel="Excuse request steps"
        />

        {/* Step 1: Scan / Member Lookup */}
        {activeWizardStep === 1 && (
          <div ref={stepOneRef} className="space-y-4 scroll-mt-24">
            <ExcuseLookupStepCard
              isVerifyingSignedInMember={isVerifyingSignedInMember}
              lookupForm={lookupForm}
              onLookupSubmit={handleLookupSubmit}
              isLookupPending={isLookupPending}
              lookupErrorMessage={lookupErrorMessage}
              onDismissLookupError={clearLookupError}
              isRegistrationBlocked={isRegistrationBlocked}
              memberIdHighlight={memberIdHighlight}
            />
          </div>
        )}

        {/* Step 2: Confirm Profile Details */}
        {activeWizardStep === 2 && (
          <div ref={stepTwoRef} className="space-y-4 scroll-mt-24">
            <ExcuseProfileConfirmStepCard
              matchedMember={matchedMember}
              isRegistrationBlocked={isRegistrationBlocked}
              isSignedIn={isSignedIn}
              onConfirm={handleConfirmProfile}
              onBackOrScanAnother={isSignedIn ? goHome : handleBackToStepOne}
            />
          </div>
        )}

        {/* Step 3: Excuse Details Form */}
        {activeWizardStep === 3 && (
          <div ref={stepThreeRef} className="space-y-4 scroll-mt-24">
            <ExcuseDetailsStepCard
              excuseForm={excuseForm}
              selectedRequestDate={selectedRequestDate}
              selectedServices={selectedServices}
              onSelectRequestDate={handleSelectRequestDate}
              onToggleService={handleToggleService}
              onSubmit={handleRequestSubmitConfirmation}
              onCancel={goHome}
              isSubmitting={isSubmitting}
              submitErrorMessage={submitErrorMessage}
              forecast={sundayForecast}
              isForecastLoading={isForecastLoading}
              isForecastError={isForecastError}
              isCommitmentsLoading={isCommitmentsLoading}
              hasAnyCommitments={hasAnyCommitments}
              hasLoadedCommitments={hasLoadedCommitments}
              isSundayDateDisabled={isSundayDateDisabled}
              committedSlotsForSelectedDate={committedSlotsForSelectedDate}
            />
          </div>
        )}
        <TurnstileWidget enabled={!shouldSkipCaptcha} />
      </div>

      <ExcuseSubmitConfirmDialog
        isOpen={Boolean(pendingExcuseData)}
        pendingData={pendingExcuseData}
        forecast={sundayForecast}
        isSubmitting={isSubmitting}
        onConfirm={handleConfirmExcuseSubmit}
        onCancel={handleCancelExcuseConfirmation}
      />
    </section>
  );
}
