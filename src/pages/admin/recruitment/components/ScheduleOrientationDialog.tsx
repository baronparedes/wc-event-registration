import { useMemo, useState } from 'react';

import { ArrowLeft, Calendar, Check, CheckSquare, Square, User, Users } from 'lucide-react';
import { toast } from 'sonner';

import {
  Avatar,
  Badge,
  Button,
  ButtonGroup,
  Dialog,
  EmptyState,
  SearchInputField,
  Spinner,
  SundayDateTimePicker,
} from '@/components/ui';
import { formatDisplayDateTime, parseDateTimeParts } from '@/components/ui/sundayDateTimeUtils';
import {
  useBatchScheduleOrientationMutation,
  useEligibleOrientationApplicantsQuery,
} from '@/hooks/domain/recruitment';
import type { EligibleOrientationApplicant, ReviewerUserItem } from '@/lib/domain/recruitment';
import { localDateTimeToUTC8ISO, toDatetimeLocal } from '@/lib/infrastructure';

import { ReviewerUserPicker } from './dialog/ReviewerUserPicker';

type EligibilityFilter = 'all' | 'unscheduled' | 'scheduled';
type DialogStep = 'select' | 'confirm';

const ELIGIBILITY_FILTER_OPTIONS: Array<{ value: EligibilityFilter; label: string }> = [
  { value: 'all', label: 'All Eligible' },
  { value: 'unscheduled', label: 'Unscheduled' },
  { value: 'scheduled', label: 'Already Scheduled' },
];

export interface ScheduleOrientationDialogProps {
  isOpen: boolean;
  onClose: () => void;
}

function formatScheduledIso(isoString: string): string {
  const localStr = toDatetimeLocal(isoString);
  const { datePart, timePart } = parseDateTimeParts(localStr);
  return datePart ? formatDisplayDateTime(datePart, timePart) : isoString;
}

