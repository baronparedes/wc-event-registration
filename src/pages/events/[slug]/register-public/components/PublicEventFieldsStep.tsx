import { useMemo, useRef } from 'react';

import { Info } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';

import { DynamicFieldRenderer } from '@/components/fields';
import { Button, FormErrorSummary, Spinner, WizardStep } from '@/components/ui';
import { useFormErrorFocus } from '@/hooks/utils';
import {
  type DynamicFieldResponseValues,
  type PublicEventField,
  buildDynamicFieldResponseSchema,
} from '@/lib/domain/event-fields';
import { filterVisibleFieldValues, isFieldVisible } from '@/lib/domain/field-visibility';

function normalizeHydratedValueForField(
  value: unknown,
  fieldType: PublicEventField['field_type'],
): unknown {
  if (value === undefined) {
    return undefined;
  }

  if (fieldType === 'text' || fieldType === 'textarea' || fieldType === 'email') {
    return value === null ? '' : String(value);
  }

  if (fieldType === 'phone' || fieldType === 'date' || fieldType === 'datetime') {
    return value === null ? '' : String(value);
  }

  if (fieldType === 'select' || fieldType === 'radio') {
    return value === null ? '' : String(value);
  }

  if (fieldType === 'number' || fieldType === 'rating') {
    if (value === null || value === '') {
      return undefined;
    }

    if (typeof value === 'number' || typeof value === 'string') {
      return value;
    }

    return String(value);
  }

  if (fieldType === 'checkbox' || fieldType === 'boolean') {
    if (typeof value === 'boolean') {
      return value;
    }

    if (typeof value === 'string') {
      const lowered = value.trim().toLowerCase();
      if (lowered === 'true' || lowered === '1' || lowered === 'yes') {
        return true;
      }

      if (lowered === 'false' || lowered === '0' || lowered === 'no') {
        return false;
      }
    }

    if (typeof value === 'number') {
      return value === 1;
    }

    return Boolean(value);
  }

  if (fieldType === 'multi_select') {
    if (Array.isArray(value)) {
      return value.map((item) => String(item));
    }

    if (value === null || value === '') {
      return [];
    }

    return [String(value)];
  }

  if (fieldType === 'multi_select_toggle') {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return {};
    }

    return Object.fromEntries(
      Object.entries(value).map(([key, entryValue]) => [
        key,
        entryValue === null ? null : Boolean(entryValue),
      ]),
    );
  }

  return value;
}

function buildNormalizedDefaultValues(
  fields: PublicEventField[],
  defaultValues?: DynamicFieldResponseValues,
): DynamicFieldResponseValues {
  const normalized: DynamicFieldResponseValues = {};

  if (!defaultValues) {
    return normalized;
  }

  for (const field of fields) {
    if (!(field.field_key in defaultValues)) {
      continue;
    }

    normalized[field.field_key] = normalizeHydratedValueForField(
      defaultValues[field.field_key],
      field.field_type,
    );
  }

  return normalized;
}

type PublicEventFieldsStepProps = {
  fields: PublicEventField[];
  onSubmit: (data: DynamicFieldResponseValues) => void;
  onBack: () => void;
  isSubmitting?: boolean;
  errorMessage?: string;
  defaultValues?: DynamicFieldResponseValues;
  inactivityTimeoutMs?: number;
  onInactivityTimeout?: () => void;
};

