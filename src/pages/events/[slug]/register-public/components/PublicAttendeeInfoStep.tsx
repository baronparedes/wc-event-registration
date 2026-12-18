import { useRef } from 'react';

import { zodResolver } from '@hookform/resolvers/zod';
import { type FieldErrors, useForm } from 'react-hook-form';

import { FormErrorSummary } from '@/components/ui';
import { Button } from '@/components/ui/Button';
import { FormInputField } from '@/components/ui/FormInputField';
import { WizardStep } from '@/components/ui/WizardStep';
import { useFormErrorFocus } from '@/hooks/utils';
import { publicAttendeeInfoSchema } from '@/lib/domain/public-registrations';
import type { PublicAttendeeInfoInput } from '@/lib/domain/public-registrations';

const PUBLIC_ATTENDEE_FIELD_META = [
  { name: 'first_name', label: 'First Name', focusKey: 'first-name' },
  { name: 'last_name', label: 'Last Name', focusKey: 'last-name' },
  { name: 'nickname', label: 'Nickname', focusKey: 'nickname' },
  { name: 'email', label: 'Email', focusKey: 'email' },
  { name: 'phone', label: 'Phone', focusKey: 'phone' },
] as const;

function getPublicAttendeeErrorItems(
  errors: FieldErrors<PublicAttendeeInfoInput>,
  emailErrorMessage?: string,
) {
  return PUBLIC_ATTENDEE_FIELD_META.flatMap((field) => {
    const fieldError = errors[field.name]?.message;
    const message = field.name === 'email' ? fieldError || emailErrorMessage : fieldError;
    if (!message) return [];
    return [
      {
        name: field.name,
        label: field.label,
        focusKey: field.focusKey,
        message: String(message),
      },
    ];
  });
}

type PublicAttendeeInfoStepProps = {
  onSubmit: (data: PublicAttendeeInfoInput) => void;
  isSubmitting?: boolean;
  emailErrorMessage?: string;
  defaultValues?: PublicAttendeeInfoInput;
  inactivityTimeoutMs?: number;
  onInactivityTimeout?: () => void;
};

export function PublicAttendeeInfoStep({
  onSubmit,
  isSubmitting = false,
  emailErrorMessage,
  defaultValues,
  inactivityTimeoutMs,
  onInactivityTimeout,
}: PublicAttendeeInfoStepProps) {
  const formRef = useRef<HTMLFormElement | null>(null);
  const { focusFirstError } = useFormErrorFocus();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting: isFormSubmitting, submitCount },
  } = useForm<PublicAttendeeInfoInput>({
    resolver: zodResolver(publicAttendeeInfoSchema),
    mode: 'onBlur',
    shouldFocusError: false,
    defaultValues,
  });

  const errorItems = getPublicAttendeeErrorItems(errors, emailErrorMessage);
  const showErrorSummary = (submitCount > 0 || Boolean(emailErrorMessage)) && errorItems.length > 0;

  const handleInvalidSubmit = (fieldErrors: FieldErrors<PublicAttendeeInfoInput>) => {
    const invalidTargets = getPublicAttendeeErrorItems(fieldErrors, emailErrorMessage).map(
      (item) => item.focusKey,
    );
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
      title="Step 1: Your Information"
      inactivityTimeoutMs={inactivityTimeoutMs}
      onInactivityTimeout={onInactivityTimeout}
      inactivityTimerMessage={(s) =>
        `Returning to member registration in ${s}s if no one continues.`
      }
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

        <FormInputField
          id="nickname"
          label="Nickname (Optional)"
          placeholder="Johnny"
          registration={register('nickname')}
          error={errors.nickname?.message}
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormInputField
            id="email"
            label="Email"
            type="email"
            placeholder="john@example.com"
            registration={register('email')}
            error={errors.email?.message || emailErrorMessage}
            required
          />

          <FormInputField
            id="phone"
            label="Phone (Optional)"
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

        <div className="flex gap-2">
          <Button className="w-full" type="submit" disabled={isSubmitting || isFormSubmitting}>
            {isSubmitting || isFormSubmitting ? 'Continue...' : 'Continue'}
          </Button>
        </div>
      </form>
    </WizardStep>
  );
}
