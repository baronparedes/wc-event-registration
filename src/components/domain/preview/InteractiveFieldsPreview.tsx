import { useMemo, useRef, useState } from 'react';

import { CheckCircle2, PencilLine, RotateCcw } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';
import type { z } from 'zod';

import { DynamicFieldRenderer, FieldHelpText } from '@/components/fields';
import { AlertBanner, Badge, Button, FormErrorSummary, SectionCard } from '@/components/ui';
import { useFormErrorFocus } from '@/hooks/utils';
import {
  type DynamicFieldLike,
  type DynamicFieldResponseValues,
  buildDynamicFieldResponseSchema,
  createDynamicFieldDefaultValues,
} from '@/lib/domain/dynamic-fields';
import { filterVisibleFieldValues, isFieldVisible } from '@/lib/domain/field-visibility';

import { findCapacityValidationErrors, formatPreviewAnswerValue } from './previewUtils';

type ValidatedPreviewResult = {
  entries: Array<{
    fieldKey: string;
    label: string;
    formattedValue: string;
    isRequired: boolean;
  }>;
  hiddenFieldCount: number;
};

type InteractiveFieldsPreviewProps = {
  entityType: 'form' | 'event';
  fields: DynamicFieldLike[];
  memberRole?: string;
  remainingSlotsByFieldOption?: Record<string, Record<string, number>>;
  remainingSlotsByRoleByFieldOption?: Record<string, Record<string, Record<string, number>>>;
  emptyFieldsMessage?: string;
  submitButtonLabel?: string;
};

