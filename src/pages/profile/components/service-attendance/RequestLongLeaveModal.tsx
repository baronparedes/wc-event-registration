import { useEffect, useMemo, useRef } from 'react';

import { zodResolver } from '@hookform/resolvers/zod';
import { CalendarRange, Send } from 'lucide-react';
import { Controller, type FieldErrors, useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';

import {
  Button,
  Dialog,
  FormErrorSummary,
  FormSelectField,
  SundayCalendarPicker,
} from '@/components/ui';
import { useSlodUsersQuery } from '@/hooks/domain/approvals';
import { useSubmitExcuseMutation } from '@/hooks/domain/services';
import { useFormErrorFocus } from '@/hooks/utils';
import { MATRIX_TIME_SLOTS } from '@/lib/domain/services';

function getErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

function isSundayDateString(val?: string): boolean {
  if (!val) return true;
  const [y, m, d] = val.split('-').map(Number);
  if (!y || !m || !d) return false;
  const date = new Date(y, m - 1, d);
  return date.getDay() === 0;
}

const longLeaveFormSchema = z
  .object({
    start_date: z
      .string()
      .trim()
      .min(1, 'Please select a start date')
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Please select a valid date in YYYY-MM-DD format')
      .refine(isSundayDateString, 'Start date must be a Sunday'),
    end_date: z
      .string()
      .trim()
      .min(1, 'Please select an end date')
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Please select a valid date in YYYY-MM-DD format')
      .refine(isSundayDateString, 'End date must be a Sunday'),
    reason: z
      .string()
      .trim()
      .min(1, 'Please provide a reason for the leave')
      .max(500, 'Reason must be 500 characters or less'),
    assigned_to_email: z
      .string()
      .trim()
      .email('Please enter a valid email address')
      .optional()
      .or(z.literal('')),
  })
  .refine(
    (data) => {
      if (!data.start_date || !data.end_date) return true;
      const [sy, sm, sd] = data.start_date.split('-').map(Number);
      const [ey, em, ed] = data.end_date.split('-').map(Number);
      if (!sy || !sm || !sd || !ey || !em || !ed) return true;
      const start = new Date(sy, sm - 1, sd);
      const end = new Date(ey, em - 1, ed);
      const diffDays = Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
      return diffDays >= 28;
    },
    {
      message: 'Long leave must span at least 4 weeks (28 days) from start date',
      path: ['end_date'],
    },
  );

type LongLeaveFormValues = z.infer<typeof longLeaveFormSchema>;

const MODAL_LONG_LEAVE_FIELD_META = [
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
    focusKey: 'leave-reason',
  },
  {
    name: 'assigned_to_email',
    label: 'Delegate Review to SLOD',
    focusKey: 'admin-slod-delegate',
  },
] as const;

