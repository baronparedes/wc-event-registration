import { useRef } from 'react';

import { CheckCircle2 } from 'lucide-react';
import { Controller, type FieldErrors, type UseFormReturn } from 'react-hook-form';

import {
  AlertBanner,
  Button,
  FormErrorSummary,
  SundayCalendarPicker,
  WizardStep,
} from '@/components/ui';
import { useFormErrorFocus } from '@/hooks/utils';
import type { ExcuseForecastTimeSlot, ExcuseSundayForecastResponse } from '@/lib/domain/services';

import { type ExcuseFormValues } from '../hooks/useExcuseRequestPageState';
import { EXCUSE_SERVICE_SLOTS } from '../utils';
import { SundayExcuseForecastPanel } from './SundayExcuseForecastPanel';

export type ExcuseDetailsStepCardProps = {
  excuseForm: UseFormReturn<ExcuseFormValues>;
  selectedRequestDate?: string;
  selectedServices: string[];
  onSelectRequestDate?: (dateStr: string) => void;
  onToggleService: (serviceValue: string) => void;
  onSubmit: (data: ExcuseFormValues) => void | Promise<void>;
  onCancel: () => void;
  isSubmitting: boolean;
  submitErrorMessage: string | null;
  forecast?: ExcuseSundayForecastResponse;
  isForecastLoading?: boolean;
  isForecastError?: boolean;
  isCommitmentsLoading?: boolean;
  hasAnyCommitments?: boolean;
  hasLoadedCommitments?: boolean;
  isSundayDateDisabled?: (date: Date) => boolean;
  committedSlotsForSelectedDate?: ExcuseForecastTimeSlot[];
};

const EXCUSE_FIELD_META = [
  {
    name: 'request_date',
    label: 'Sunday Service Date',
    focusKey: 'field-request-date',
  },
  {
    name: 'services',
    label: 'Service Slots',
    focusKey: 'field-services',
  },
  {
    name: 'reason',
    label: 'Reason for Absence',
    focusKey: 'field-reason',
  },
] as const;

