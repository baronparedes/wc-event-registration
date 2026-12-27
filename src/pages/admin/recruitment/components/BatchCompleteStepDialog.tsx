import { useMemo, useState } from 'react';

import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Check,
  CheckSquare,
  Square,
  UserCheck,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';

import {
  AlertBanner,
  Avatar,
  Badge,
  Button,
  Dialog,
  EmptyState,
  FormSelectField,
  FormTextareaField,
  SearchInputField,
  Spinner,
} from '@/components/ui';
import { formatDisplayDateTime, parseDateTimeParts } from '@/components/ui/sundayDateTimeUtils';
import { useAdminAuthQuery } from '@/hooks/domain/auth';
import {
  useBatchCompletableApplicantsQuery,
  useBatchCompleteRecruitmentStepMutation,
} from '@/hooks/domain/recruitment';
import {
  type BatchCompletableApplicant,
  type BatchCompletableStepNumber,
  type BatchCompleteReviewerAssignment,
  RECRUITMENT_STEPS,
} from '@/lib/domain/recruitment';
import { toDatetimeLocal } from '@/lib/infrastructure';

import { ReviewerUserPicker } from './dialog/ReviewerUserPicker';

type DialogStage = 'select' | 'confirm';

const BATCH_COMPLETABLE_STEPS: BatchCompletableStepNumber[] = [2, 3, 4, 5, 6];

const STEP_SELECT_OPTIONS = RECRUITMENT_STEPS.filter((step) =>
  BATCH_COMPLETABLE_STEPS.includes(step.stepNumber as BatchCompletableStepNumber),
).map((step) => ({
  value: String(step.stepNumber),
  label: `Step ${step.stepNumber}: ${step.title}`,
}));

export interface BatchCompleteStepDialogProps {
  isOpen: boolean;
  onClose: () => void;
}

function formatScheduledIso(isoString: string | null): string {
  if (!isoString) return 'Scheduled (no date)';
  const localStr = toDatetimeLocal(isoString);
  const { datePart, timePart } = parseDateTimeParts(localStr);
  return datePart ? formatDisplayDateTime(datePart, timePart) : isoString;
}

function isEndorsementBlocked(
  applicant: BatchCompletableApplicant,
  stepNumber: BatchCompletableStepNumber,
  overrideGate: boolean,
): boolean {
  if (stepNumber !== 4 || overrideGate) return false;
  if (applicant.application_type === 'reactivation_orientation') return false;
  return applicant.dgroup_approval_status !== 'approved';
}

function hasAssignedSessionReviewer(applicant: BatchCompletableApplicant): boolean {
  return Boolean(
    applicant.scheduledSession.assignedReviewerId ||
    applicant.scheduledSession.assignedReviewerName?.trim(),
  );
}

