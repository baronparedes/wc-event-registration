import { useState } from 'react';

import { ShieldAlert, UserCheck, UserX } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

import {
  AlertBanner,
  Avatar,
  Badge,
  Button,
  Dialog,
  FormSelectField,
  FormTextareaField,
  Tabs,
  TabsList,
  TabsTrigger,
} from '@/components/ui';
import { useAdminAuthQuery } from '@/hooks/domain/auth';
import { useIsMobileViewport } from '@/hooks/utils';
import {
  type OverrideRecruitmentDetailsInput,
  type OverrideRecruitmentStepInput,
  RECRUITMENT_STEPS,
  type RecruitmentApplicationStatus,
  type RecruitmentOverrideRowItem,
  type RecruitmentRole,
  type RecruitmentStageStatus,
  type RecruitmentStepNumber,
  type ReviewerUserItem,
} from '@/lib/domain/recruitment';
import { ReviewerUserPicker } from '@/pages/admin/recruitment/components/dialog/ReviewerUserPicker';

import {
  APPLICATION_STATUS_OPTIONS,
  COACHING_STEP_SET,
  CONFIRMED_ROLE_OPTIONS,
  CURRENT_STEP_OPTIONS,
  ROLE_OPTIONS,
  STEP_STATUS_OPTIONS,
  formatStepStatusLabel,
  getStepStatusBadgeVariant,
  isoToManilaDateTimeLocal,
  manilaDateTimeLocalToIso,
} from '../constants';

type StepDraft = {
  status: RecruitmentStageStatus;
  scheduledAtLocal: string;
  completedAtLocal: string;
  assignedReviewerId: string;
  assignedReviewerName: string;
  notes: string;
  dirty: boolean;
};

type StepDraftMap = Record<RecruitmentStepNumber, StepDraft>;

function buildInitialStepDrafts(item: RecruitmentOverrideRowItem): StepDraftMap {
  const drafts = {} as StepDraftMap;
  for (const step of RECRUITMENT_STEPS) {
    const tx = item.latestTransactionsByStep[step.stepNumber];
    drafts[step.stepNumber] = {
      status: tx?.status ?? 'pending',
      scheduledAtLocal: isoToManilaDateTimeLocal(tx?.scheduled_at),
      completedAtLocal: isoToManilaDateTimeLocal(tx?.completed_at),
      assignedReviewerId: tx?.assigned_reviewer_id ?? '',
      assignedReviewerName: tx?.assigned_reviewer_name ?? '',
      notes: tx?.notes ?? '',
      dirty: false,
    };
  }
  return drafts;
}

interface RecruitmentOverrideDialogProps {
  open: boolean;
  item: RecruitmentOverrideRowItem | null;
  isSubmitting: boolean;
  onClose: () => void;
  onSave: (payload: OverrideRecruitmentDetailsInput) => Promise<void>;
}

export function RecruitmentOverrideDialog({
  open,
  item,
  isSubmitting,
  onClose,
  onSave,
}: RecruitmentOverrideDialogProps) {
  if (!open || !item) return null;

  return (
    <RecruitmentOverrideDialogContent
      key={item.application.id}
      item={item}
      isSubmitting={isSubmitting}
      onClose={onClose}
      onSave={onSave}
    />
  );
}

interface RecruitmentOverrideDialogContentProps {
  item: RecruitmentOverrideRowItem;
  isSubmitting: boolean;
  onClose: () => void;
  onSave: (payload: OverrideRecruitmentDetailsInput) => Promise<void>;
}

