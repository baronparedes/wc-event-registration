import { useRef } from 'react';

import { type UseFormReturn, useWatch } from 'react-hook-form';

import { DynamicFieldRenderer, FieldHelpText } from '@/components/fields';
import { AlertBanner, Button, FormErrorSummary } from '@/components/ui';
import { WizardStep } from '@/components/ui/WizardStep';
import { useFormErrorFocus } from '@/hooks/utils';
import type { DynamicFieldResponseValues } from '@/lib/domain/dynamic-fields';
import { isFieldVisible } from '@/lib/domain/field-visibility';
import type { FormField } from '@/lib/domain/forms';

type FormFieldsStepCardProps = {
  fields: FormField[];
  dynamicForm: UseFormReturn<DynamicFieldResponseValues>;
  onSubmit: (values: DynamicFieldResponseValues) => void | Promise<void>;
  isSubmitting?: boolean;
  submitErrorMessage?: string | null;
  submitButtonLabel?: string;
  onBack?: () => void;
  inactivityTimeoutMs?: number;
  onInactivityTimeout?: () => void;
};

export function FormFieldsStepCard({
  fields,
  dynamicForm,
  onSubmit,
  isSubmitting = false,
  submitErrorMessage,
  submitButtonLabel = 'Submit Form',
  onBack,
  inactivityTimeoutMs,
  onInactivityTimeout,
}: FormFieldsStepCardProps) {
  const formRef = useRef<HTMLFormElement | null>(null);
  const { focusFirstError } = useFormErrorFocus();
  const watchedValues = useWatch({ control: dynamicForm.control });
  const formValues = (watchedValues ?? {}) as DynamicFieldResponseValues;
  const visibleFields = fields.filter((field) => isFieldVisible(field, fields, formValues));
  const { errors, submitCount } = dynamicForm.formState;

  const errorItems = visibleFields.flatMap((field) => {
    const message = errors[field.field_key]?.message;
    if (!message) return [];
    return [
      {
        fieldKey: field.field_key,
        label: field.label,
        message: String(message),
      },
    ];
  });
  const showErrorSummary = submitCount > 0 && errorItems.length > 0;

  const handleValidSubmit = async (values: DynamicFieldResponseValues) => {
    await onSubmit(values);
    const invalidFieldKeys = visibleFields
      .filter((field) => Boolean(dynamicForm.getFieldState(field.field_key).error))
      .map((field) => field.field_key);
    if (invalidFieldKeys.length > 0) {
      focusFirstError(invalidFieldKeys, formRef.current);
    }
  };

  const handleJumpToFirstError = () => {
    focusFirstError(
      errorItems.map((item) => item.fieldKey),
      formRef.current,
    );
  };

  return (
    <WizardStep
      title="Step 2: Questions"
      inactivityTimeoutMs={inactivityTimeoutMs}
      onInactivityTimeout={onInactivityTimeout}
      inactivityTimerMessage={(s) => `Resetting form in ${s}s if inactive.`}
    >
      <form
        ref={formRef}
        onSubmit={(event) => {
          void dynamicForm.handleSubmit(handleValidSubmit)(event);
        }}
        className="space-y-6"
        noValidate
      >
        {submitErrorMessage && <AlertBanner variant="error" description={submitErrorMessage} />}

        {visibleFields.length === 0 ? (
          <p className="text-sm text-muted">No questions required for this form.</p>
        ) : (
          <div className="space-y-5">
            {visibleFields.map((field) => {
              const errorMessage = dynamicForm.formState.errors[field.field_key]?.message;

              return (
                <div
                  key={field.id}
                  data-field-key={field.field_key}
                  className="space-y-1.5 rounded-lg"
                >
                  <label
                    className="block text-sm font-medium text-text"
                    htmlFor={`field-${field.field_key}`}
                  >
                    {field.label}
                    {field.is_required && <span className="text-danger"> *</span>}
                  </label>
                  <FieldHelpText content={field.help_text} />
                  <DynamicFieldRenderer field={field} dynamicForm={dynamicForm} />
                  {errorMessage && <p className="text-sm text-danger">{String(errorMessage)}</p>}
                </div>
              );
            })}
          </div>
        )}

        {showErrorSummary && (
          <FormErrorSummary
            errorCount={errorItems.length}
            onJumpToFirstError={handleJumpToFirstError}
          >
            <ul className="mt-1 max-h-48 overflow-y-auto pr-1 list-disc list-inside space-y-0.5 text-xs text-text">
              {errorItems.map((item) => (
                <li key={item.fieldKey}>
                  <span className="font-medium">{item.label}:</span> {item.message}
                </li>
              ))}
            </ul>
          </FormErrorSummary>
        )}

        <div className="flex flex-col gap-3 pt-3 sm:flex-row">
          <Button
            className="w-full"
            disabled={isSubmitting}
            size="lg"
            type="submit"
            variant="default"
          >
            {isSubmitting ? 'Submitting...' : submitButtonLabel}
          </Button>

          {onBack && (
            <Button
              className="w-full sm:w-auto"
              disabled={isSubmitting}
              onClick={onBack}
              size="lg"
              type="button"
              variant="primaryOutline"
            >
              Back
            </Button>
          )}
        </div>
      </form>
    </WizardStep>
  );
}