export function InteractiveFieldsPreview({
  entityType,
  fields,
  memberRole,
  remainingSlotsByFieldOption,
  remainingSlotsByRoleByFieldOption,
  emptyFieldsMessage,
  submitButtonLabel = 'Test Submit & Validate',
}: InteractiveFieldsPreviewProps) {
  const formRef = useRef<HTMLFormElement | null>(null);
  const { focusFirstError } = useFormErrorFocus();
  const [validatedResult, setValidatedResult] = useState<ValidatedPreviewResult | null>(null);

  const defaultValues = useMemo(() => createDynamicFieldDefaultValues(fields), [fields]);

  const dynamicForm = useForm<DynamicFieldResponseValues>({
    mode: 'onBlur',
    defaultValues,
  });

  const watchedValues = useWatch({ control: dynamicForm.control });
  const formValues = (watchedValues ?? defaultValues) as DynamicFieldResponseValues;
  const visibleFields = fields.filter((field) => isFieldVisible(field, fields, formValues));
  const hiddenFieldCount = fields.length - visibleFields.length;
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

  const handleTestSubmit = (values: DynamicFieldResponseValues) => {
    setValidatedResult(null);
    dynamicForm.clearErrors();

    const currentVisibleFields = fields.filter((field) => isFieldVisible(field, fields, values));
    const visibleSchema = buildDynamicFieldResponseSchema(currentVisibleFields);
    const parsed = visibleSchema.safeParse(values);

    const invalidKeys: string[] = [];

    if (!parsed.success) {
      parsed.error.issues.forEach((issue: z.ZodIssue) => {
        const key = issue.path[0];
        if (typeof key === 'string') {
          dynamicForm.setError(key, {
            message: issue.message,
            type: 'manual',
          });
          invalidKeys.push(key);
        }
      });
    }

    const capacityErrors = findCapacityValidationErrors(
      currentVisibleFields,
      values,
      memberRole,
      remainingSlotsByFieldOption,
      remainingSlotsByRoleByFieldOption,
    );

    capacityErrors.forEach((err) => {
      if (!invalidKeys.includes(err.fieldKey)) {
        dynamicForm.setError(err.fieldKey, {
          message: err.message,
          type: 'manual',
        });
        invalidKeys.push(err.fieldKey);
      }
    });

    if (invalidKeys.length > 0 || !parsed.success) {
      focusFirstError(invalidKeys, formRef.current);
      return;
    }

    const cleanedResponses = filterVisibleFieldValues(fields, parsed.data);
    const entries = currentVisibleFields.map((field) => ({
      fieldKey: field.field_key,
      label: field.label,
      formattedValue: formatPreviewAnswerValue(field, cleanedResponses[field.field_key]),
      isRequired: field.is_required,
    }));

    setValidatedResult({
      entries,
      hiddenFieldCount: fields.length - currentVisibleFields.length,
    });
  };

  const handleReset = () => {
    dynamicForm.reset(createDynamicFieldDefaultValues(fields));
    dynamicForm.clearErrors();
    setValidatedResult(null);
  };

  const handleJumpToFirstError = () => {
    focusFirstError(
      errorItems.map((item) => item.fieldKey),
      formRef.current,
    );
  };

  const sectionTitle =
    entityType === 'event' ? 'Registration Questions Preview' : 'Form Questions Preview';
  const defaultEmptyMessage =
    entityType === 'event'
      ? 'No active registration fields for this audience. Submitting will verify cleanly.'
      : 'No active questions for this audience. Submitting will verify cleanly.';

  return (
    <SectionCard
      title={sectionTitle}
      subtitle={
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Badge variant="outline">
            {visibleFields.length} visible {visibleFields.length === 1 ? 'field' : 'fields'}
          </Badge>
          {hiddenFieldCount > 0 && (
            <Badge variant="secondary">{hiddenFieldCount} conditionally hidden</Badge>
          )}
        </div>
      }
    >
      {validatedResult ? (
        <div className="space-y-5">
          <AlertBanner
            variant="success"
            icon={<CheckCircle2 className="h-5 w-5" />}
            title="Validation Passed (Preview Only — Not Saved)"
            description="All visible field validations succeeded. No registration or submission record was created."
          />

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-text">Validated Answers Summary</h3>
              {validatedResult.hiddenFieldCount > 0 && (
                <span className="text-xs text-muted">
                  {validatedResult.hiddenFieldCount} hidden conditional{' '}
                  {validatedResult.hiddenFieldCount === 1 ? 'field' : 'fields'} skipped
                </span>
              )}
            </div>

            {validatedResult.entries.length === 0 ? (
              <p className="rounded-lg border border-border bg-background p-4 text-sm text-muted">
                No dynamic fields were required for this submission.
              </p>
            ) : (
              <dl className="divide-y divide-border rounded-xl border border-border bg-background">
                {validatedResult.entries.map((entry) => (
                  <div
                    key={entry.fieldKey}
                    className="grid gap-1 px-4 py-3 sm:grid-cols-3 sm:gap-4"
                  >
                    <dt className="text-sm font-medium text-muted">
                      {entry.label}
                      {entry.isRequired && <span className="text-danger"> *</span>}
                    </dt>
                    <dd className="break-words text-sm text-text sm:col-span-2">
                      {entry.formattedValue}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </div>

          <div className="flex flex-col gap-3 pt-2 sm:flex-row">
            <Button
              type="button"
              variant="default"
              size="lg"
              className="w-full sm:w-auto"
              onClick={handleReset}
            >
              <RotateCcw className="mr-1.5 h-4 w-4" />
              Reset & Test Again
            </Button>
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="w-full sm:w-auto"
              onClick={() => setValidatedResult(null)}
            >
              <PencilLine className="mr-1.5 h-4 w-4" />
              Edit Answers
            </Button>
          </div>
        </div>
      ) : (
        <form
          ref={formRef}
          onSubmit={(event) => {
            void dynamicForm.handleSubmit(handleTestSubmit)(event);
          }}
          className="space-y-6"
          noValidate
        >
          {visibleFields.length === 0 ? (
            <p className="rounded-lg border border-border bg-background p-4 text-sm text-muted">
              {emptyFieldsMessage ?? defaultEmptyMessage}
            </p>
          ) : (
            <div className="space-y-5">
              {visibleFields.map((field) => {
                const errorMessage = errors[field.field_key]?.message;

                return (
                  <div
                    key={field.id ?? field.field_key}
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
                    <DynamicFieldRenderer
                      field={field}
                      dynamicForm={dynamicForm}
                      memberRole={memberRole || undefined}
                      remainingSlotsByOption={remainingSlotsByFieldOption?.[field.field_key]}
                      remainingSlotsByRoleByOption={
                        remainingSlotsByRoleByFieldOption?.[field.field_key]
                      }
                    />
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
              <ul className="mt-1 max-h-48 list-inside list-disc space-y-0.5 overflow-y-auto pr-1 text-xs text-text">
                {errorItems.map((item) => (
                  <li key={item.fieldKey}>
                    <span className="font-medium">{item.label}:</span> {item.message}
                  </li>
                ))}
              </ul>
            </FormErrorSummary>
          )}

          <div className="flex flex-col gap-3 pt-2 sm:flex-row">
            <Button className="w-full sm:flex-1" size="lg" type="submit" variant="default">
              {submitButtonLabel}
            </Button>
            <Button
              className="w-full sm:w-auto"
              size="lg"
              type="button"
              variant="outline"
              onClick={handleReset}
            >
              <RotateCcw className="mr-1.5 h-4 w-4" />
              Reset Form
            </Button>
          </div>
        </form>
      )}
    </SectionCard>
  );
}
