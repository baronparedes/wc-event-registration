import { useState } from 'react';

import { Briefcase, Calendar, FileText, User } from 'lucide-react';

import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Spinner } from '@/components/ui/Spinner';
import { SundayDateTimePicker } from '@/components/ui/SundayDateTimePicker';
import { formatDisplayDateTime, parseDateTimeParts } from '@/components/ui/sundayDateTimeUtils';

import { ReviewerUserPicker } from './ReviewerUserPicker';

export type ScheduleActionKind =
  | 'schedule'
  | 'reschedule'
  | 'repeat_step'
  | 'return_to_interview'
  | 'return_to_observation';

export interface ScheduleConfirmPayload {
  scheduledAt: string;
  reviewerId: string;
  reviewerName: string;
}

export interface ScheduleSessionConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (payload: ScheduleConfirmPayload) => void;
  isPending: boolean;
  applicant: {
    name: string;
    email: string;
    phone?: string;
    avatarObjectKey?: string | null;
  };
  stepNumber: number;
  stepTitle: string;
  actionKind: ScheduleActionKind;
  scheduledAt: string;
  reviewer?: {
    id: string;
    name: string;
    role?: string | null;
    avatarObjectKey?: string | null;
  } | null;
  assignedRole?: string | null;
  recruitmentNotes?: string;
}

const REPEAT_STEP_NAME_MAP: Record<number, string> = {
  2: 'Re-Interview',
  3: 'Re-Orientation',
  4: 'Re-Observation',
};

const RETURN_ACTION_DATE_FALLBACK: Record<string, string> = {
  return_to_observation: 'To be scheduled in Step 4',
  return_to_interview: 'To be scheduled in Step 2',
};

function getActionMeta(actionKind: ScheduleActionKind, stepNumber: number) {
  switch (actionKind) {
    case 'reschedule':
      return {
        title: 'Confirm Session Reschedule',
        badge: 'Reschedule',
        buttonText: 'Confirm & Reschedule',
        description: 'Update the session date & time or reviewer assignment before saving.',
      };
    case 'repeat_step': {
      const stepName = REPEAT_STEP_NAME_MAP[stepNumber] ?? 'Re-Service';
      return {
        title: `Confirm ${stepName} Schedule`,
        badge: 'Repeat / Re-evaluation',
        buttonText: `Confirm & Schedule ${stepName}`,
        description:
          'Select the date and reviewer for the new attempt while preserving pipeline history.',
      };
    }
    case 'return_to_interview':
      return {
        title: 'Confirm Return to Interview Schedule',
        badge: 'Return to Step 2',
        buttonText: 'Confirm & Return to Interview',
        description:
          'The candidate will be returned to Step 2 (Interview) with this scheduled session.',
      };
    case 'return_to_observation':
      return {
        title: 'Confirm Return to Observation Schedule',
        badge: 'Return to Step 4',
        buttonText: 'Confirm & Return to Observation',
        description:
          'The candidate will be returned to Step 4 (Observation) with this scheduled session.',
      };
    case 'schedule':
    default:
      return {
        title: 'Confirm Session Schedule',
        badge: 'New Session',
        buttonText: 'Confirm & Schedule',
        description: 'Select a Sunday session date & time and optionally assign a coach.',
      };
  }
}

