import { type RefObject, useState } from 'react';

import { type SubmitHandler, type UseFormReturn } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';

import { Button } from '@/components/ui/Button';
import { WizardStep } from '@/components/ui/WizardStep';

import { MemberLookupErrorAlert } from './MemberLookupErrorAlert';
import { MemberLookupMethodSelector } from './MemberLookupMethodSelector';
import { NameLookupModal } from './NameLookupModal';

const baseInputClassName =
  'w-full rounded-md border border-border bg-background px-3 py-2 text-text outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20';

type MemberLookupStepCardProps = {
  slug?: string;
  lookupForm: UseFormReturn<{ memberId?: string; name?: string }>;
  onLookupSubmit: SubmitHandler<{ memberId?: string; name?: string }>;
  isLookupPending: boolean;
  lookupErrorMessage: string | null;
  suppressLookupWarning?: boolean;
  memberIdInputRef: RefObject<HTMLInputElement | null>;
  shouldHighlightInput?: boolean;
  onDismissLookupError?: () => void;
  allowIdLookup?: boolean;
  allowNameLookup: boolean;
  allowMemberRegistration?: boolean;
  allowPublicRegistration?: boolean;
  onGuestClick?: () => void;
  guestButtonLabel?: string;
};

export function MemberLookupStepCard(props: MemberLookupStepCardProps) {
  const navigate = useNavigate();
  const {
    slug,
    lookupForm,
    onLookupSubmit,
    isLookupPending,
    lookupErrorMessage,
    suppressLookupWarning = false,
    memberIdInputRef,
    shouldHighlightInput = false,
    onDismissLookupError,
    allowIdLookup = true,
    allowNameLookup,
    allowMemberRegistration = true,
    allowPublicRegistration = false,
    onGuestClick,
    guestButtonLabel,
  } = props;

  const { ref: memberIdRef, ...memberIdRest } = lookupForm.register('memberId');
  const [selectedLookupMethod, setSelectedLookupMethod] = useState<'id' | 'name' | null>(null);
  const hasMultipleMethods = allowIdLookup && allowNameLookup;
  let lookupMethod: 'id' | 'name' | null = selectedLookupMethod;
  if (allowIdLookup && !allowNameLookup) {
    lookupMethod = 'id';
  } else if (!allowIdLookup && allowNameLookup) {
    lookupMethod = 'name';
  }

  let stepSubtitle = 'Scan your RFID or enter your Member ID.';
  if (hasMultipleMethods) {
    stepSubtitle = 'How do you want to search your profile?';
  } else if (lookupMethod === 'name') {
    stepSubtitle = 'Search for your profile by your registered name.';
  }

  const handleNameLookupSubmit = async (name: string) => {
    await onLookupSubmit({ memberId: undefined, name });
  };

  const handleDismissLookupError = () => {
    onDismissLookupError?.();
    requestAnimationFrame(() => {
      memberIdInputRef.current?.focus();
      memberIdInputRef.current?.select();
    });
  };

  return (
    <>
      <WizardStep title="Step 1: Find Your Profile" subtitle={stepSubtitle}>
        {/* Step 1: Choose lookup method */}
        {lookupMethod === null && (
          <MemberLookupMethodSelector
            allowNameLookup={allowNameLookup}
            isLookupPending={isLookupPending}
            onSelectMethod={setSelectedLookupMethod}
            allowPublicRegistration={allowPublicRegistration}
            slug={slug}
            onGuestClick={onGuestClick}
            guestButtonLabel={guestButtonLabel}
          />
        )}

        {/* Step 2a: ID lookup */}
        {lookupMethod === 'id' && allowMemberRegistration && (
          <form className="space-y-3" onSubmit={lookupForm.handleSubmit(onLookupSubmit)} noValidate>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label
                  className="registration-field-label text-sm font-medium text-text"
                  htmlFor="member-id-input"
                >
                  Scan RFID or Member ID
                </label>
                {hasMultipleMethods && (
                  <button
                    type="button"
                    onClick={() => setSelectedLookupMethod(null)}
                    className="text-md text-muted underline transition hover:text-text"
                  >
                    Try a different way
                  </button>
                )}
              </div>

              <input
                id="member-id-input"
                type="text"
                autoComplete="off"
                placeholder="Scan or enter your Member ID"
                className={`${baseInputClassName} registration-field-input ${
                  shouldHighlightInput
                    ? 'ring-2 ring-secondary/70 border-secondary focus:border-secondary'
                    : ''
                }`}
                disabled={isLookupPending}
                ref={(el) => {
                  memberIdRef(el);
                  memberIdInputRef.current = el;
                }}
                {...memberIdRest}
                autoFocus
              />
              {lookupForm.formState.errors.memberId && (
                <p className="registration-field-error text-sm text-danger">
                  {lookupForm.formState.errors.memberId.message}
                </p>
              )}
            </div>

            <div className="pt-2">
              <Button
                className="w-full"
                disabled={isLookupPending}
                size="lg"
                type="submit"
                variant="default"
              >
                {isLookupPending ? 'Checking...' : 'Continue'}
              </Button>
            </div>
          </form>
        )}

        {lookupMethod === 'id' && !allowMemberRegistration && (
          <div className="space-y-3 rounded-md border border-border bg-background p-4">
            <p className="text-sm text-muted">
              This event is currently set to public-only registration.
            </p>
            {(slug || onGuestClick) && allowPublicRegistration && (
              <Button
                type="button"
                variant="default"
                className="w-full"
                onClick={
                  onGuestClick ? onGuestClick : () => navigate(`/events/${slug}/register-public`)
                }
              >
                {guestButtonLabel ?? 'Continue as Guest'}
              </Button>
            )}
          </div>
        )}

        {/* Step 2b: Name lookup */}
        {lookupMethod === 'name' && allowMemberRegistration && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium text-text">Search by Name</h3>
              {hasMultipleMethods && (
                <button
                  type="button"
                  onClick={() => setSelectedLookupMethod(null)}
                  className="text-md text-muted underline transition hover:text-text"
                >
                  Try a different way
                </button>
              )}
            </div>

            <NameLookupModal
              onSubmit={handleNameLookupSubmit}
              isLookupPending={isLookupPending}
              variant="card"
              autoOpen={true}
            />
          </div>
        )}

        {!hasMultipleMethods &&
          allowMemberRegistration &&
          allowPublicRegistration &&
          (slug || onGuestClick) && (
            <div className="pt-3">
              <Button
                type="button"
                variant="primaryOutline"
                size="lg"
                className="w-full"
                onClick={
                  onGuestClick ? onGuestClick : () => navigate(`/events/${slug}/register-public`)
                }
              >
                {guestButtonLabel ?? 'Continue as Guest'}
              </Button>
            </div>
          )}

        <MemberLookupErrorAlert
          message={lookupErrorMessage}
          suppress={suppressLookupWarning}
          onDismiss={handleDismissLookupError}
        />

        {/* Guest/non-member registration option */}
      </WizardStep>
    </>
  );
}
