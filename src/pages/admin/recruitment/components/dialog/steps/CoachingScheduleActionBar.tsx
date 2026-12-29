import type { ReactNode } from 'react';

import { Calendar, CalendarX, Clock, User } from 'lucide-react';

import { Avatar, Badge, Button } from '@/components/ui';
import { useReviewerUserByIdQuery } from '@/hooks/domain/recruitment';
import type { RecruitmentPipelineTransaction, ReviewerUserItem } from '@/lib/domain/recruitment';
import { formatDateTime } from '@/lib/infrastructure';

import type { ScheduleActionKind } from '../ScheduleSessionConfirmDialog';

interface CoachingScheduleActionBarProps {
  latestStepTransaction: RecruitmentPipelineTransaction | undefined;
  isSessionScheduled: boolean;
  scheduledAtLocal: string;
  reviewerId: string;
  reviewerName: string;
  canManage: boolean;
  canSchedule?: boolean;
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

function renderAssignedReviewer(
  displayReviewerName: string,
  reviewerUser: ReviewerUserItem | null | undefined,
  hasSchedule: boolean,
): ReactNode {
  if (displayReviewerName) {
    return (
      <div className="flex items-center gap-2">
        <Avatar
          avatarObjectKey={reviewerUser?.avatar_object_key}
          name={displayReviewerName}
          size="xs"
          className="shrink-0 ring-1 ring-border"
        />
        <span className="truncate text-sm font-semibold text-text">{displayReviewerName}</span>
        {reviewerUser?.role && (
          <Badge variant="outline" className="shrink-0 px-1.5 py-0 text-[10px]">
            {reviewerUser.role}
          </Badge>
        )}
      </div>
    );
  }
  if (hasSchedule) {
    return (
      <Badge
        variant="outline"
        className="border-amber-500/40 bg-amber-500/10 text-[10px] text-amber-700 dark:text-amber-300"
      >
        Unassigned (Assign on service day)
      </Badge>
    );
  }
  return <p className="text-xs italic text-muted">Not assigned</p>;
}

export function CoachingScheduleActionBar({
  latestStepTransaction,
  isSessionScheduled,
  scheduledAtLocal,
  reviewerId,
  reviewerName,
  canManage,
  canSchedule = true,
  isPending,
  onRequestSchedule,
  onRequestCancelSchedule,
}: CoachingScheduleActionBarProps) {
  const { data: fetchedReviewerUser } = useReviewerUserByIdQuery(reviewerId || undefined);
  const reviewerUser = reviewerId ? (fetchedReviewerUser ?? null) : null;
  const displayReviewerName = reviewerUser?.name || reviewerUser?.full_name || reviewerName;
  const hasSchedule = Boolean(latestStepTransaction?.scheduled_at);

  return (
    <div className="space-y-3 rounded-xl border border-border/80 bg-surface p-3.5 text-xs">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {/* Session Date & Time */}
        <div className="space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-muted">
            <Calendar className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
            <span>Session Date &amp; Time</span>
          </div>
          {hasSchedule && latestStepTransaction?.scheduled_at ? (
            <p className="text-sm font-semibold text-text">
              {formatDateTime(latestStepTransaction.scheduled_at)}
            </p>
          ) : (
            <p className="text-xs italic text-muted">Not yet scheduled</p>
          )}
        </div>

        {/* Assigned Reviewer / Coach */}
        <div className="space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-muted">
            <User className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
            <span>Assigned To</span>
          </div>
          {renderAssignedReviewer(displayReviewerName, reviewerUser, hasSchedule)}
        </div>
      </div>

      {canManage && canSchedule && (
        <div className="flex flex-col items-stretch justify-between gap-2 border-t border-border/60 pt-3 sm:flex-row sm:items-center">
          <p className="text-[11px] leading-relaxed text-muted">
            {hasSchedule
              ? 'Update the session date or coach, or cancel this schedule.'
              : 'Schedule a Sunday session before completing this step.'}
          </p>
          <div className="flex w-full shrink-0 flex-col items-stretch gap-2 sm:w-auto sm:flex-row sm:items-center">
            {Boolean(hasSchedule && onRequestCancelSchedule) && (
              <Button
                id="cancelScheduleButton"
                type="button"
                variant="outline"
                size="sm"
                onClick={onRequestCancelSchedule}
                disabled={isPending}
                className="w-full border-danger/30 font-medium text-danger hover:border-danger/60 hover:bg-danger/10 hover:text-danger sm:w-auto"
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
                  reviewerName: displayReviewerName,
                  selectedReviewerUser: reviewerUser ?? null,
                  actionKind: hasSchedule ? 'reschedule' : 'schedule',
                })
              }
              disabled={isPending}
              className="w-full font-medium sm:w-auto"
            >
              <Clock className="mr-1.5 h-3.5 w-3.5" />
              {hasSchedule ? 'Update Schedule' : 'Schedule Session'}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