export function BatchCompleteStepDialog({ isOpen, onClose }: BatchCompleteStepDialogProps) {
  const { can } = useAdminAuthQuery();
  const canOverrideEndorsementGate = can('canManageRecruitment');

  const [stage, setStage] = useState<DialogStage>('select');
  const [stepNumber, setStepNumber] = useState<BatchCompletableStepNumber>(3);
  const [reviewerAssignments, setReviewerAssignments] = useState<
    Record<string, BatchCompleteReviewerAssignment>
  >({});
  const [notes, setNotes] = useState<string>('');
  const [overrideEndorsementGate, setOverrideEndorsementGate] = useState<boolean>(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [searchTerm, setSearchTerm] = useState<string>('');

  const {
    data: completableApplicants,
    isLoading,
    isError,
    error,
    refetch,
  } = useBatchCompletableApplicantsQuery(stepNumber, isOpen);

  const batchCompleteMutation = useBatchCompleteRecruitmentStepMutation();
  const isPending = batchCompleteMutation.isPending;

  const stepMeta = RECRUITMENT_STEPS.find((s) => s.stepNumber === stepNumber);
  const requiresReviewer = stepNumber >= 2 && stepNumber <= 5;

  const resetForm = () => {
    setStage('select');
    setStepNumber(3);
    setReviewerAssignments({});
    setNotes('');
    setOverrideEndorsementGate(false);
    setSelectedIds(new Set());
    setSearchTerm('');
  };

  const handleClose = () => {
    if (isPending) return;
    resetForm();
    onClose();
  };

  const handleStepChange = (value: string) => {
    const nextStep = Number(value) as BatchCompletableStepNumber;
    if (!BATCH_COMPLETABLE_STEPS.includes(nextStep)) return;
    setStepNumber(nextStep);
    setSelectedIds(new Set());
    setReviewerAssignments({});
    setOverrideEndorsementGate(false);
    setSearchTerm('');
  };

  const handleOverrideToggle = (checked: boolean) => {
    setOverrideEndorsementGate(checked);
    if (!checked && completableApplicants) {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        for (const applicant of completableApplicants) {
          if (isEndorsementBlocked(applicant, stepNumber, false)) {
            next.delete(applicant.id);
          }
        }
        return next;
      });
    }
  };

  const filteredApplicants = useMemo(() => {
    const list = completableApplicants ?? [];
    const query = searchTerm.trim().toLowerCase();
    if (!query) return list;

    return list.filter((applicant) => {
      const role = applicant.confirmed_role ?? applicant.desired_role;
      return (
        applicant.full_name.toLowerCase().includes(query) ||
        applicant.nickname.toLowerCase().includes(query) ||
        applicant.email.toLowerCase().includes(query) ||
        role.toLowerCase().includes(query) ||
        (applicant.scheduledSession.assignedReviewerName ?? '').toLowerCase().includes(query)
      );
    });
  }, [completableApplicants, searchTerm]);

  const selectableFilteredApplicants = useMemo(() => {
    return filteredApplicants.filter(
      (applicant) => !isEndorsementBlocked(applicant, stepNumber, overrideEndorsementGate),
    );
  }, [filteredApplicants, stepNumber, overrideEndorsementGate]);

  const selectedApplicants = useMemo(() => {
    const list = completableApplicants ?? [];
    return list.filter((applicant) => selectedIds.has(applicant.id));
  }, [completableApplicants, selectedIds]);

  const hasUnendorsedInStep4 = useMemo(() => {
    if (stepNumber !== 4) return false;
    return (completableApplicants ?? []).some((applicant) =>
      isEndorsementBlocked(applicant, 4, false),
    );
  }, [completableApplicants, stepNumber]);

  const remainingUnassignedCount = requiresReviewer
    ? selectedApplicants.filter((applicant) => {
        if (hasAssignedSessionReviewer(applicant)) return false;
        const assignment = reviewerAssignments[applicant.id];
        return !assignment?.reviewer_id && !assignment?.reviewer_name?.trim();
      }).length
    : 0;

  const allSelectableFilteredSelected =
    selectableFilteredApplicants.length > 0 &&
    selectableFilteredApplicants.every((applicant) => selectedIds.has(applicant.id));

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
      if (allSelectableFilteredSelected) {
        for (const applicant of selectableFilteredApplicants) {
          next.delete(applicant.id);
        }
      } else {
        for (const applicant of selectableFilteredApplicants) {
          next.add(applicant.id);
        }
      }
      return next;
    });
  };

  const handleIndividualReviewerChange = (
    applicationId: string,
    reviewerId: string,
    reviewerName: string,
  ) => {
    setReviewerAssignments((prev) => {
      const next = { ...prev };
      if (!reviewerId && !reviewerName.trim()) {
        delete next[applicationId];
      } else {
        next[applicationId] = {
          reviewer_id: reviewerId || null,
          reviewer_name: reviewerName.trim() || null,
        };
      }
      return next;
    });
  };

  const canProceedToConfirm = selectedApplicants.length > 0;
  const canSubmitBatch = selectedApplicants.length > 0 && remainingUnassignedCount === 0;

  const handleConfirmComplete = async () => {
    if (!canSubmitBatch) return;

    const relevantAssignments: Record<string, BatchCompleteReviewerAssignment> = {};
    for (const applicant of selectedApplicants) {
      if (!hasAssignedSessionReviewer(applicant) && reviewerAssignments[applicant.id]) {
        relevantAssignments[applicant.id] = reviewerAssignments[applicant.id];
      }
    }

    try {
      const result = await batchCompleteMutation.mutateAsync({
        step_number: stepNumber,
        application_ids: selectedApplicants.map((applicant) => applicant.id),
        reviewer_assignments:
          Object.keys(relevantAssignments).length > 0 ? relevantAssignments : undefined,
        notes: notes.trim() || null,
        override_endorsement_gate: stepNumber === 4 ? overrideEndorsementGate : false,
      });

      const stepLabel = stepMeta?.shortLabel ?? `Step ${stepNumber}`;
      toast.success(
        `Marked ${result.completed_count} ${
          result.completed_count === 1 ? 'applicant' : 'applicants'
        } complete for Step ${stepNumber} (${stepLabel}).`,
      );

      if (result.failed.length > 0) {
        toast.warning(
          `${result.failed.length} ${
            result.failed.length === 1 ? 'applicant' : 'applicants'
          } could not be marked complete.`,
        );
      }

      resetForm();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to mark step complete');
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
          {stage === 'select' ? 'Batch Mark Complete' : 'Review & Complete'}
        </Dialog.Title>
        <Dialog.Description className="mt-1 text-xs text-muted">
          {stage === 'select'
            ? 'Choose a step and select scheduled applicants to mark as completed.'
            : 'Verify selected applicants, assign any missing reviewers, and confirm completion.'}
        </Dialog.Description>
      </Dialog.Header>

      <Dialog.Body className="space-y-4">
        {/* 2-Step Progress Indicator */}
        <div className="flex items-center gap-2 text-xs">
          <div
            className={`flex items-center gap-1.5 font-semibold ${
              stage === 'select' ? 'text-primary' : 'text-muted'
            }`}
          >
            <span
              className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold ${
                stage === 'select' ? 'bg-primary text-white' : 'bg-primary/15 text-primary'
              }`}
            >
              {stage === 'confirm' ? <Check className="h-3 w-3" /> : '1'}
            </span>
            <span>Select Applicants</span>
          </div>
          <div className="h-px flex-1 bg-border" />
          <div
            className={`flex items-center gap-1.5 font-semibold ${
              stage === 'confirm' ? 'text-primary' : 'text-muted'
            }`}
          >
            <span
              className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold ${
                stage === 'confirm'
                  ? 'bg-primary text-white'
                  : 'border border-border bg-background text-muted'
              }`}
            >
              2
            </span>
            <span>Review & Complete</span>
          </div>
        </div>

        {stage === 'select' ? (
          <>
            {/* Step Selector */}
            <FormSelectField
              id="batchCompleteStep"
              label="Recruitment Step"
              placeholder=""
              value={String(stepNumber)}
              onChange={handleStepChange}
              options={STEP_SELECT_OPTIONS}
            />

            {stepNumber === 4 && hasUnendorsedInStep4 && canOverrideEndorsementGate && (
              <label className="flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={overrideEndorsementGate}
                  onChange={(e) => handleOverrideToggle(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-border text-primary focus:ring-primary"
                />
                <span className="text-text">
                  <strong className="font-semibold">Override DGroup endorsement gate</strong> —
                  Allow completing Step 4 (Observation) for applicants whose DGroup leader
                  endorsement is still pending.
                </span>
              </label>
            )}

            {/* Scheduled Applicants Selection */}
            <div className="space-y-3 border-t border-border/80 pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h4 className="text-sm font-semibold text-text">
                    Scheduled for Step {stepNumber}: {stepMeta?.shortLabel}
                  </h4>
                  <Badge variant="outline" className="font-mono text-[11px]">
                    {selectedApplicants.length} selected
                  </Badge>
                </div>
                {stepNumber === 2 && (
                  <span className="text-[11px] text-muted">
                    Each applicant&apos;s desired role will be confirmed automatically.
                  </span>
                )}
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="flex-1">
                  <SearchInputField
                    value={searchTerm}
                    onChange={(event) => setSearchTerm(event.target.value)}
                    onClear={() => setSearchTerm('')}
                    placeholder="Search scheduled applicants by name, email, role, or reviewer..."
                  />
                </div>
                {selectableFilteredApplicants.length > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleToggleSelectAllFiltered}
                    className="shrink-0"
                  >
                    {allSelectableFilteredSelected ? (
                      <>
                        <CheckSquare className="mr-1.5 h-4 w-4 text-primary" aria-hidden="true" />
                        Deselect All ({selectableFilteredApplicants.length})
                      </>
                    ) : (
                      <>
                        <Square className="mr-1.5 h-4 w-4 text-muted" aria-hidden="true" />
                        Select All ({selectableFilteredApplicants.length})
                      </>
                    )}
                  </Button>
                )}
              </div>

              {/* Scrollable inner list container */}
              {(() => {
                if (isLoading) {
                  return (
                    <div className="flex min-h-[180px] items-center justify-center rounded-xl border border-border bg-background">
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
                          : 'Failed to load scheduled applicants.'}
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
                        title="No scheduled applicants"
                        description={
                          searchTerm
                            ? 'No scheduled applicants match your search query.'
                            : `Applicants must have a scheduled Step ${stepNumber} (${stepMeta?.shortLabel}) session before they can be marked complete.`
                        }
                      />
                    </div>
                  );
                }

                return (
                  <div
                    role="list"
                    aria-label="Scheduled applicants eligible for batch completion"
                    className="max-h-[340px] overflow-y-auto pr-1 space-y-2"
                  >
                    {filteredApplicants.map((applicant) => {
                      const blocked = isEndorsementBlocked(
                        applicant,
                        stepNumber,
                        overrideEndorsementGate,
                      );
                      return (
                        <CompletableApplicantRow
                          key={applicant.id}
                          applicant={applicant}
                          requiresReviewer={requiresReviewer}
                          isSelected={selectedIds.has(applicant.id)}
                          isBlocked={blocked}
                          onToggle={() => toggleApplicant(applicant.id)}
                        />
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          </>
        ) : (
          <>
            {/* Compact Summary Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-background px-4 py-3">
              <div className="flex items-center gap-2 text-xs">
                <span className="text-muted font-medium">Completing:</span>
                <span className="font-semibold text-text">
                  Step {stepNumber}: {stepMeta?.title}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <Badge variant="default" className="text-[11px]">
                  {selectedApplicants.length}{' '}
                  {selectedApplicants.length === 1 ? 'applicant' : 'applicants'}
                </Badge>
                {stepNumber === 4 && overrideEndorsementGate && (
                  <Badge
                    variant="outline"
                    className="text-[10px] text-amber-700 dark:text-amber-300 border-amber-500/40 bg-amber-500/10"
                  >
                    Gate Override Active
                  </Badge>
                )}
              </div>
            </div>

            {remainingUnassignedCount > 0 && (
              <AlertBanner
                variant="warning"
                title="Assign reviewers to continue"
                description={`${remainingUnassignedCount} ${
                  remainingUnassignedCount === 1 ? 'applicant needs' : 'applicants need'
                } an interviewer or coach assigned below before completing Step ${stepNumber}.`}
              />
            )}

            {/* Selected Applicants Review List (natural flow so ReviewerUserPicker dropdowns are never clipped) */}
            <div className="space-y-2.5">
              {selectedApplicants.map((applicant) => {
                const role = applicant.confirmed_role ?? applicant.desired_role;
                const alreadyAssigned = hasAssignedSessionReviewer(applicant);
                const manualAssignment = reviewerAssignments[applicant.id];

                return (
                  <div
                    key={applicant.id}
                    className="rounded-xl border border-border bg-surface p-3.5 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar
                          avatarObjectKey={applicant.avatar_object_key}
                          name={applicant.full_name}
                          size="sm"
                          className="shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-semibold text-text break-words">
                              {applicant.full_name}
                            </p>
                            <Badge variant="default" className="text-[10px]">
                              {role}
                            </Badge>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="h-3.5 w-3.5 text-primary shrink-0" />
                              {formatScheduledIso(applicant.scheduledSession.scheduledAt)}
                            </span>
                            {alreadyAssigned && (
                              <span className="inline-flex items-center gap-1 text-text">
                                <UserCheck className="h-3.5 w-3.5 text-primary shrink-0" />
                                Assigned to:{' '}
                                <strong className="font-medium">
                                  {applicant.scheduledSession.assignedReviewerName || 'Assigned'}
                                </strong>
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    {!alreadyAssigned && requiresReviewer && (
                      <div className="border-t border-border/60 pt-2.5">
                        <ReviewerUserPicker
                          id={`assign-reviewer-${applicant.id}`}
                          label="Assigned To"
                          placeholder="Search interviewer / coach..."
                          required
                          value={manualAssignment?.reviewer_id ?? ''}
                          reviewerName={manualAssignment?.reviewer_name ?? ''}
                          onChange={(id, user) =>
                            handleIndividualReviewerChange(
                              applicant.id,
                              id,
                              user?.name || user?.full_name || '',
                            )
                          }
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Optional Shared Completion Note */}
            <div className="border-t border-border/80 pt-3">
              <FormTextareaField
                id="batchCompleteNotes"
                label="Completion Note (Optional)"
                placeholder="Add a shared recruiter note for all completed applicants..."
                rows={2}
                textareaClassName="resize-none"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
              />
            </div>
          </>
        )}
      </Dialog.Body>

      <Dialog.Footer bordered className="mt-2">
        {stage === 'select' ? (
          <>
            <Button type="button" variant="primaryOutline" size="md" onClick={handleClose}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="default"
              size="md"
              disabled={!canProceedToConfirm}
              onClick={() => setStage('confirm')}
            >
              Review & Complete ({selectedApplicants.length})
            </Button>
          </>
        ) : (
          <>
            <Button
              type="button"
              variant="primaryOutline"
              size="md"
              disabled={isPending}
              onClick={() => setStage('select')}
            >
              <ArrowLeft className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Back
            </Button>
            <Button
              type="button"
              variant="default"
              size="md"
              disabled={!canSubmitBatch || isPending}
              onClick={() => void handleConfirmComplete()}
            >
              {isPending ? (
                <>
                  <Spinner size="sm" className="mr-2" aria-hidden="true" />
                  Completing...
                </>
              ) : (
                `Confirm & Mark Complete (${selectedApplicants.length})`
              )}
            </Button>
          </>
        )}
      </Dialog.Footer>
    </Dialog>
  );
}

interface CompletableApplicantRowProps {
  applicant: BatchCompletableApplicant;
  requiresReviewer: boolean;
  isSelected: boolean;
  isBlocked: boolean;
  onToggle: () => void;
}

function CompletableApplicantRow({
  applicant,
  requiresReviewer,
  isSelected,
  isBlocked,
  onToggle,
}: CompletableApplicantRowProps) {
  const role = applicant.confirmed_role ?? applicant.desired_role;
  const session = applicant.scheduledSession;
  const isUnassigned = !hasAssignedSessionReviewer(applicant);

  let rowStateClass = 'border-border bg-surface hover:bg-surface-hover/60 cursor-pointer';
  if (isBlocked) {
    rowStateClass = 'border-border/60 bg-background/60 opacity-60 cursor-not-allowed';
  } else if (isSelected) {
    rowStateClass = 'border-primary bg-primary/[0.06] cursor-pointer';
  }

  return (
    <button
      type="button"
      role="listitem"
      aria-pressed={isSelected}
      disabled={isBlocked}
      onClick={onToggle}
      className={`w-full text-left flex items-start gap-3 rounded-xl border p-3.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 ${rowStateClass}`}
    >
      <span
        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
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

      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold text-text break-words">{applicant.full_name}</span>
          <Badge variant="default" className="text-[10px]">
            {role}
          </Badge>
          {isBlocked && (
            <Badge
              variant="outline"
              className="text-[10px] text-amber-700 dark:text-amber-300 border-amber-500/40 bg-amber-500/10 gap-1"
            >
              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
              Endorsement pending
            </Badge>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
          <span className="inline-flex items-center gap-1">
            <Calendar className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
            <span>{formatScheduledIso(session.scheduledAt)}</span>
          </span>

          {isUnassigned ? (
            <Badge
              variant="outline"
              className="text-[10px] text-amber-700 dark:text-amber-300 border-amber-500/40 bg-amber-500/10"
            >
              {requiresReviewer ? 'Unassigned · assign in next step' : 'Unassigned'}
            </Badge>
          ) : (
            <span className="inline-flex items-center gap-1 text-text">
              <UserCheck className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
              <span>{session.assignedReviewerName}</span>
            </span>
          )}
        </div>

        <p className="text-[11px] text-muted truncate">{applicant.email}</p>
      </div>
    </button>
  );
}
