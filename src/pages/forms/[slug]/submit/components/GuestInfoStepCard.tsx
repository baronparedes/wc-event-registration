import { useRef } from 'react';

import { zodResolver } from '@hookform/resolvers/zod';
import { type FieldErrors, useForm } from 'react-hook-form';

import { FormErrorSummary } from '@/components/ui';
import { Button } from '@/components/ui/Button';
import { FormInputField } from '@/components/ui/FormInputField';
import { WizardStep } from '@/components/ui/WizardStep';
import { useFormErrorFocus } from '@/hooks/utils';

import { type GuestInfoValues, guestInfoSchema } from './guest-info-schema';

const GUEST_INFO_FIELD_META = [
  { name: 'first_name', label: 'First Name', focusKey: 'first-name' },
  { name: 'last_name', label: 'Last Name', focusKey: 'last-name' },
  { name: 'email', label: 'Email Address', focusKey: 'email' },
  { name: 'phone', label: 'Phone Number', focusKey: 'phone' },
] as const;

function getGuestInfoErrorItems(errors: FieldErrors<GuestInfoValues>) {
  return GUEST_INFO_FIELD_META.flatMap((field) => {
    const fieldError = errors[field.name];
    if (!fieldError?.message) return [];
    return [
      {
        name: field.name,
        label: field.label,
        focusKey: field.focusKey,
        message: String(fieldError.message),
      },
    ];
  });
}

type GuestInfoStepCardProps = {
  onSubmit: (data: GuestInfoValues) => void;
  isSubmitting?: boolean;
  defaultValues?: Partial<GuestInfoValues>;
  allowSwitchToMember?: boolean;
  onSwitchToMember?: () => void;
  inactivityTimeoutMs?: number;
  onInactivityTimeout?: () => void;
};

export function GuestInfoStepCard({
  onSubmit,
  isSubmitting = false,
  defaultValues,
  allowSwitchToMember = false,
  onSwitchToMember,
  inactivityTimeoutMs,
  onInactivityTimeout,
}: GuestInfoStepCardProps) {
  const formRef = useRef<HTMLFormElement | null>(null);
  const { focusFirstError } = useFormErrorFocus();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting: isFormSubmitting, submitCount },
  } = useForm<GuestInfoValues>({
    resolver: zodResolver(guestInfoSchema),
    mode: 'onBlur',
    shouldFocusError: false,
    defaultValues: {
      first_name: defaultValues?.first_name ?? '',
      last_name: defaultValues?.last_name ?? '',
      email: defaultValues?.email ?? '',
      phone: defaultValues?.phone ?? '',
    },
  });

  const errorItems = getGuestInfoErrorItems(errors);
  const showErrorSummary = submitCount > 0 && errorItems.length > 0;

  const handleInvalidSubmit = (fieldErrors: FieldErrors<GuestInfoValues>) => {
    const invalidTargets = getGuestInfoErrorItems(fieldErrors).map((item) => item.focusKey);
    focusFirstError(invalidTargets, formRef.current);
  };

  const handleJumpToFirstError = () => {
    focusFirstError(
      errorItems.map((item) => item.focusKey),
      formRef.current,
    );
  };

  return (
    <WizardStep
      title="Step 1: Respondent Information"
      inactivityTimeoutMs={inactivityTimeoutMs}
      onInactivityTimeout={onInactivityTimeout}
      inactivityTimerMessage={(s) => `Resetting in ${s}s if inactive.`}
    >
      <form
        ref={formRef}
        onSubmit={(event) => {
          void handleSubmit(onSubmit, handleInvalidSubmit)(event);
        }}
        className="space-y-4"
        noValidate
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormInputField
            id="first-name"
            label="First Name"
            placeholder="John"
            registration={register('first_name')}
            error={errors.first_name?.message}
            required
          />

          <FormInputField
            id="last-name"
            label="Last Name"
            placeholder="Doe"
            registration={register('last_name')}
            error={errors.last_name?.message}
            required
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormInputField
            id="email"
            label="Email Address"
            type="email"
            placeholder="john@example.com"
            registration={register('email')}
            error={errors.email?.message}
            required
          />

          <FormInputField
            id="phone"
            label="Phone Number (Optional)"
            placeholder="09XX XXX XXXX"
            registration={register('phone')}
            error={errors.phone?.message}
          />
        </div>

        {showErrorSummary && (
          <FormErrorSummary
            errorCount={errorItems.length}
            onJumpToFirstError={handleJumpToFirstError}
          >
            <ul className="mt-1 list-disc list-inside space-y-0.5 text-xs text-text">
              {errorItems.map((item) => (
                <li key={item.name}>
                  <span className="font-medium">{item.label}:</span> {item.message}
                </li>
              ))}
            </ul>
          </FormErrorSummary>
        )}

        <div className="flex flex-col gap-3 pt-2 sm:flex-row">
          <Button className="w-full" type="submit" disabled={isSubmitting || isFormSubmitting}>
            {isSubmitting || isFormSubmitting ? 'Continuing...' : 'Continue to Questions'}
          </Button>

          {allowSwitchToMember && onSwitchToMember && (
            <Button
              type="button"
              variant="primaryOutline"
              className="w-full"
              onClick={onSwitchToMember}
            >
              I am a Member
            </Button>
          )}
        </div>
      </form>
    </WizardStep>
  );
}