function getExcuseErrorItems(errors: FieldErrors<ExcuseFormValues>) {
  return EXCUSE_FIELD_META.flatMap((field) => {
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

export function ExcuseDetailsStepCard({
  excuseForm,
  selectedRequestDate,
  selectedServices,
  onSelectRequestDate,
  onToggleService,
  onSubmit,
  onCancel,
  isSubmitting,
  submitErrorMessage,
  forecast,
  isForecastLoading = false,
  isForecastError = false,
  isCommitmentsLoading = false,
  hasAnyCommitments,
  hasLoadedCommitments = false,
  isSundayDateDisabled,
  committedSlotsForSelectedDate,
}: ExcuseDetailsStepCardProps) {
  const formRef = useRef<HTMLFormElement | null>(null);
  const { focusFirstError } = useFormErrorFocus();
  const { errors, submitCount } = excuseForm.formState;

  const errorItems = getExcuseErrorItems(errors);
  const showErrorSummary = submitCount > 0 && errorItems.length > 0;

  const handleInvalidSubmit = (fieldErrors: FieldErrors<ExcuseFormValues>) => {
    const invalidTargets = getExcuseErrorItems(fieldErrors).map((item) => item.focusKey);
    focusFirstError(invalidTargets, formRef.current);
  };

  const handleJumpToFirstError = () => {
    focusFirstError(
      errorItems.map((item) => item.focusKey),
      formRef.current,
    );
  };

  const noCommitmentsOnFile = !isCommitmentsLoading && hasAnyCommitments === false;
  const isWaitingForForecast = Boolean(selectedRequestDate) && isForecastLoading;
  const isSubmitDisabled = isSubmitting || isWaitingForForecast;

  let submitButtonLabel = 'Submit Excuse Request';
  if (isSubmitting) {
    submitButtonLabel = 'Submitting...';
  } else if (isWaitingForForecast) {
    submitButtonLabel = 'Loading staffing forecast...';
  }

  const availableSlots =
    hasLoadedCommitments && selectedRequestDate && committedSlotsForSelectedDate
      ? EXCUSE_SERVICE_SLOTS.filter((slot) => committedSlotsForSelectedDate.includes(slot.value))
      : EXCUSE_SERVICE_SLOTS;

  const renderFormContent = () => {
    if (isCommitmentsLoading) {
      return (
        <div
          role="status"
          aria-busy="true"
          aria-label="Loading your Sunday schedule"
          className="space-y-5"
        >
          {/* Sunday Service Date skeleton */}
          <div className="space-y-2">
            <div className="h-4 w-36 animate-pulse rounded bg-border/60" />
            <div className="h-3 w-64 animate-pulse rounded bg-border/50" />
            <div className="h-11 w-full animate-pulse rounded-md border border-border bg-surface-subtle" />
          </div>

          {/* Service Slots skeleton */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="h-4 w-28 animate-pulse rounded bg-border/60" />
              <div className="h-3 w-24 animate-pulse rounded bg-border/50" />
            </div>
            <div className="h-3 w-72 animate-pulse rounded bg-border/50" />
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 pt-1">
              {[0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  className="h-12 animate-pulse rounded-xl border border-border bg-surface-subtle"
                />
              ))}
            </div>
          </div>

          {/* Reason skeleton */}
          <div className="space-y-2">
            <div className="h-4 w-36 animate-pulse rounded bg-border/60" />
            <div className="h-20 w-full animate-pulse rounded-md border border-border bg-surface-subtle" />
          </div>

          <p className="text-xs text-muted">Loading your Sunday schedule...</p>
        </div>
      );
    }

    if (noCommitmentsOnFile) {
      return (
        <div className="space-y-4">
          <AlertBanner
            variant="info"
            title="No regular Sunday commitments on file"
            description="You currently do not have any scheduled Sunday service commitments in your volunteer profile, so there are no shifts to file an excuse for. Please reach out to your ministry coordinator if your schedule needs to be updated."
          />
          <div className="flex justify-end pt-2">
            <Button onClick={onCancel} size="lg" type="button" variant="outline">
              Return Home
            </Button>
          </div>
        </div>
      );
    }

    return (
      <>
        <div className="space-y-5">
          {/* Sunday Service Date */}
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-text" htmlFor="field-request-date">
              Sunday Service Date <span className="text-danger"> *</span>
            </label>
            <p className="text-xs text-muted">
              {hasLoadedCommitments
                ? 'Select an upcoming Sunday from your regular service schedule.'
                : 'Select the upcoming Sunday you will be absent.'}
            </p>
            <Controller
              control={excuseForm.control}
              name="request_date"
              render={({ field }) => (
                <SundayCalendarPicker
                  id="field-request-date"
                  value={field.value}
                  onChange={(val) => {
                    if (onSelectRequestDate) {
                      onSelectRequestDate(val);
                    } else {
                      field.onChange(val);
                    }
                  }}
                  maxPastDays={3}
                  monthsInFuture={6}
                  allowedWeekdays={[0]}
                  isDateDisabled={isSundayDateDisabled}
                  footerHint={
                    hasLoadedCommitments
                      ? 'Only Sundays on your regular schedule can be selected'
                      : undefined
                  }
                />
              )}
            />
            {excuseForm.formState.errors.request_date && (
              <p className="text-sm text-danger">
                {excuseForm.formState.errors.request_date.message}
              </p>
            )}
          </div>

          {/* Service Slots Multi-Select Checkboxes */}
          <div id="field-services" data-field-key="services" className="space-y-1.5 rounded-xl">
            <div className="flex items-center justify-between">
              <label className="block text-sm font-medium text-text">
                Service Slots <span className="text-danger"> *</span>
              </label>
              <span className="text-xs text-muted">Select all that apply</span>
            </div>
            <p className="text-xs text-muted">
              {hasLoadedCommitments && selectedRequestDate
                ? 'Showing only the service slot(s) you are committed to on this Sunday.'
                : 'Select all service times you are excusing yourself from.'}
            </p>

            {hasLoadedCommitments && !selectedRequestDate ? (
              <div className="rounded-xl border border-dashed border-border bg-surface-subtle px-4 py-3 text-xs text-muted">
                Select a Sunday date above to view your committed service slot(s).
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 pt-1">
                {availableSlots.map((slot) => {
                  const isChecked = selectedServices.includes(slot.value);
                  return (
                    <button
                      key={slot.value}
                      type="button"
                      role="checkbox"
                      aria-checked={isChecked}
                      onClick={() => onToggleService(slot.value)}
                      className={`flex items-center justify-between rounded-xl border p-3.5 text-left transition ${
                        isChecked
                          ? 'border-primary bg-primary/10 text-primary font-semibold ring-1 ring-primary'
                          : 'border-border bg-background text-text hover:border-muted'
                      }`}
                    >
                      <span className="text-sm">{slot.label}</span>
                      <div
                        className={`h-5 w-5 rounded-md border flex items-center justify-center transition ${
                          isChecked
                            ? 'border-primary bg-primary text-white'
                            : 'border-border bg-surface'
                        }`}
                      >
                        {isChecked && <CheckCircle2 className="h-3.5 w-3.5" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {excuseForm.formState.errors.services && (
              <p className="text-sm text-danger">{excuseForm.formState.errors.services.message}</p>
            )}
          </div>

          {/* Sunday Staffing Forecast Transparency Panel */}
          <SundayExcuseForecastPanel
            requestDate={selectedRequestDate}
            selectedServices={selectedServices}
            forecast={forecast}
            isLoading={isForecastLoading}
            isError={isForecastError}
          />

          {/* Reason / Notes */}
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-text" htmlFor="field-reason">
              Reason for Absence <span className="text-danger"> *</span>
            </label>
            <p className="text-xs text-muted">
              Please provide details for your coordinators and team leaders.
            </p>
            <textarea
              id="field-reason"
              rows={3}
              placeholder="e.g., Out of town, family event, medical reason..."
              className="w-full rounded-md border border-border bg-background px-3 py-2 text-text outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
              {...excuseForm.register('reason')}
            />
            {excuseForm.formState.errors.reason && (
              <p className="text-sm text-danger">{excuseForm.formState.errors.reason.message}</p>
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
            disabled={isSubmitDisabled}
            size="lg"
            type="submit"
            variant="default"
          >
            {submitButtonLabel}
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
      </>
    );
  };

  return (
    <WizardStep
      title="Step 3: Excuse Details"
      subtitle="Select the Sunday date and specific service slot(s) you need to be excused from."
    >
      <form
        ref={formRef}
        onSubmit={(event) => {
          void excuseForm.handleSubmit(onSubmit, handleInvalidSubmit)(event);
        }}
        className="space-y-6"
      >
        {submitErrorMessage && <AlertBanner variant="error" description={submitErrorMessage} />}
        {renderFormContent()}
      </form>
    </WizardStep>
  );
}