function RecruitmentOverrideDialogContent({
  item,
  isSubmitting,
  onClose,
  onSave,
}: RecruitmentOverrideDialogContentProps) {
  const { application } = item;
  const navigate = useNavigate();
  const isMobile = useIsMobileViewport();
  const { can } = useAdminAuthQuery();
  const canOverrideEndorsement = can('canOverrideRecruitmentEndorsement');

  const [status, setStatus] = useState<RecruitmentApplicationStatus>(application.status);
  const [currentStep, setCurrentStep] = useState<RecruitmentStepNumber>(application.current_step);
  const [desiredRole, setDesiredRole] = useState<RecruitmentRole>(application.desired_role);
  const [confirmedRole, setConfirmedRole] = useState<RecruitmentRole | ''>(
    application.confirmed_role ?? '',
  );
  const [stepDrafts, setStepDrafts] = useState<StepDraftMap>(() => buildInitialStepDrafts(item));
  const [activeStep, setActiveStep] = useState<RecruitmentStepNumber>(
    item.missingCoachSteps[0] ?? application.current_step,
  );
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | null>(null);

  const isEndorsementApproved = application.dgroup_approval_status === 'approved';
  const isEndorsementDeclined = application.dgroup_approval_status === 'rejected';
  const isEndorsementNotRequired = application.application_type === 'reactivation_orientation';
  const canFillOutEndorsementOverride =
    canOverrideEndorsement &&
    !isEndorsementNotRequired &&
    !isEndorsementApproved &&
    !isEndorsementDeclined &&
    application.status === 'active';

  let endorsementStatusLabel = 'Pending';
  let endorsementBadgeVariant: 'default' | 'secondary' | 'destructive' | 'outline' = 'secondary';
  if (isEndorsementNotRequired) {
    endorsementStatusLabel = 'Not Required';
    endorsementBadgeVariant = 'outline';
  } else if (isEndorsementApproved) {
    endorsementStatusLabel = 'Endorsed';
    endorsementBadgeVariant = 'default';
  } else if (isEndorsementDeclined) {
    endorsementStatusLabel = 'Not Endorsed';
    endorsementBadgeVariant = 'destructive';
  }

  const handleOpenEndorsementOverridePage = () => {
    onClose();
    navigate(`/admin/recruitment/overrides/${application.id}/endorsement`);
  };

  const hasAppChanges =
    status !== application.status ||
    currentStep !== application.current_step ||
    desiredRole !== application.desired_role ||
    (confirmedRole || null) !== (application.confirmed_role ?? null);

  const dirtySteps = RECRUITMENT_STEPS.filter((step) => stepDrafts[step.stepNumber].dirty).map(
    (step) => step.stepNumber,
  );

  const totalChangesCount = (hasAppChanges ? 1 : 0) + dirtySteps.length;

  const updateStepDraft = (
    stepNumber: RecruitmentStepNumber,
    patch: Partial<Omit<StepDraft, 'dirty'>>,
  ) => {
    setStepDrafts((prev) => ({
      ...prev,
      [stepNumber]: {
        ...prev[stepNumber],
        ...patch,
        dirty: true,
      },
    }));
  };

  const handleReviewerChange = (
    stepNumber: RecruitmentStepNumber,
    userId: string,
    user?: ReviewerUserItem | null,
  ) => {
    updateStepDraft(stepNumber, {
      assignedReviewerId: userId,
      assignedReviewerName: user ? user.full_name || user.name : '',
    });
  };

  const handleSave = async () => {
    const trimmedReason = reason.trim();
    if (trimmedReason.length < 3) {
      setReasonError('Please provide an audit reason (at least 3 characters).');
      return;
    }

    if (totalChangesCount === 0) {
      return;
    }

    const applicationUpdates: OverrideRecruitmentDetailsInput['application_updates'] = hasAppChanges
      ? {
          status: status !== application.status ? status : undefined,
          current_step: currentStep !== application.current_step ? currentStep : undefined,
          desired_role: desiredRole !== application.desired_role ? desiredRole : undefined,
          confirmed_role:
            (confirmedRole || null) !== (application.confirmed_role ?? null)
              ? confirmedRole || null
              : undefined,
        }
      : undefined;

    const stepOverrides: OverrideRecruitmentStepInput[] = dirtySteps.map((stepNumber) => {
      const draft = stepDrafts[stepNumber];
      const isCoachingStep = COACHING_STEP_SET.has(stepNumber);
      return {
        step_number: stepNumber,
        status: draft.status,
        scheduled_at: manilaDateTimeLocalToIso(draft.scheduledAtLocal),
        completed_at: manilaDateTimeLocalToIso(draft.completedAtLocal),
        ...(isCoachingStep
          ? {
              assigned_reviewer_id: draft.assignedReviewerId || null,
              assigned_reviewer_name: draft.assignedReviewerName.trim() || null,
            }
          : {}),
        notes: draft.notes.trim() ? draft.notes.trim() : null,
      };
    });

    await onSave({
      application_id: application.id,
      override_reason: trimmedReason,
      ...(applicationUpdates ? { application_updates: applicationUpdates } : {}),
      ...(stepOverrides.length > 0 ? { step_overrides: stepOverrides } : {}),
    });
  };

  return (
    <Dialog isOpen onClose={onClose} size="5xl">
      <Dialog.Header>
        <Dialog.Title>Override Recruitment Details & Assignments</Dialog.Title>
        <Dialog.Description>
          Edit application state and step-by-step assignments silently.
        </Dialog.Description>
      </Dialog.Header>

      <Dialog.Body className="space-y-5">
        {/* Applicant header summary */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface-subtle p-3">
          <div className="flex items-center gap-3 min-w-0">
            <Avatar
              name={application.full_name}
              avatarObjectKey={application.avatar_object_key}
              size="md"
            />
            <div className="min-w-0">
              <p className="truncate font-semibold text-text">{application.full_name}</p>
              <p className="truncate text-xs text-muted">{application.email}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {item.isLegacyImport && <Badge variant="secondary">Legacy Import</Badge>}
            {item.missingCoachSteps.length > 0 && (
              <Badge variant="destructive">Missing Coach ({item.missingCoachSteps.length})</Badge>
            )}
            {totalChangesCount > 0 && (
              <Badge variant="accent">
                {dirtySteps.length > 0
                  ? `${dirtySteps.length} step${dirtySteps.length === 1 ? '' : 's'} modified`
                  : 'App details modified'}
              </Badge>
            )}
          </div>
        </div>

        {/* Application-level overrides */}
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-text">Application Details</h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <FormSelectField
              id="override-app-status"
              label="Application Status"
              value={status}
              onChange={(val) => setStatus(val as RecruitmentApplicationStatus)}
              options={APPLICATION_STATUS_OPTIONS}
              placeholder=""
              disabled={isSubmitting}
            />
            <FormSelectField
              id="override-current-step"
              label="Current Step"
              value={String(currentStep)}
              onChange={(val) => setCurrentStep(Number(val) as RecruitmentStepNumber)}
              options={CURRENT_STEP_OPTIONS}
              placeholder=""
              disabled={isSubmitting}
            />
            <FormSelectField
              id="override-desired-role"
              label="Desired Role"
              value={desiredRole}
              onChange={(val) => setDesiredRole(val as RecruitmentRole)}
              options={ROLE_OPTIONS}
              placeholder=""
              disabled={isSubmitting}
            />
            <FormSelectField
              id="override-confirmed-role"
              label="Confirmed Role"
              value={confirmedRole}
              onChange={(val) => setConfirmedRole(val as RecruitmentRole | '')}
              options={CONFIRMED_ROLE_OPTIONS}
              placeholder=""
              disabled={isSubmitting}
            />
          </div>
        </div>

        {/* DGroup Endorsement Quick Override */}
        <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface-subtle p-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-2.5">
            <UserCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-text">DGroup Endorsement</span>
                <Badge variant={endorsementBadgeVariant}>{endorsementStatusLabel}</Badge>
              </div>
              <p className="truncate text-xs text-muted">
                Leader: {application.dgroup_info.leader_name || 'Unassigned'}
                {application.dgroup_info.leader_email
                  ? ` (${application.dgroup_info.leader_email})`
                  : ''}
              </p>
            </div>
          </div>
          {canFillOutEndorsementOverride && (
            <Button
              type="button"
              size="sm"
              variant="primaryOutline"
              onClick={handleOpenEndorsementOverridePage}
              disabled={isSubmitting}
              className="w-full shrink-0 sm:w-auto"
            >
              <ShieldAlert className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              Override &amp; Fill Out Endorsement
            </Button>
          )}
        </div>

        {/* Step-by-step assignments (left mini step drawer + right editor panel) */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-text">
              Step-by-Step Assignments (Steps 1–9)
            </h3>
            <span className="text-xs text-muted">
              Select a step on the left to edit status, dates, coach, or notes
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[270px_minmax(0,1fr)]">
            {/* Step navigation: shared Tabs on mobile, left mini step drawer on desktop */}
            {isMobile ? (
              <Tabs
                value={String(activeStep)}
                onValueChange={(val) => setActiveStep(Number(val) as RecruitmentStepNumber)}
              >
                <TabsList className="w-auto">
                  {RECRUITMENT_STEPS.map((step) => {
                    const draft = stepDrafts[step.stepNumber];
                    const isCoachingStep = COACHING_STEP_SET.has(step.stepNumber);
                    const isMissingCoach =
                      isCoachingStep &&
                      (draft.status === 'scheduled' ||
                        draft.status === 'in_progress' ||
                        draft.status === 'completed') &&
                      !draft.assignedReviewerId;

                    return (
                      <TabsTrigger key={step.stepNumber} value={String(step.stepNumber)}>
                        <span className="flex items-center gap-1.5 whitespace-nowrap">
                          <span>
                            Step {step.stepNumber}: {step.shortLabel}
                          </span>
                          {draft.dirty && (
                            <span
                              className="h-2 w-2 shrink-0 rounded-full bg-accent"
                              title="Modified"
                            />
                          )}
                          {isMissingCoach && (
                            <UserX
                              className="h-3.5 w-3.5 shrink-0 text-danger"
                              aria-label="Missing coach"
                            />
                          )}
                        </span>
                      </TabsTrigger>
                    );
                  })}
                </TabsList>
              </Tabs>
            ) : (
              <nav
                aria-label="Recruitment steps"
                className="space-y-1 rounded-xl border border-border bg-surface-subtle p-2"
              >
                {RECRUITMENT_STEPS.map((step) => {
                  const draft = stepDrafts[step.stepNumber];
                  const existingTx = item.latestTransactionsByStep[step.stepNumber];
                  const isActive = activeStep === step.stepNumber;
                  const isCoachingStep = COACHING_STEP_SET.has(step.stepNumber);
                  const isMissingCoach =
                    isCoachingStep &&
                    (draft.status === 'scheduled' ||
                      draft.status === 'in_progress' ||
                      draft.status === 'completed') &&
                    !draft.assignedReviewerId;

                  return (
                    <button
                      key={step.stepNumber}
                      type="button"
                      onClick={() => setActiveStep(step.stepNumber)}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left transition-colors outline-none ${
                        isActive
                          ? 'border-primary bg-surface font-semibold text-primary shadow-2xs'
                          : 'border-transparent text-text hover:bg-surface-hover'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-xs sm:text-sm">
                            Step {step.stepNumber}: {step.shortLabel}
                          </span>
                          {draft.dirty && (
                            <span
                              className="h-2 w-2 shrink-0 rounded-full bg-accent"
                              title="Modified"
                            />
                          )}
                          {isMissingCoach && (
                            <UserX
                              className="h-3.5 w-3.5 shrink-0 text-danger"
                              aria-label="Missing coach"
                            />
                          )}
                        </div>
                      </div>

                      <Badge
                        variant={
                          existingTx || draft.dirty
                            ? getStepStatusBadgeVariant(draft.status)
                            : 'outline'
                        }
                        className="shrink-0 text-[11px]"
                      >
                        {existingTx || draft.dirty
                          ? formatStepStatusLabel(draft.status)
                          : 'No Record'}
                      </Badge>
                    </button>
                  );
                })}
              </nav>
            )}

            {/* Right active step editor panel */}
            {(() => {
              const stepMeta = RECRUITMENT_STEPS.find((s) => s.stepNumber === activeStep)!;
              const draft = stepDrafts[activeStep];
              const existingTx = item.latestTransactionsByStep[activeStep];
              const isCoachingStep = COACHING_STEP_SET.has(activeStep);
              const isMissingCoach =
                isCoachingStep &&
                (draft.status === 'scheduled' ||
                  draft.status === 'in_progress' ||
                  draft.status === 'completed') &&
                !draft.assignedReviewerId;

              return (
                <div className="space-y-4 rounded-xl border border-border bg-surface p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-sm font-semibold text-text sm:text-base">
                        Step {stepMeta.stepNumber}: {stepMeta.shortLabel}
                      </h4>
                      <Badge
                        variant={
                          existingTx || draft.dirty
                            ? getStepStatusBadgeVariant(draft.status)
                            : 'outline'
                        }
                      >
                        {existingTx || draft.dirty
                          ? formatStepStatusLabel(draft.status)
                          : 'No Record'}
                      </Badge>
                      {draft.dirty && <Badge variant="accent">Modified</Badge>}
                      {isMissingCoach && (
                        <Badge variant="destructive" className="gap-1">
                          <UserX className="h-3 w-3" aria-hidden="true" />
                          Missing Coach
                        </Badge>
                      )}
                    </div>
                    {isCoachingStep && (
                      <span className="text-xs text-muted">
                        Coach: {draft.assignedReviewerName || 'Unassigned'}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <FormSelectField
                      id={`step-${activeStep}-status`}
                      label="Step Status"
                      value={draft.status}
                      onChange={(val) =>
                        updateStepDraft(activeStep, {
                          status: val as RecruitmentStageStatus,
                        })
                      }
                      options={STEP_STATUS_OPTIONS}
                      placeholder=""
                      disabled={isSubmitting}
                    />

                    <div className="space-y-1">
                      <label
                        htmlFor={`step-${activeStep}-scheduled-at`}
                        className="block text-sm font-medium text-text"
                      >
                        Scheduled At
                      </label>
                      <input
                        id={`step-${activeStep}-scheduled-at`}
                        type="datetime-local"
                        value={draft.scheduledAtLocal}
                        onChange={(event) =>
                          updateStepDraft(activeStep, {
                            scheduledAtLocal: event.target.value,
                          })
                        }
                        disabled={isSubmitting}
                        className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text focus:border-primary focus:outline-none disabled:opacity-50"
                      />
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor={`step-${activeStep}-completed-at`}
                        className="block text-sm font-medium text-text"
                      >
                        Completed At
                      </label>
                      <input
                        id={`step-${activeStep}-completed-at`}
                        type="datetime-local"
                        value={draft.completedAtLocal}
                        onChange={(event) =>
                          updateStepDraft(activeStep, {
                            completedAtLocal: event.target.value,
                          })
                        }
                        disabled={isSubmitting}
                        className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text focus:border-primary focus:outline-none disabled:opacity-50"
                      />
                    </div>
                  </div>

                  {isCoachingStep && (
                    <ReviewerUserPicker
                      id={`step-${activeStep}-reviewer`}
                      label="Assigned Coach / Reviewer"
                      value={draft.assignedReviewerId}
                      reviewerName={draft.assignedReviewerName}
                      onChange={(userId, user) => handleReviewerChange(activeStep, userId, user)}
                      placeholder="Search coach to assign (or leave blank)..."
                      required={false}
                      disabled={isSubmitting}
                    />
                  )}

                  <FormTextareaField
                    id={`step-${activeStep}-notes`}
                    label="Step Notes"
                    rows={3}
                    value={draft.notes}
                    onChange={(event) => updateStepDraft(activeStep, { notes: event.target.value })}
                    placeholder="Optional step notes..."
                    textareaClassName="resize-none"
                    disabled={isSubmitting}
                  />
                </div>
              );
            })()}
          </div>
        </div>

        {/* Required Audit Reason */}
        <div className="space-y-2 border-t border-border pt-4">
          <AlertBanner
            variant="info"
            icon={<ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />}
            description="Changes are saved silently without notifying the applicant or coaches, and are logged to Admin Audit Logs."
          />
          <FormTextareaField
            id="override-dialog-reason"
            label="Audit Reason"
            required
            rows={2}
            value={reason}
            onChange={(event) => {
              setReason(event.target.value);
              if (reasonError) setReasonError(null);
            }}
            placeholder="Explain why these details/assignments are being overridden (e.g., Backfilling coach assignments from legacy spreadsheet)..."
            textareaClassName="resize-none"
            error={reasonError ?? undefined}
            disabled={isSubmitting}
          />
        </div>
      </Dialog.Body>

      <Dialog.Footer>
        <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
          Cancel
        </Button>
        <Button
          type="button"
          variant="default"
          onClick={() => void handleSave()}
          disabled={isSubmitting || totalChangesCount === 0 || reason.trim().length < 3}
        >
          {isSubmitting ? 'Saving Overrides...' : 'Save Overrides'}
        </Button>
      </Dialog.Footer>
    </Dialog>
  );
}
