import { CheckCircle2, RotateCcw } from 'lucide-react';

import { Button, FormErrorSummary } from '@/components/ui';
import { useFormErrorFocus } from '@/hooks/utils';
import type { ReviewerUserItem } from '@/lib/domain/recruitment';

import type { ScheduleActionKind } from '../ScheduleSessionConfirmDialog';

const REPEAT_BUTTON_LABEL_MAP: Record<number, string> = {
  2: 'Needs Another Interview (Repeat Step 2)',
  4: 'Needs Another Observation (Repeat Step 4)',
  5: 'Needs Another Evaluation (Repeat Step 5)',
};

interface CoachingStageOutcomeSectionProps {
  stepNumber: number;
  isSessionScheduled: boolean;
  canComplete: boolean;
  missingDetails: string[];
  confirmedRole: string;
  scheduledAtLocal: string;
  reviewerId: string;
  reviewerName: string;
  selectedReviewerUser: ReviewerUserItem | null;
  isPending: boolean;
  onOpenNoteComposer: () => void;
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
}

export function CoachingStageOutcomeSection({
  stepNumber,
  isSessionScheduled,
  canComplete,
  missingDetails,
  confirmedRole,
  scheduledAtLocal,
  reviewerId,
  reviewerName,
  selectedReviewerUser,
  isPending,
  onOpenNoteComposer,
  onRequestSchedule,
  onRequestComplete,
}: CoachingStageOutcomeSectionProps) {
  const { focusFirstError } = useFormErrorFocus();

  const handleJumpToFirstError = () => {
    const firstMissing = missingDetails[0] ?? '';
    if (firstMissing.includes('scheduled')) {
      focusFirstError(['saveScheduleButton', 'sessionDateTime', 'assignedReviewer']);
    } else if (
      firstMissing.includes('Assigned') ||
      firstMissing.includes('Coach') ||
      firstMissing.includes('Reviewer')
    ) {
      focusFirstError(['assignedReviewer']);
    } else if (firstMissing.includes('Date')) {
      focusFirstError(['sessionDateTime']);
    } else if (firstMissing.includes('Note')) {
      onOpenNoteComposer();
    } else if (firstMissing.includes('Role')) {
      focusFirstError(['confirmedRole']);
    } else {
      focusFirstError([
        'saveScheduleButton',
        'assignedReviewer',
        'sessionDateTime',
        'confirmedRole',
        'openRecruiterNotesButton',
      ]);
    }
  };

  return (
    <>
      {!canComplete && (
        <FormErrorSummary
          errorCount={missingDetails.length}
          title={`Required before completing Step ${stepNumber}:`}
          onJumpToFirstError={handleJumpToFirstError}
          actionLabel="Jump to missing field"
        >
          <ul className="mt-1 list-disc list-inside space-y-0.5 text-xs text-text">
            {missingDetails.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </FormErrorSummary>
      )}

      <div className="border-t border-border pt-3.5 space-y-3">
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <div className="text-[10px] font-semibold text-muted uppercase tracking-wider">
              Stage Outcome
            </div>
            {!isSessionScheduled && (
              <span className="text-[11px] text-muted font-medium">
                Requires scheduled session before completion
              </span>
            )}
          </div>

          <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2 [&>button]:w-full sm:[&>button]:w-auto">
            <Button
              type="button"
              size="sm"
              onClick={() =>
                onRequestComplete({
                  confirmedRole: stepNumber === 2 ? confirmedRole : undefined,
                  scheduledAt: scheduledAtLocal,
                  reviewerId,
                  reviewerName,
                  selectedReviewerUser,
                })
              }
              disabled={isPending || !canComplete}
              className="font-semibold"
            >
              <CheckCircle2 className="mr-1.5 h-4 w-4" />
              Complete Step {stepNumber}
            </Button>

            {isSessionScheduled && (stepNumber === 2 || stepNumber === 4 || stepNumber === 5) && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() =>
                  onRequestSchedule({
                    scheduledAt: scheduledAtLocal,
                    reviewerId,
                    reviewerName,
                    selectedReviewerUser,
                    actionKind: 'repeat_step',
                  })
                }
                disabled={isPending}
              >
                <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                {REPEAT_BUTTON_LABEL_MAP[stepNumber] ?? 'Needs Another Session'}
              </Button>
            )}

            {isSessionScheduled && stepNumber === 5 && (
              <Button
                type="button"
                variant="primaryOutline"
                size="sm"
                onClick={() =>
                  onRequestSchedule({
                    scheduledAt: '',
                    reviewerId: '',
                    reviewerName: '',
                    selectedReviewerUser: null,
                    actionKind: 'return_to_observation',
                  })
                }
                disabled={isPending}
              >
                <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                Needs Another Observation (Return to Step 4)
              </Button>
            )}

            {isSessionScheduled && stepNumber === 3 && (
              <Button
                type="button"
                variant="primaryOutline"
                size="sm"
                onClick={() =>
                  onRequestSchedule({
                    scheduledAt: '',
                    reviewerId: '',
                    reviewerName: '',
                    selectedReviewerUser: null,
                    actionKind: 'return_to_interview',
                  })
                }
                disabled={isPending}
              >
                <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                Needs Another Interview (Return to Step 2)
              </Button>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
