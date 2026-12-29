import { AlertCircle, RotateCcw } from 'lucide-react';

import { Button } from '@/components/ui';
import type { RecruitmentApplication, ReviewerUserItem } from '@/lib/domain/recruitment';

import type { ScheduleActionKind } from '../ScheduleSessionConfirmDialog';
import { CompletedStepCard } from './CompletedStepCard';

interface CoachingStatusBannersProps {
  stepNumber: number;
  application: RecruitmentApplication;
  isCompletedStep: boolean;
  isDGroupEndorsed: boolean;
  isPending: boolean;
  onRequestSchedule: (options: {
    scheduledAt: string;
    reviewerId: string;
    reviewerName: string;
    selectedReviewerUser: ReviewerUserItem | null;
    actionKind: ScheduleActionKind;
  }) => void;
}

export function CoachingStatusBanners({
  stepNumber,
  application,
  isCompletedStep,
  isDGroupEndorsed,
  isPending,
  onRequestSchedule,
}: CoachingStatusBannersProps) {
  return (
    <>
      {isCompletedStep && (
        <div className="space-y-3">
          <CompletedStepCard stepNumber={stepNumber} />
          {stepNumber === 4 && application.current_step === 5 && (
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 rounded-xl border border-secondary/40 bg-secondary/10 p-3 text-xs">
              <div>
                <strong className="text-text font-semibold">
                  Return Candidate to Step 4 (Observation)
                </strong>
                <p className="text-muted text-[11px] mt-0.5">
                  Candidate is currently at Step 5. If they need another observation round, you can
                  return them to Step 4.
                </p>
              </div>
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
                className="shrink-0 font-medium"
              >
                <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                Return to Step 4
              </Button>
            </div>
          )}
          {stepNumber === 2 && application.current_step === 3 && (
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 rounded-xl border border-secondary/40 bg-secondary/10 p-3 text-xs">
              <div>
                <strong className="text-text font-semibold">
                  Return Candidate to Step 2 (Interview)
                </strong>
                <p className="text-muted text-[11px] mt-0.5">
                  Candidate is currently at Step 3. If they need another interview round, you can
                  return them to Step 2.
                </p>
              </div>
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
                className="shrink-0 font-medium"
              >
                <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                Return to Step 2
              </Button>
            </div>
          )}
        </div>
      )}

      {!isCompletedStep &&
        stepNumber >= 4 &&
        !isDGroupEndorsed &&
        application.application_type !== 'reactivation_orientation' && (
          <div className="space-y-1 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-text">
            <p className="flex items-center gap-1.5 font-semibold text-amber-700 dark:text-amber-300">
              <AlertCircle className="h-4 w-4 shrink-0" />
              DGroup Leader Endorsement Pending
            </p>
            <p className="text-[11px] text-muted">
              Pastoral / DGroup endorsement from{' '}
              <strong>{application.dgroup_info.leader_name}</strong> is required before observation.
              Scheduling and completing this stage is locked until endorsement is approved (or
              overridden in the DGroup Endorsement tab).
            </p>
          </div>
        )}
    </>
  );
}
