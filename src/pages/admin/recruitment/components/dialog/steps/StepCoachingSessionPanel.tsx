import { useState } from 'react';

import { Clock, MessageSquare, RotateCcw } from 'lucide-react';

import { Badge, Button, FormSelectField, SundayDateTimePicker } from '@/components/ui';
import {
  type EvaluationTemplatesMap,
  type InterviewTemplateConfig,
  RECRUITMENT_ROLES,
  RECRUITMENT_STEPS,
  type RecruiterNote,
  type RecruitmentApplication,
  type RecruitmentEvaluationSheet,
  type RecruitmentInterviewSheet,
  type RecruitmentPipelineTransaction,
  type ReviewerUserItem,
} from '@/lib/domain/recruitment';
import { toDatetimeLocal } from '@/lib/infrastructure';

import { ReviewerUserPicker } from '../ReviewerUserPicker';
import { type ScheduleActionKind } from '../ScheduleSessionConfirmDialog';
import { StepAttemptsHistoryDialog } from '../StepAttemptsHistoryDialog';
import { StepRecruiterNotesDialog } from '../StepRecruiterNotesDialog';
import { EvaluationSummaryCard } from '../evaluation';
import { InterviewSummaryCard } from '../interview';
import { CoachingScheduleActionBar } from './CoachingScheduleActionBar';
import { CoachingStageOutcomeSection } from './CoachingStageOutcomeSection';
import { CoachingStatusBanners } from './CoachingStatusBanners';
import { LockedStepCard } from './LockedStepCard';

interface StepCoachingSessionPanelProps {
  stepNumber: number;
  application: RecruitmentApplication;
  transactions: RecruitmentPipelineTransaction[];
  stepNotes: RecruiterNote[];
  interviewSheets?: RecruitmentInterviewSheet[];
  interviewTemplate?: InterviewTemplateConfig | null;
  onOpenInterviewTab?: () => void;
  evaluationSheets?: RecruitmentEvaluationSheet[];
  evaluationTemplates?: EvaluationTemplatesMap | null;
  onOpenEvaluationTab?: () => void;
  isCompletedStep: boolean;
  isFutureStep: boolean;
  canManage?: boolean;
  isPending: boolean;
  canOverrideGate: boolean;
  isDGroupEndorsed: boolean;
  onJumpToActive: () => void;
  onRequestSchedule: (options: {
    scheduledAt: string;
    reviewerId: string;
    reviewerName: string;
    selectedReviewerUser: ReviewerUserItem | null;
    actionKind: ScheduleActionKind;
  }) => void;
  onRequestComplete: (options: {
    confirmedRole?: string;
    scheduledAt?: string;
    reviewerId?: string;
    reviewerName?: string;
    selectedReviewerUser?: ReviewerUserItem | null;
  }) => void;
  onRequestCancelSchedule?: () => void;
}

const roleOptions = RECRUITMENT_ROLES.map((role) => ({
  label: role,
  value: role,
}));

const TRANSACTION_STATUS_BADGE_VARIANT_MAP: Record<string, 'default' | 'accent' | 'secondary'> = {
  completed: 'default',
  scheduled: 'accent',
};

