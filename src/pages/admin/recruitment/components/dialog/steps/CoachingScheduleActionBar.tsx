import { CalendarX, Clock } from 'lucide-react';

import { Badge, Button } from '@/components/ui';
import type { RecruitmentPipelineTransaction, ReviewerUserItem } from '@/lib/domain/recruitment';
import { formatDateTime } from '@/lib/infrastructure';

import type { ScheduleActionKind } from '../ScheduleSessionConfirmDialog';

interface CoachingScheduleActionBarProps {
  latestStepTransaction: RecruitmentPipelineTransaction | undefined;
  isSessionScheduled: boolean;
  scheduledAtLocal: string;
  reviewerId: string;
  reviewerName: string;
  selectedReviewerUser: ReviewerUserItem | null;
  isPending: boolean;
  onRequestSchedule: (options: {
    scheduledAt: string;
    reviewerId: string;
    reviewerName: string;
    selectedReviewerUser: ReviewerUserItem | null;
    actionKind: ScheduleActionKind;
  }) => void;
  onRequestCancelSchedule?: () => void;
}

export function CoachingScheduleActionBar({
  latestStepTransaction,
  isSessionScheduled,
  scheduledAtLocal,
  reviewerId,
  reviewerName,
  selectedReviewerUser,
  isPending,
  onRequestSchedule,
  onRequestCancelSchedule,
}: CoachingScheduleActionBarProps) {
  return (
    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 rounded-xl border border-border/80 bg-surface p-3 text-xs">
      <div className="text-muted text-[11px] leading-relaxed">
        {latestStepTransaction?.scheduled_at ? (
          <span>
            Session scheduled for{' '}
            <strong className="text-text">
              {formatDateTime(latestStepTransaction.scheduled_at)}
            </strong>
            {latestStepTransaction.assigned_reviewer_name ? (
              <>
                {' '}
                with{' '}
                <strong className="text-text">
                  {latestStepTransaction.assigned_reviewer_name}
                </strong>
              </>
            ) : (
              <>
                {' '}
                (
                <Badge
                  variant="outline"
                  className="text-[10px] text-amber-700 border-amber-500/40 bg-amber-500/10"
                >
                  Unassigned (Assign on service day)
                </Badge>
                )
              </>
            )}
            . Pick a new Sunday date or coach above to reschedule.
          </span>
        ) : (
          <span>
            Select a Sunday date & time (coach optional) above, then click{' '}
            <strong className="text-text">Save Schedule</strong>. Sessions must be scheduled before
            completing this step.
          </span>
        )}
      </div>
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto shrink-0">
        {Boolean(latestStepTransaction?.scheduled_at && onRequestCancelSchedule) && (
          <Button
            id="cancelScheduleButton"
            type="button"
            variant="outline"
            size="sm"
            onClick={onRequestCancelSchedule}
            disabled={isPending}
            className="w-full sm:w-auto font-medium text-danger border-danger/30 hover:bg-danger/10 hover:border-danger/60 hover:text-danger"
          >
            <CalendarX className="mr-1.5 h-3.5 w-3.5" />
            Cancel Schedule
          </Button>
        )}
        <Button
          id="saveScheduleButton"
          type="button"
          variant={isSessionScheduled ? 'primaryOutline' : 'default'}
          size="sm"
          onClick={() =>
            onRequestSchedule({
              scheduledAt: scheduledAtLocal,
              reviewerId,
              reviewerName,
              selectedReviewerUser,
              actionKind: latestStepTransaction?.scheduled_at ? 'reschedule' : 'schedule',
            })
          }
          disabled={isPending || !scheduledAtLocal}
          className="w-full sm:w-auto font-medium"
        >
          <Clock className="mr-1.5 h-3.5 w-3.5" />
          {latestStepTransaction?.scheduled_at ? 'Update Schedule' : 'Save Schedule'}
        </Button>
      </div>
    </div>
  );
}