export function ScheduleSessionConfirmDialog({
  isOpen,
  onClose,
  onConfirm,
  isPending,
  applicant,
  stepNumber,
  stepTitle,
  actionKind,
  scheduledAt,
  reviewer,
  assignedRole,
  recruitmentNotes,
}: ScheduleSessionConfirmDialogProps) {
  const isEditableAction =
    actionKind === 'schedule' || actionKind === 'reschedule' || actionKind === 'repeat_step';

  const [scheduledAtLocal, setScheduledAtLocal] = useState<string>(scheduledAt);
  const [reviewerId, setReviewerId] = useState<string>(reviewer?.id ?? '');
  const [reviewerName, setReviewerName] = useState<string>(reviewer?.name ?? '');

  const actionMeta = getActionMeta(actionKind, stepNumber);
  const { datePart, timePart } = parseDateTimeParts(scheduledAt);
  const formattedDateTime = datePart ? formatDisplayDateTime(datePart, timePart) : '';
  const canConfirm = !isEditableAction || Boolean(scheduledAtLocal.trim());

  const handleConfirmClick = () => {
    onConfirm({
      scheduledAt: isEditableAction ? scheduledAtLocal : scheduledAt,
      reviewerId: isEditableAction ? reviewerId : (reviewer?.id ?? ''),
      reviewerName: isEditableAction ? reviewerName : (reviewer?.name ?? ''),
    });
  };

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      size="md"
      role="dialog"
      closeOnEscape={!isPending}
      closeOnBackdropClick={!isPending}
    >
      <Dialog.Header showCloseButton onClose={onClose}>
        <Dialog.Title>{actionMeta.title}</Dialog.Title>
        <Dialog.Description className="mt-1 text-xs text-muted">
          {actionMeta.description}
        </Dialog.Description>
      </Dialog.Header>

      <Dialog.Body className="space-y-3.5">
        {/* Candidate Profile Summary */}
        <div className="flex items-center gap-3.5 rounded-xl border border-border bg-background p-3.5">
          <Avatar
            avatarObjectKey={applicant.avatarObjectKey}
            name={applicant.name}
            size="md"
            className="shrink-0 border-2 border-border/80 shadow-2xs"
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="break-words text-base font-bold text-text">{applicant.name}</h4>
              <Badge variant="secondary">Step {stepNumber}</Badge>
            </div>
            <p className="mt-0.5 truncate text-xs text-muted">
              {applicant.email}
              {applicant.phone ? ` · ${applicant.phone}` : ''}
            </p>
          </div>
        </div>

        {/* Target Stage & Optional Role */}
        <div className="space-y-2.5 rounded-xl border border-border bg-background p-3.5">
          <div
            className={`flex items-center justify-between text-xs ${
              !isEditableAction || assignedRole ? 'border-b border-border/60 pb-2' : ''
            }`}
          >
            <span className="font-medium text-muted">Recruitment Stage</span>
            <div className="flex items-center gap-1.5">
              <span className="font-semibold text-text">{stepTitle}</span>
              <Badge variant="accent" className="text-[10px]">
                {actionMeta.badge}
              </Badge>
            </div>
          </div>

          {!isEditableAction && (
            <>
              {/* Session Date & Time (Read-Only for Return Actions) */}
              <div className="flex items-center justify-between border-b border-border/60 pb-2 text-xs">
                <div className="flex items-center gap-1.5 font-medium text-muted">
                  <Calendar className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                  <span>Session Date &amp; Time</span>
                </div>
                <span className="text-xs font-bold text-text sm:text-sm">
                  {formattedDateTime || RETURN_ACTION_DATE_FALLBACK[actionKind] || 'No date set'}
                </span>
              </div>

              {/* Assigned Reviewer / Coach (Read-Only for Return Actions) */}
              <div
                className={`flex items-center justify-between text-xs ${
                  assignedRole ? 'border-b border-border/60 pb-2' : ''
                }`}
              >
                <div className="flex items-center gap-1.5 font-medium text-muted">
                  <User className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                  <span>Assigned Reviewer / Coach</span>
                </div>
                <div className="flex items-center gap-2">
                  {reviewer ? (
                    <>
                      <Avatar
                        avatarObjectKey={reviewer.avatarObjectKey}
                        name={reviewer.name}
                        size="sm"
                        className="shrink-0 border border-border/80 shadow-2xs"
                      />
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-text">{reviewer.name}</span>
                        {reviewer.role && (
                          <Badge variant="outline" className="px-1 py-0 text-[10px]">
                            {reviewer.role}
                          </Badge>
                        )}
                      </div>
                    </>
                  ) : (
                    <Badge
                      variant="outline"
                      className="border-amber-500/40 bg-amber-500/10 text-[10px] text-amber-700 dark:text-amber-300"
                    >
                      Unassigned (Assign on service day)
                    </Badge>
                  )}
                </div>
              </div>
            </>
          )}

          {/* Assigned Ministry Role (Step 2) */}
          {assignedRole && (
            <div className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-1.5 font-medium text-muted">
                <Briefcase className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                <span>Assigned Ministry Role</span>
              </div>
              <Badge variant="default" className="text-[10px]">
                {assignedRole}
              </Badge>
            </div>
          )}
        </div>

        {/* Interactive Schedule & Reviewer Pickers */}
        {isEditableAction && (
          <div className="space-y-3.5">
            <ReviewerUserPicker
              id="assignedReviewer"
              label="Assigned To"
              required={false}
              disabled={isPending}
              value={reviewerId}
              reviewerName={reviewerName}
              onChange={(id, user) => {
                setReviewerId(id);
                setReviewerName(user?.name || user?.full_name || '');
              }}
            />

            <SundayDateTimePicker
              id="sessionDateTime"
              label="Session Date & Time"
              required={true}
              disabled={isPending}
              value={scheduledAtLocal}
              onChange={(value) => setScheduledAtLocal(value)}
              maxPastDays={null}
            />
          </div>
        )}

        {/* Recruitment Notes Preview */}
        {recruitmentNotes?.trim() && (
          <div className="space-y-1 rounded-xl border border-border bg-surface p-3 text-xs">
            <div className="flex items-center gap-1.5 font-semibold text-muted">
              <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Recruitment Notes</span>
            </div>
            <p className="whitespace-pre-wrap pl-5 text-text">{recruitmentNotes.trim()}</p>
          </div>
        )}
      </Dialog.Body>

      <Dialog.Footer bordered className="mt-2">
        <Button
          type="button"
          variant="primaryOutline"
          size="md"
          onClick={onClose}
          disabled={isPending}
        >
          Cancel
        </Button>
        <Button
          type="button"
          variant="default"
          size="md"
          onClick={handleConfirmClick}
          disabled={isPending || !canConfirm}
        >
          {isPending ? (
            <>
              <Spinner size="sm" className="mr-2" aria-hidden="true" />
              Scheduling...
            </>
          ) : (
            actionMeta.buttonText
          )}
        </Button>
      </Dialog.Footer>
    </Dialog>
  );
}
