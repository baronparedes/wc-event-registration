import { useRef } from 'react';

import { Controller, type FieldErrors, type UseFormReturn, useWatch } from 'react-hook-form';

import {
  AlertBanner,
  Button,
  FormErrorSummary,
  SundayCalendarPicker,
  WizardStep,
} from '@/components/ui';
import { useFormErrorFocus } from '@/hooks/utils';

import { type LongLeaveFormValues } from '../hooks/useLongLeaveRequestPageState';

export type LongLeaveDetailsStepCardProps = {
  longLeaveForm: UseFormReturn<LongLeaveFormValues>;
  onSubmit: (data: LongLeaveFormValues) => Promise<void>;
  onCancel: () => void;
  isSubmitting: boolean;
  submitErrorMessage: string | null;
  minLeaveDays?: number;
  minLeaveWeeks?: number;
};

function addDaysToDateString(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  const target = new Date(y, m - 1, d);
  target.setDate(target.getDate() + days);
  const year = target.getFullYear();
  const month = String(target.getMonth() + 1).padStart(2, '0');
  const day = String(target.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

const LONG_LEAVE_FIELD_META = [
  {
    name: 'start_date',
    label: 'Start Sunday',
    focusKey: 'leave-start-date',
  },
  {
    name: 'end_date',
    label: 'End Sunday',
    focusKey: 'leave-end-date',
  },
  {
    name: 'reason',
    label: 'Reason for Extended Leave',
    focusKey: 'field-reason',
  },
] as const;

function getLongLeaveErrorItems(errors: FieldErrors<LongLeaveFormValues>) {
  return LONG_LEAVE_FIELD_META.flatMap((field) => {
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

export function LongLeaveDetailsStepCard({
  longLeaveForm,
  onSubmit,
  onCancel,
  isSubmitting,
  submitErrorMessage,
  minLeaveDays = 28,
  minLeaveWeeks = 4,
}: LongLeaveDetailsStepCardProps) {
  const formRef = useRef<HTMLFormElement | null>(null);
  const { focusFirstError } = useFormErrorFocus();
  const { errors, submitCount } = longLeaveForm.formState;

  const errorItems = getLongLeaveErrorItems(errors);
  const showErrorSummary = submitCount > 0 && errorItems.length > 0;

  const handleInvalidSubmit = (fieldErrors: FieldErrors<LongLeaveFormValues>) => {
    const invalidTargets = getLongLeaveErrorItems(fieldErrors).map((item) => item.focusKey);
    focusFirstError(invalidTargets, formRef.current);
  };

  const handleJumpToFirstError = () => {
    focusFirstError(
      errorItems.map((item) => item.focusKey),
      formRef.current,
    );
  };

  const startDateValue = useWatch({ control: longLeaveForm.control, name: 'start_date' });
  const endDateValue = useWatch({ control: longLeaveForm.control, name: 'end_date' });

  const minEndDate = startDateValue
    ? (() => {
        const [y, m, d] = startDateValue.split('-').map(Number);
        if (!y || !m || !d) return undefined;
        const start = new Date(y, m - 1, d);
        start.setDate(start.getDate() + minLeaveDays);
        return start;
      })()
    : undefined;

  return (
    <WizardStep
      title="Step 3: Long Leave Details"
      subtitle="Select the start and end Sunday date for your multi-week extended leave."
    >
      <form
        ref={formRef}
        onSubmit={(event) => {
          void longLeaveForm.handleSubmit(onSubmit, handleInvalidSubmit)(event);
        }}
        className="space-y-6"
      >
        {submitErrorMessage && <AlertBanner variant="error" description={submitErrorMessage} />}

        <div className="space-y-5">
          {/* Sunday Service Date */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                className="flex items-center gap-1.5 text-sm font-medium text-text"
                htmlFor="leave-start-date"
              >
                Start Sunday <span className="text-danger">*</span>
              </label>
              <Controller
                control={longLeaveForm.control}
                name="start_date"
                render={({ field }) => (
                  <SundayCalendarPicker
                    id="leave-start-date"
                    value={field.value}
                    onChange={(val) => {
                      field.onChange(val);
                      const [y, m, d] = val.split('-').map(Number);
                      if (y && m && d) {
                        const newMin = new Date(y, m - 1, d);
                        newMin.setDate(newMin.getDate() + minLeaveDays);
                        const [ey, em, ed] = (endDateValue || '').split('-').map(Number);
                        const currentEnd = ey && em && ed ? new Date(ey, em - 1, ed) : null;
                        if (!currentEnd || currentEnd < newMin) {
                          longLeaveForm.setValue(
                            'end_date',
                            addDaysToDateString(val, minLeaveDays),
                            {
                              shouldValidate: true,
                            },
                          );
                        }
                      }
                    }}
                    maxPastDays={0}
                    monthsInFuture={12}
                  />
                )}
              />
              <p className="text-xs text-muted">Must be a Sunday service date</p>
              {longLeaveForm.formState.errors.start_date && (
                <p className="text-xs text-danger">
                  {longLeaveForm.formState.errors.start_date.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                className="flex items-center gap-1.5 text-sm font-medium text-text"
                htmlFor="leave-end-date"
              >
                End Sunday <span className="text-danger">*</span>
              </label>
              <Controller
                control={longLeaveForm.control}
                name="end_date"
                render={({ field }) => (
                  <SundayCalendarPicker
                    id="leave-end-date"
                    value={field.value}
                    onChange={(val) => field.onChange(val)}
                    minDate={minEndDate}
                    monthsInFuture={18}
                  />
                )}
              />
              <p className="text-xs text-muted">
                Must be at least {minLeaveWeeks} weeks from start Sunday
              </p>
              {longLeaveForm.formState.errors.end_date && (
                <p className="text-xs text-danger">
                  {longLeaveForm.formState.errors.end_date.message}
                </p>
              )}
            </div>
          </div>

          {/* Reason / Notes */}
          <div className="space-y-1.5 pt-4">
            <label className="block text-sm font-medium text-text" htmlFor="field-reason">
              Reason for Extended Leave <span className="text-danger"> *</span>
            </label>
            <p className="text-xs text-muted">
              Please provide details for your coordinators and team leaders.
            </p>
            <textarea
              id="field-reason"
              rows={3}
              placeholder="e.g. Sabbatical, overseas work assignment, maternity/paternity, medical leave..."
              className="w-full rounded-md border border-border bg-background px-3 py-2 text-text outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
              {...longLeaveForm.register('reason')}
            />
            {longLeaveForm.formState.errors.reason && (
              <p className="text-sm text-danger">{longLeaveForm.formState.errors.reason.message}</p>
            )}
          </div>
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

        <div className="flex flex-col gap-3 pt-3 sm:flex-row">
          <Button
            className="w-full"
            disabled={isSubmitting}
            size="lg"
            type="submit"
            variant="default"
          >
            {isSubmitting ? 'Submitting...' : 'Submit Long Leave Request'}
          </Button>

          <Button
            className="w-full sm:w-auto"
            disabled={isSubmitting}
            onClick={onCancel}
            size="lg"
            type="button"
            variant="outline"
          >
            Cancel
          </Button>
        </div>
      </form>
    </WizardStep>
  );
}