export function PublicEventFieldsStep({
  fields,
  onSubmit,
  onBack,
  isSubmitting = false,
  errorMessage,
  defaultValues,
  inactivityTimeoutMs,
  onInactivityTimeout,
}: PublicEventFieldsStepProps) {
  const normalizedDefaultValues = useMemo(
    () => buildNormalizedDefaultValues(fields, defaultValues),
    [fields, defaultValues],
  );

  const formRef = useRef<HTMLFormElement | null>(null);
  const { focusFirstError } = useFormErrorFocus();

  const dynamicForm = useForm<DynamicFieldResponseValues>({
    mode: 'onBlur',
    defaultValues: normalizedDefaultValues,
    values: normalizedDefaultValues,
  });

  const formValues = useWatch({ control: dynamicForm.control });
  const visibleFields = fields.filter((f) => isFieldVisible(f, fields, formValues));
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

  function handleFormSubmit(data: DynamicFieldResponseValues) {
    dynamicForm.clearErrors();
    const visibleFieldsAtSubmit = fields.filter((f) => isFieldVisible(f, fields, data));
    const visibleSchema = buildDynamicFieldResponseSchema(visibleFieldsAtSubmit);

    const parsed = visibleSchema.safeParse(data);
    if (!parsed.success) {
      const invalidKeySet = new Set<string>();
      parsed.error.issues.forEach((issue: z.ZodIssue) => {
        const key = issue.path[0];
        if (typeof key === 'string') {
          invalidKeySet.add(key);
          dynamicForm.setError(key, {
            message: issue.message,
            type: 'manual',
          });
        }
      });
      const orderedInvalidKeys = visibleFieldsAtSubmit
        .filter((field) => invalidKeySet.has(field.field_key))
        .map((field) => field.field_key);
      if (orderedInvalidKeys.length > 0) {
        focusFirstError(orderedInvalidKeys, formRef.current);
      }
      return;
    }

    const cleaned = filterVisibleFieldValues(fields, parsed.data);
    onSubmit(cleaned);
  }

  const handleJumpToFirstError = () => {
    focusFirstError(
      errorItems.map((item) => item.fieldKey),
      formRef.current,
    );
  };

  return (
    <WizardStep
      title="Step 2: Event Details"
      inactivityTimeoutMs={inactivityTimeoutMs}
      onInactivityTimeout={onInactivityTimeout}
      inactivityTimerMessage={(s) =>
        `Returning to member registration in ${s}s if no one continues.`
      }
    >
      <form
        ref={formRef}
        onSubmit={(event) => {
          void dynamicForm.handleSubmit(handleFormSubmit)(event);
        }}
        className="space-y-4"
        noValidate
      >
        {errorMessage && (
          <div className="rounded-lg border border-danger bg-danger/10 p-4 text-sm text-danger">
            {errorMessage}
          </div>
        )}

        {visibleFields.length === 0 && (
          <div
            aria-live="polite"
            className="registration-status-panel flex items-start gap-3 rounded-lg border-2 border-blue-600 bg-blue-100 px-4 py-3 text-sm text-blue-950 shadow-md dark:border-blue-500/60 dark:bg-blue-950/50 dark:text-blue-100"
          >
            <span
              aria-hidden="true"
              className="mt-0.5 inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-primary text-white ring-1 ring-primary/30"
            >
              <Info className="h-3.5 w-3.5" />
            </span>
            <div className="space-y-1">
              <p className="registration-status-title text-base font-semibold leading-6">
                Tap "Submit Registration" to confirm your attendance for this event.
              </p>
            </div>
          </div>
        )}

        <div className="space-y-6">
          {visibleFields.map((field) => (
            <div key={field.id} data-field-key={field.field_key} className="rounded-lg">
              <label
                htmlFor={`field-${field.field_key}`}
                className="mb-2 block text-sm font-medium text-text"
              >
                {field.label}
                {field.is_required && <span className="text-danger">*</span>}
              </label>
              {field.help_text && <p className="mb-2 text-xs text-muted">{field.help_text}</p>}
              <DynamicFieldRenderer field={field} dynamicForm={dynamicForm} />
              {dynamicForm.formState.errors[field.field_key] && (
                <p className="mt-1 text-xs text-danger">
                  {dynamicForm.formState.errors[field.field_key]?.message as string}
                </p>
              )}
            </div>
          ))}
        </div>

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

        <div className="flex w-full flex-col gap-2">
          <Button className="w-full" type="submit" disabled={isSubmitting} size="lg">
            {isSubmitting && <Spinner size="sm" className="mr-2" aria-hidden="true" />}
            {isSubmitting ? 'Submitting...' : 'Submit Registration'}
          </Button>
          <Button
            className="w-full"
            variant="primaryOutline"
            onClick={onBack}
            disabled={isSubmitting}
            size="lg"
          >
            Back
          </Button>
        </div>
      </form>
    </WizardStep>
  );
}