function getModalLongLeaveErrorItems(errors: FieldErrors<LongLeaveFormValues>) {
  return MODAL_LONG_LEAVE_FIELD_META.flatMap((field) => {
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

function getNextSundayDate(): string {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  const day = d.getDay();
  const diff = (7 - day) % 7 || 7;
  d.setDate(d.getDate() + diff);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const date = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${date}`;
}

function getFourWeeksOut(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  const target = new Date(y, m - 1, d);
  target.setDate(target.getDate() + 28);
  const year = target.getFullYear();
  const month = String(target.getMonth() + 1).padStart(2, '0');
  const day = String(target.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export interface RequestLongLeaveModalProps {
  isOpen: boolean;
  onClose: () => void;
  userId: string;
  memberName?: string;
  isAdminView?: boolean;
}

export function RequestLongLeaveModal({
  isOpen,
  onClose,
  userId,
  memberName,
  isAdminView = false,
}: RequestLongLeaveModalProps) {
  const formRef = useRef<HTMLFormElement | null>(null);
  const { focusFirstError } = useFormErrorFocus();
  const submitMutation = useSubmitExcuseMutation();
  const { data: slodUsers = [], isLoading: isLoadingSlod } = useSlodUsersQuery({
    enabled: isAdminView && isOpen,
  });

  const initialStartDate = getNextSundayDate();
  const initialEndDate = getFourWeeksOut(initialStartDate);

  const {
    register,
    control,
    setValue,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, submitCount },
  } = useForm<LongLeaveFormValues>({
    resolver: zodResolver(longLeaveFormSchema),
    shouldFocusError: false,
    defaultValues: {
      start_date: initialStartDate,
      end_date: initialEndDate,
      reason: '',
      assigned_to_email: '',
    },
  });

  const startDateValue = useWatch({ control, name: 'start_date' });
  const endDateValue = useWatch({ control, name: 'end_date' });

  const minEndDate = useMemo(() => {
    if (!startDateValue) return undefined;
    const [y, m, d] = startDateValue.split('-').map(Number);
    if (!y || !m || !d) return undefined;
    const start = new Date(y, m - 1, d);
    start.setDate(start.getDate() + 28);
    return start;
  }, [startDateValue]);

  const prevOpenRef = useRef(isOpen);

  // Reset form only when modal transitions from closed to open
  useEffect(() => {
    if (isOpen && !prevOpenRef.current) {
      const start = getNextSundayDate();
      reset({
        start_date: start,
        end_date: getFourWeeksOut(start),
        reason: '',
        assigned_to_email: '',
      });
    }
    prevOpenRef.current = isOpen;
  }, [isOpen, reset]);

  const errorItems = getModalLongLeaveErrorItems(errors);
  const showErrorSummary = submitCount > 0 && errorItems.length > 0;

  const handleInvalidSubmit = (fieldErrors: FieldErrors<LongLeaveFormValues>) => {
    const invalidTargets = getModalLongLeaveErrorItems(fieldErrors).map((item) => item.focusKey);
    focusFirstError(invalidTargets, formRef.current);
  };

  const handleJumpToFirstError = () => {
    focusFirstError(
      errorItems.map((item) => item.focusKey),
      formRef.current,
    );
  };

  const onSubmit = async (values: LongLeaveFormValues) => {
    const assignedToEmail = isAdminView ? values.assigned_to_email?.trim() || null : null;
    const successMessage = isAdminView
      ? `Long leave request filed for ${memberName || 'member'}`
      : 'Long leave request submitted for approval';

    try {
      await submitMutation.mutateAsync({
        user_id: userId,
        start_date: values.start_date,
        end_date: values.end_date,
        is_long_leave: true,
        services: [...MATRIX_TIME_SLOTS],
        reason: values.reason.trim(),
        assigned_to_email: assignedToEmail,
      });

      toast.success(successMessage);
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to submit long leave request'));
    }
  };

  return (
    <Dialog isOpen={isOpen} onClose={onClose} size="lg">
      <Dialog.Header>
        <div className="flex items-center gap-2">
          <CalendarRange className="h-5 w-5 text-primary" aria-hidden="true" />
          <Dialog.Title>
            {isAdminView ? `File Long Leave for ${memberName || 'Member'}` : 'Request Long Leave'}
          </Dialog.Title>
        </div>
        <Dialog.Description>
          {isAdminView
            ? 'Submit a multi-week extended leave on behalf of this volunteer. This request will enter the approval workflow to excuse all Sunday commitments during this period.'
            : 'Submit a multi-week extended leave request. Once approved, all Sunday commitments during this period will be excused automatically.'}
        </Dialog.Description>
      </Dialog.Header>

      <form
        ref={formRef}
        onSubmit={(event) => {
          void handleSubmit(onSubmit, handleInvalidSubmit)(event);
        }}
      >
        <Dialog.Body className="space-y-4 py-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                className="flex items-center gap-1.5 text-sm font-semibold text-text"
                htmlFor="leave-start-date"
              >
                Start Sunday <span className="text-danger">*</span>
              </label>
              <Controller
                control={control}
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
                        newMin.setDate(newMin.getDate() + 28);
                        const [ey, em, ed] = (endDateValue || '').split('-').map(Number);
                        const currentEnd = ey && em && ed ? new Date(ey, em - 1, ed) : null;
                        if (!currentEnd || currentEnd < newMin) {
                          setValue('end_date', getFourWeeksOut(val), { shouldValidate: true });
                        }
                      }
                    }}
                    maxPastDays={0}
                    monthsInFuture={12}
                  />
                )}
              />
              <p className="text-xs text-muted">Must be a Sunday service date</p>
              {errors.start_date && (
                <p className="text-xs text-danger">{errors.start_date.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                className="flex items-center gap-1.5 text-sm font-semibold text-text"
                htmlFor="leave-end-date"
              >
                End Sunday <span className="text-danger">*</span>
              </label>
              <Controller
                control={control}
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
              <p className="text-xs text-muted">Must be at least 4 weeks from start Sunday</p>
              {errors.end_date && <p className="text-xs text-danger">{errors.end_date.message}</p>}
            </div>
          </div>

          <div>
            <label htmlFor="leave-reason" className="block text-sm font-medium text-text mb-1">
              Reason for Extended Leave <span className="text-danger">*</span>
            </label>
            <textarea
              id="leave-reason"
              rows={3}
              placeholder="e.g. Sabbatical, overseas work assignment, maternity/paternity, medical leave..."
              className="w-full resize-none rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text placeholder:text-muted focus:border-primary focus:outline-hidden focus:ring-1 focus:ring-primary"
              {...register('reason')}
            />
            {errors.reason && <p className="mt-1 text-xs text-danger">{errors.reason.message}</p>}
          </div>

          {isAdminView && (
            <div>
              <Controller
                control={control}
                name="assigned_to_email"
                render={({ field }) => (
                  <FormSelectField
                    id="admin-slod-delegate"
                    label="Delegate Review to SLOD (Optional)"
                    value={field.value || 'none'}
                    onChange={(val) => field.onChange(val === 'none' ? '' : val)}
                    disabled={isLoadingSlod}
                    options={[
                      { value: 'none', label: 'None (Open to all Admins)' },
                      ...slodUsers.map((u) => ({
                        value: u.email,
                        label: `${u.name} (${u.email})`,
                      })),
                    ]}
                    helperText="If selected, an approval review email will be sent directly to this SLOD reviewer."
                  />
                )}
              />
            </div>
          )}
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
        </Dialog.Body>

        <Dialog.Footer className="flex items-center justify-end gap-2 border-t border-border pt-3">
          <Button type="button" variant="primaryOutline" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" variant="default" disabled={isSubmitting} className="gap-1.5">
            <Send className="h-4 w-4" aria-hidden="true" />
            {getLeaveSubmitLabel(isSubmitting, Boolean(isAdminView))}
          </Button>
        </Dialog.Footer>
      </form>
    </Dialog>
  );
}

function getLeaveSubmitLabel(isSubmitting: boolean, isAdminView: boolean): string {
  if (isSubmitting) return 'Submitting...';
  return isAdminView ? 'File Leave Request' : 'Submit Leave Request';
}