export function ScheduleOrientationDialog({ isOpen, onClose }: ScheduleOrientationDialogProps) {
  const [step, setStep] = useState<DialogStep>('select');
  const [scheduledAtLocal, setScheduledAtLocal] = useState<string>('');
  const [reviewerId, setReviewerId] = useState<string>('');
  const [reviewerName, setReviewerName] = useState<string>('');
  const [selectedReviewerUser, setSelectedReviewerUser] = useState<ReviewerUserItem | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [eligibilityFilter, setEligibilityFilter] = useState<EligibilityFilter>('all');

  const {
    data: eligibleApplicants,
    isLoading,
    isError,
    error,
    refetch,
  } = useEligibleOrientationApplicantsQuery(isOpen);

  const batchScheduleMutation = useBatchScheduleOrientationMutation();
  const isPending = batchScheduleMutation.isPending;

  const resetForm = () => {
    setStep('select');
    setScheduledAtLocal('');
    setReviewerId('');
    setReviewerName('');
    setSelectedReviewerUser(null);
    setSelectedIds(new Set());
    setSearchTerm('');
    setEligibilityFilter('all');
  };

  const handleClose = () => {
    if (isPending) return;
    resetForm();
    onClose();
  };

  const filteredApplicants = useMemo(() => {
    const list = eligibleApplicants ?? [];
    const normalizedQuery = searchTerm.trim().toLowerCase();

    return list.filter((applicant) => {
      if (eligibilityFilter === 'unscheduled' && applicant.existingOrientationSchedule) {
        return false;
      }
      if (eligibilityFilter === 'scheduled' && !applicant.existingOrientationSchedule) {
        return false;
      }
      if (!normalizedQuery) return true;

      const role = applicant.confirmed_role ?? applicant.desired_role;
      return (
        applicant.full_name.toLowerCase().includes(normalizedQuery) ||
        applicant.nickname.toLowerCase().includes(normalizedQuery) ||
        applicant.email.toLowerCase().includes(normalizedQuery) ||
        role.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [eligibleApplicants, eligibilityFilter, searchTerm]);

  const selectedApplicants = useMemo(() => {
    const list = eligibleApplicants ?? [];
    return list.filter((applicant) => selectedIds.has(applicant.id));
  }, [eligibleApplicants, selectedIds]);

  const allFilteredSelected =
    filteredApplicants.length > 0 &&
    filteredApplicants.every((applicant) => selectedIds.has(applicant.id));

  const toggleApplicant = (applicationId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(applicationId)) {
        next.delete(applicationId);
      } else {
        next.add(applicationId);
      }
      return next;
    });
  };

  const handleToggleSelectAllFiltered = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) {
        for (const applicant of filteredApplicants) {
          next.delete(applicant.id);
        }
      } else {
        for (const applicant of filteredApplicants) {
          next.add(applicant.id);
        }
      }
      return next;
    });
  };

  const { datePart, timePart } = parseDateTimeParts(scheduledAtLocal);
  const formattedSelectedDateTime = datePart ? formatDisplayDateTime(datePart, timePart) : '';
  const canProceedToConfirm = Boolean(datePart && selectedApplicants.length > 0);

  const newlyScheduledCount = selectedApplicants.filter(
    (applicant) => !applicant.existingOrientationSchedule,
  ).length;
  const rescheduledCount = selectedApplicants.length - newlyScheduledCount;

  const handleConfirmSchedule = async () => {
    const trimmedDateTime = scheduledAtLocal.trim();
    const normalizedLocalDateTime = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(trimmedDateTime)
      ? `${trimmedDateTime}:00`
      : trimmedDateTime;
    const isoScheduledAt = localDateTimeToUTC8ISO(normalizedLocalDateTime);
    if (!isoScheduledAt || selectedApplicants.length === 0) return;

    try {
      const result = await batchScheduleMutation.mutateAsync({
        application_ids: selectedApplicants.map((applicant) => applicant.id),
        scheduled_at: isoScheduledAt,
        assigned_reviewer_id: reviewerId || null,
        assigned_reviewer_name: reviewerName.trim() || null,
      });

      const totalSuccess = result.scheduled_count + result.rescheduled_count;
      const parts: string[] = [];
      if (result.scheduled_count > 0) {
        parts.push(
          `${result.scheduled_count} ${result.scheduled_count === 1 ? 'applicant' : 'applicants'} scheduled`,
        );
      }
      if (result.rescheduled_count > 0) {
        parts.push(`${result.rescheduled_count} rescheduled`);
      }

      toast.success(
        parts.length > 0
          ? `Orientation saved: ${parts.join(', ')}.`
          : `Scheduled orientation for ${totalSuccess} applicants.`,
      );

      if (result.failed.length > 0) {
        toast.warning(
          `${result.failed.length} ${result.failed.length === 1 ? 'applicant' : 'applicants'} could not be scheduled.`,
        );
      }

      resetForm();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to schedule orientation');
    }
  };

  return (
    <Dialog
      isOpen={isOpen}
      onClose={handleClose}
      size="3xl"
      role="dialog"
      closeOnEscape={!isPending}
      closeOnBackdropClick={!isPending}
    >
      <Dialog.Header showCloseButton onClose={handleClose}>
        <Dialog.Title>
          {step === 'select' ? 'Schedule Orientation' : 'Confirm Batch Orientation Schedule'}
        </Dialog.Title>
        <Dialog.Description className="mt-1 text-xs text-muted">
          {step === 'select'
            ? 'Select a Sunday orientation date, optional reviewer, and eligible applicants to schedule in batch.'
            : 'Review the orientation details and selected applicants before saving.'}
        </Dialog.Description>
      </Dialog.Header>

      <Dialog.Body className="space-y-4">
        {step === 'select' ? (
          <>
            {/* Schedule Date & Assigned Reviewer */}
            <div className="grid gap-4 sm:grid-cols-2">
              <SundayDateTimePicker
                id="batchOrientationDateTime"
                label="Orientation Date & Time"
                required
                value={scheduledAtLocal}
                onChange={setScheduledAtLocal}
                maxPastDays={0}
                placeholder="Select Sunday date & time..."
              />

              <ReviewerUserPicker
                id="batchOrientationReviewer"
                label="Assigned To"
                required={false}
                value={reviewerId}
                reviewerName={reviewerName}
                onChange={(id, user) => {
                  setReviewerId(id);
                  setReviewerName(user?.name || user?.full_name || '');
                  setSelectedReviewerUser(user ?? null);
                }}
              />
            </div>

            {/* Eligible Applicants Selection */}
            <div className="space-y-3 border-t border-border/80 pt-4">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2">
                  <h4 className="text-sm font-semibold text-text">Eligible Applicants</h4>
                  <Badge variant="outline" className="font-mono text-[11px]">
                    {selectedApplicants.length} selected
                  </Badge>
                </div>

                <ButtonGroup
                  size="xs"
                  ariaLabel="Filter eligible applicants"
                  value={eligibilityFilter}
                  onChange={setEligibilityFilter}
                  options={ELIGIBILITY_FILTER_OPTIONS}
                />
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="flex-1">
                  <SearchInputField
                    value={searchTerm}
                    onChange={(event) => setSearchTerm(event.target.value)}
                    onClear={() => setSearchTerm('')}
                    placeholder="Search eligible applicants by name, email, or role..."
                  />
                </div>
                {filteredApplicants.length > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleToggleSelectAllFiltered}
                    className="shrink-0"
                  >
                    {allFilteredSelected ? (
                      <>
                        <CheckSquare className="mr-1.5 h-4 w-4 text-primary" aria-hidden="true" />
                        Deselect All ({filteredApplicants.length})
                      </>
                    ) : (
                      <>
                        <Square className="mr-1.5 h-4 w-4 text-muted" aria-hidden="true" />
                        Select All ({filteredApplicants.length})
                      </>
                    )}
                  </Button>
                )}
              </div>

              {/* Scrollable inner list container */}
              {(() => {
                if (isLoading) {
                  return (
                    <div className="flex min-h-[200px] items-center justify-center rounded-xl border border-border bg-background">
                      <Spinner size="md" />
                    </div>
                  );
                }

                if (isError) {
                  return (
                    <div className="rounded-xl border border-danger/20 bg-danger/5 p-5 text-center space-y-2">
                      <p className="text-xs text-danger">
                        {error instanceof Error
                          ? error.message
                          : 'Failed to load eligible applicants.'}
                      </p>
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        onClick={() => void refetch()}
                      >
                        Retry
                      </Button>
                    </div>
                  );
                }

                if (filteredApplicants.length === 0) {
                  return (
                    <div className="rounded-xl border border-border bg-background px-4 py-8">
                      <EmptyState
                        icon={<Users className="h-7 w-7 text-muted" />}
                        title="No eligible applicants"
                        description={
                          searchTerm || eligibilityFilter !== 'all'
                            ? 'No eligible applicants match your current search or filter.'
                            : 'Active applicants on Step 2 (Interview) or Step 3 (Orientation) who have not completed Orientation will appear here.'
                        }
                      />
                    </div>
                  );
                }

                return (
                  <div
                    role="list"
                    aria-label="Eligible orientation applicants"
                    className="max-h-[320px] overflow-y-auto pr-1 space-y-2"
                  >
                    {filteredApplicants.map((applicant) => (
                      <EligibleApplicantRow
                        key={applicant.id}
                        applicant={applicant}
                        isSelected={selectedIds.has(applicant.id)}
                        onToggle={() => toggleApplicant(applicant.id)}
                      />
                    ))}
                  </div>
                );
              })()}
            </div>
          </>
        ) : (
          <>
            {/* Confirmation Summary Card */}
            <div className="rounded-xl border border-border bg-background p-3.5 space-y-2.5">
              <div className="flex items-center justify-between text-xs border-b border-border/60 pb-2">
                <div className="flex items-center gap-1.5 text-muted font-medium">
                  <Calendar className="h-3.5 w-3.5 text-primary shrink-0" aria-hidden="true" />
                  <span>Orientation Date & Time</span>
                </div>
                <span className="font-bold text-text text-xs sm:text-sm">
                  {formattedSelectedDateTime}
                </span>
              </div>

              <div className="flex items-center justify-between text-xs border-b border-border/60 pb-2">
                <div className="flex items-center gap-1.5 text-muted font-medium">
                  <User className="h-3.5 w-3.5 text-primary shrink-0" aria-hidden="true" />
                  <span>Assigned To</span>
                </div>
                <div className="flex items-center gap-2">
                  {reviewerName ? (
                    <>
                      <Avatar
                        avatarObjectKey={selectedReviewerUser?.avatar_object_key}
                        name={reviewerName}
                        size="sm"
                        className="shrink-0 border border-border/80 shadow-2xs"
                      />
                      <span className="font-semibold text-text">{reviewerName}</span>
                    </>
                  ) : (
                    <Badge
                      variant="outline"
                      className="text-[10px] text-amber-700 dark:text-amber-300 border-amber-500/40 bg-amber-500/10"
                    >
                      Unassigned (Assign on service day)
                    </Badge>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-1.5 text-muted font-medium">
                  <Users className="h-3.5 w-3.5 text-primary shrink-0" aria-hidden="true" />
                  <span>Batch Summary</span>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-1.5">
                  {newlyScheduledCount > 0 && (
                    <Badge variant="default" className="text-[10px]">
                      {newlyScheduledCount} new
                    </Badge>
                  )}
                  {rescheduledCount > 0 && (
                    <Badge
                      variant="outline"
                      className="text-[10px] text-amber-700 dark:text-amber-300 border-amber-500/40 bg-amber-500/10"
                    >
                      {rescheduledCount} reschedule
                    </Badge>
                  )}
                </div>
              </div>
            </div>

            {/* Selected Applicants Review List */}
            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-muted uppercase tracking-wider">
                Selected Applicants ({selectedApplicants.length})
              </h4>
              <div className="max-h-[260px] overflow-y-auto pr-1 space-y-2">
                {selectedApplicants.map((applicant) => (
                  <div
                    key={applicant.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface p-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar
                        avatarObjectKey={applicant.avatar_object_key}
                        name={applicant.full_name}
                        size="sm"
                        className="shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-text break-words">
                          {applicant.full_name}
                        </p>
                        <p className="text-xs text-muted truncate">{applicant.email}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Badge variant="secondary" className="text-[10px]">
                        Step {applicant.current_step}
                      </Badge>
                      {applicant.existingOrientationSchedule ? (
                        <Badge
                          variant="outline"
                          className="text-[10px] text-amber-700 dark:text-amber-300 border-amber-500/40 bg-amber-500/10"
                        >
                          Reschedule
                        </Badge>
                      ) : (
                        <Badge variant="accent" className="text-[10px]">
                          New
                        </Badge>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </Dialog.Body>

      <Dialog.Footer bordered className="mt-2">
        {step === 'select' ? (
          <>
            <Button type="button" variant="primaryOutline" size="md" onClick={handleClose}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="default"
              size="md"
              disabled={!canProceedToConfirm}
              onClick={() => setStep('confirm')}
            >
              Review & Schedule ({selectedApplicants.length})
            </Button>
          </>
        ) : (
          <>
            <Button
              type="button"
              variant="primaryOutline"
              size="md"
              disabled={isPending}
              onClick={() => setStep('select')}
            >
              <ArrowLeft className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Back
            </Button>
            <Button
              type="button"
              variant="default"
              size="md"
              disabled={isPending}
              onClick={() => void handleConfirmSchedule()}
            >
              {isPending ? (
                <>
                  <Spinner size="sm" className="mr-2" aria-hidden="true" />
                  Scheduling...
                </>
              ) : (
                `Confirm & Schedule (${selectedApplicants.length})`
              )}
            </Button>
          </>
        )}
      </Dialog.Footer>
    </Dialog>
  );
}

interface EligibleApplicantRowProps {
  applicant: EligibleOrientationApplicant;
  isSelected: boolean;
  onToggle: () => void;
}

function EligibleApplicantRow({ applicant, isSelected, onToggle }: EligibleApplicantRowProps) {
  const role = applicant.confirmed_role ?? applicant.desired_role;
  const existingSchedule = applicant.existingOrientationSchedule;

  return (
    <button
      type="button"
      role="listitem"
      aria-pressed={isSelected}
      onClick={onToggle}
      className={`w-full text-left flex items-start sm:items-center gap-3 rounded-xl border p-3 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 ${
        isSelected
          ? 'border-primary bg-primary/[0.06]'
          : 'border-border bg-surface hover:bg-surface-hover/60'
      }`}
    >
      <span
        className={`mt-0.5 sm:mt-0 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
          isSelected
            ? 'border-primary bg-primary text-white'
            : 'border-border bg-background text-transparent'
        }`}
        aria-hidden="true"
      >
        <Check className="h-3.5 w-3.5" />
      </span>

      <Avatar
        avatarObjectKey={applicant.avatar_object_key}
        name={applicant.full_name}
        size="sm"
        className="shrink-0"
      />

      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-sm font-semibold text-text break-words">{applicant.full_name}</span>
          <Badge variant="secondary" className="text-[10px]">
            Step {applicant.current_step}:{' '}
            {applicant.current_step === 2 ? 'Interview' : 'Orientation'}
          </Badge>
          <Badge variant="default" className="text-[10px]">
            {role}
          </Badge>
          {existingSchedule && (
            <Badge
              variant="outline"
              className="text-[10px] text-amber-700 dark:text-amber-300 border-amber-500/40 bg-amber-500/10"
            >
              Already scheduled
            </Badge>
          )}
        </div>

        <p className="text-xs text-muted truncate">
          {applicant.email}
          {applicant.phone ? ` · ${applicant.phone}` : ''}
        </p>

        {existingSchedule && (
          <p className="text-[11px] text-amber-700 dark:text-amber-300 flex items-center gap-1">
            <Calendar className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>
              Current: {formatScheduledIso(existingSchedule.scheduledAt)}
              {existingSchedule.assignedReviewerName
                ? ` · ${existingSchedule.assignedReviewerName}`
                : ''}
            </span>
          </p>
        )}
      </div>
    </button>
  );
}