export function StepCoachingSessionPanel({
  stepNumber,
  application,
  transactions,
  stepNotes,
  interviewSheets,
  interviewTemplate,
  onOpenInterviewTab,
  evaluationSheets,
  evaluationTemplates,
  onOpenEvaluationTab,
  isCompletedStep,
  isFutureStep,
  canManage = true,
  canOverrideGate,
  isDGroupEndorsed,
  isPending,
  onJumpToActive,
  onRequestSchedule,
  onRequestComplete,
  onRequestCancelSchedule,
}: StepCoachingSessionPanelProps) {
  const stepMeta = RECRUITMENT_STEPS.find((s) => s.stepNumber === stepNumber);

  const stepTransactions = [...transactions]
    .filter((t) => t.step_number === stepNumber)
    // ⚡ Bolt: Performance Improvement
    // Use native string comparison for ISO-8601 dates instead of Date.parse
    // to avoid significant overhead in the sorting loop.
    .sort((a, b) => {
      if (a.created_at > b.created_at) return -1;
      if (a.created_at < b.created_at) return 1;
      return 0;
    });

  const latestStepTransaction = stepTransactions[0];
  const previousStepAttempts = stepTransactions.slice(1);
  const currentStepNotes = (stepNotes ?? []).filter((n) => n.step_number === stepNumber);

  const [isAttemptsDialogOpen, setIsAttemptsDialogOpen] = useState(false);
  const [isNotesDialogOpen, setIsNotesDialogOpen] = useState(false);
  const [shouldFocusNoteComposer, setShouldFocusNoteComposer] = useState(false);

  const targetReviewerId = latestStepTransaction?.assigned_reviewer_id ?? '';
  const targetReviewerName = latestStepTransaction?.assigned_reviewer_name ?? '';
  const [reviewerId, setReviewerId] = useState<string>(targetReviewerId);
  const [reviewerName, setReviewerName] = useState<string>(targetReviewerName);
  const [selectedReviewerUser, setSelectedReviewerUser] = useState<ReviewerUserItem | null>(null);
  const [prevReviewerId, setPrevReviewerId] = useState<string>(targetReviewerId);

  if (targetReviewerId !== prevReviewerId) {
    setPrevReviewerId(targetReviewerId);
    setReviewerId(targetReviewerId);
    setReviewerName(targetReviewerName);
    setSelectedReviewerUser(null);
  }
  const targetScheduledAt = toDatetimeLocal(
    latestStepTransaction?.completed_at ?? latestStepTransaction?.scheduled_at,
  );
  const [scheduledAtLocal, setScheduledAtLocal] = useState<string>(targetScheduledAt);
  const [prevScheduledAt, setPrevScheduledAt] = useState(targetScheduledAt);

  if (targetScheduledAt !== prevScheduledAt) {
    setPrevScheduledAt(targetScheduledAt);
    setScheduledAtLocal(targetScheduledAt);
  }
  const [confirmedRole, setConfirmedRole] = useState<string>(
    application.confirmed_role ?? application.desired_role,
  );

  if (isFutureStep) {
    return (
      <LockedStepCard
        stepNumber={stepNumber}
        currentStep={application.current_step}
        onJump={onJumpToActive}
      />
    );
  }

  const isSessionScheduled = Boolean(
    latestStepTransaction?.status === 'scheduled' ||
    (latestStepTransaction?.status === 'completed' && latestStepTransaction?.scheduled_at),
  );

  const hasAssignedReviewer = Boolean(reviewerId?.trim() || reviewerName?.trim());
  const hasScheduledAt = Boolean(scheduledAtLocal?.trim() || latestStepTransaction?.scheduled_at);

  const missingDetails: string[] = [];
  if (!isSessionScheduled) {
    missingDetails.push('Session must be scheduled first');
  }
  if (!hasAssignedReviewer) missingDetails.push('Assigned To');
  if (!hasScheduledAt) missingDetails.push('Session Date & Time');
  if (stepNumber === 2 && !confirmedRole) missingDetails.push('Confirmed Ministry Role');
  if (stepNumber === 4 && !isDGroupEndorsed && !canOverrideGate) {
    missingDetails.push('DGroup Leader Endorsement');
  }

  const canComplete = missingDetails.length === 0;

  const isReadOnly = isCompletedStep || !canManage;

  return (
    <div className="space-y-4">
      <CoachingStatusBanners
        stepNumber={stepNumber}
        application={application}
        isCompletedStep={isCompletedStep}
        isDGroupEndorsed={isDGroupEndorsed}
        canOverrideGate={canOverrideGate}
        isPending={isPending}
        onRequestSchedule={onRequestSchedule}
      />

      {stepNumber === 2 && (
        <InterviewSummaryCard
          interviewSheets={interviewSheets}
          interviewTemplate={interviewTemplate}
          onOpenInterviewTab={onOpenInterviewTab}
        />
      )}

      {stepNumber === 5 && (
        <EvaluationSummaryCard
          role={application.confirmed_role || application.desired_role}
          evaluationSheets={evaluationSheets}
          evaluationTemplates={evaluationTemplates}
          onOpenEvaluationTab={onOpenEvaluationTab}
        />
      )}

      {/* Session & Evaluation Details */}
      <div className="space-y-4 pt-1">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border/60 pb-2">
          <div className="flex items-center gap-1.5 flex-wrap min-w-0">
            <h4 className="font-semibold text-xs text-text flex items-center gap-1.5 truncate">
              <Clock className="h-3.5 w-3.5 text-primary shrink-0" />
              <span>
                {isCompletedStep
                  ? 'Recorded Session & Evaluation Details'
                  : 'Session & Evaluation Details'}
              </span>
            </h4>
            {latestStepTransaction?.attempt_number && latestStepTransaction.attempt_number > 1 && (
              <Badge
                variant="outline"
                className="text-[10px] font-medium py-0 px-1.5 border-primary/40 text-primary"
              >
                Attempt #{latestStepTransaction.attempt_number}
              </Badge>
            )}
          </div>
          <div className="flex items-center gap-1.5 flex-wrap shrink-0">
            {previousStepAttempts.length > 0 && (
              <Button
                id="viewPastAttemptsButton"
                type="button"
                variant="outline"
                size="xs"
                onClick={() => setIsAttemptsDialogOpen(true)}
                className="font-medium text-xs h-6 px-2 gap-1 text-text"
                title={`View ${previousStepAttempts.length} past attempt(s)`}
                aria-label={`View Past Attempts (${previousStepAttempts.length})`}
              >
                <RotateCcw className="h-3 w-3 text-primary shrink-0" />
                <span>Past Attempts ({previousStepAttempts.length})</span>
              </Button>
            )}
            <Button
              id="openRecruiterNotesButton"
              type="button"
              variant="outline"
              size="xs"
              onClick={() => setIsNotesDialogOpen(true)}
              className="font-medium text-xs h-6 px-2 gap-1 text-text"
              title={`Open ${currentStepNotes.length} recruiter note(s)`}
              aria-label={`Open Notes (${currentStepNotes.length})`}
            >
              <MessageSquare className="h-3 w-3 text-primary shrink-0" />
              <span>Notes ({currentStepNotes.length})</span>
            </Button>
            {latestStepTransaction?.status && (
              <Badge
                variant={
                  TRANSACTION_STATUS_BADGE_VARIANT_MAP[latestStepTransaction.status] ?? 'secondary'
                }
                className="text-[10px] capitalize h-6 px-2 flex items-center"
              >
                {latestStepTransaction.status}
              </Badge>
            )}
          </div>
        </div>

        <div className="space-y-3.5">
          <ReviewerUserPicker
            id="assignedReviewer"
            label="Assigned To"
            required={false}
            disabled={isReadOnly}
            value={reviewerId}
            reviewerName={reviewerName}
            onChange={(id, user) => {
              setReviewerId(id);
              setReviewerName(user?.name || user?.full_name || '');
              setSelectedReviewerUser(user ?? null);
            }}
          />

          <SundayDateTimePicker
            id="sessionDateTime"
            label={isCompletedStep ? 'Session / Completion Date & Time' : 'Session Date & Time'}
            required={!isReadOnly}
            disabled={isReadOnly}
            readOnly={isReadOnly}
            value={scheduledAtLocal}
            onChange={(value) => setScheduledAtLocal(value)}
            maxPastDays={null}
          />

          {!isReadOnly && (
            <CoachingScheduleActionBar
              latestStepTransaction={latestStepTransaction}
              isSessionScheduled={isSessionScheduled}
              scheduledAtLocal={scheduledAtLocal}
              reviewerId={reviewerId}
              reviewerName={reviewerName}
              selectedReviewerUser={selectedReviewerUser}
              isPending={isPending}
              onRequestSchedule={onRequestSchedule}
              onRequestCancelSchedule={onRequestCancelSchedule}
            />
          )}
        </div>

        {/* Step 2 Interview: Final Ministry Role Assignment */}
        {stepNumber === 2 && (
          <div className="border-t border-border/80 pt-3 space-y-1.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <span className="text-xs font-semibold text-text">
                Confirmed Ministry Role{isReadOnly ? '' : ' *'}
              </span>
              {!isReadOnly && (
                <span className="text-[11px] text-muted">
                  Desired role from application:{' '}
                  <strong className="text-text">{application.desired_role}</strong>
                </span>
              )}
            </div>
            {isReadOnly ? (
              <div>
                <Badge variant="default" className="font-semibold text-xs">
                  {application.confirmed_role || confirmedRole}
                </Badge>
              </div>
            ) : (
              <FormSelectField
                id="confirmedRole"
                placeholder=""
                value={confirmedRole}
                onChange={(val) => setConfirmedRole(val)}
                options={roleOptions}
                helperText="Finalized during Step 2 Interview. Once completed, this ministry role is locked for all subsequent pipeline steps."
              />
            )}
          </div>
        )}

        {/* Steps 3+: Show Read-Only Confirmed Role Badge */}
        {stepNumber > 2 && (
          <div className="flex items-center justify-between gap-2 border-t border-border/80 pt-2 text-xs">
            <span className="text-muted">Final Ministry Role:</span>
            <Badge variant="default" className="font-semibold text-xs">
              {application.confirmed_role || confirmedRole}
            </Badge>
          </div>
        )}
      </div>

      {!isReadOnly && (
        <CoachingStageOutcomeSection
          stepNumber={stepNumber}
          isSessionScheduled={isSessionScheduled}
          canComplete={canComplete}
          missingDetails={missingDetails}
          confirmedRole={confirmedRole}
          scheduledAtLocal={scheduledAtLocal}
          reviewerId={reviewerId}
          reviewerName={reviewerName}
          selectedReviewerUser={selectedReviewerUser}
          isPending={isPending}
          onOpenNoteComposer={() => {
            setShouldFocusNoteComposer(true);
            setIsNotesDialogOpen(true);
          }}
          onRequestSchedule={onRequestSchedule}
          onRequestComplete={onRequestComplete}
        />
      )}

      {/* Sub-modals for Attempts History and Recruiter Notes */}
      {isAttemptsDialogOpen && (
        <StepAttemptsHistoryDialog
          isOpen={isAttemptsDialogOpen}
          onClose={() => setIsAttemptsDialogOpen(false)}
          stepNumber={stepNumber}
          stepTitle={stepMeta?.title ?? `Step ${stepNumber}`}
          attempts={previousStepAttempts}
        />
      )}

      {isNotesDialogOpen && (
        <StepRecruiterNotesDialog
          isOpen={isNotesDialogOpen}
          onClose={() => {
            setIsNotesDialogOpen(false);
            setShouldFocusNoteComposer(false);
          }}
          applicationId={application.id}
          stepNumber={stepNumber}
          stepTitle={stepMeta?.title ?? `Step ${stepNumber}`}
          notes={currentStepNotes}
          isCompletedStep={isCompletedStep}
          autoFocusComposer={shouldFocusNoteComposer}
        />
      )}
    </div>
  );
}
