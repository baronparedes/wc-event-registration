import { Clock, Printer, Send, UserCheck } from 'lucide-react';

import { Avatar, Badge, Button, Spinner } from '@/components/ui';
import { HUB_CALENDAR_TIMEZONE, type ScheduledRecruitmentEntry } from '@/lib/domain/hub-calendar';
import { RECRUITMENT_STEPS } from '@/lib/domain/recruitment';

type DateRecruitmentsSectionProps = {
  selectedRecruitments: ScheduledRecruitmentEntry[];
  onSelectRecruitment: (entry: ScheduledRecruitmentEntry) => void;
  canSendReminders?: boolean;
  isSendingReminders?: boolean;
  onSendReminders?: () => void;
  isPrintingAll?: boolean;
  onPrintAll?: () => void;
};

function getStepLabel(stepNumber: number): string {
  const step = RECRUITMENT_STEPS.find((s) => s.stepNumber === stepNumber);
  return step ? step.shortLabel : `Step ${stepNumber}`;
}

function formatManilaTime(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-US', {
    timeZone: HUB_CALENDAR_TIMEZONE,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

function getStatusBadgeProps(status: ScheduledRecruitmentEntry['status']): {
  label: string;
  variant: 'accent' | 'default' | 'outline';
} {
  if (status === 'completed') {
    return { label: 'Completed', variant: 'accent' };
  }
  if (status === 'in_progress') {
    return { label: 'In Progress', variant: 'default' };
  }
  return { label: 'Scheduled', variant: 'outline' };
}

export function DateRecruitmentsSection({
  selectedRecruitments,
  onSelectRecruitment,
  canSendReminders = false,
  isSendingReminders = false,
  onSendReminders,
  isPrintingAll = false,
  onPrintAll,
}: DateRecruitmentsSectionProps) {
  const hasUpcomingSessions = selectedRecruitments.some(
    (entry) => entry.status === 'scheduled' || entry.status === 'in_progress',
  );

  return (
    <div>
      <div className="mb-4 flex flex-col gap-3 border-b border-border pb-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="font-heading text-lg font-semibold text-text">Scheduled Recruitments</h3>
            {selectedRecruitments.length > 0 && (
              <Badge variant="outline" className="text-xs">
                {selectedRecruitments.length} session
                {selectedRecruitments.length === 1 ? '' : 's'}
              </Badge>
            )}
          </div>
          <p className="mt-0.5 text-xs text-muted">
            Recruitment interviews, orientations, observations, evaluations, and onboarding sessions
            on this day
          </p>
        </div>
        {selectedRecruitments.length > 0 &&
          (onPrintAll || (canSendReminders && hasUpcomingSessions && onSendReminders)) && (
            <div className="flex w-full flex-col items-stretch gap-2 sm:w-auto sm:flex-row sm:items-center sm:justify-end">
              {onPrintAll && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="w-full justify-center sm:w-auto"
                  disabled={isPrintingAll}
                  onClick={onPrintAll}
                >
                  {isPrintingAll ? (
                    <Spinner size="sm" className="mr-1.5" />
                  ) : (
                    <Printer className="mr-1.5 h-4 w-4" aria-hidden="true" />
                  )}
                  {isPrintingAll ? 'Preparing...' : 'Print All'}
                </Button>
              )}
              {canSendReminders && hasUpcomingSessions && onSendReminders && (
                <Button
                  type="button"
                  size="sm"
                  variant="primaryOutline"
                  className="w-full justify-center sm:w-auto"
                  disabled={isSendingReminders}
                  onClick={onSendReminders}
                >
                  <Send className="mr-1.5 h-4 w-4" aria-hidden="true" />
                  Send Reminders
                </Button>
              )}
            </div>
          )}
      </div>

      {selectedRecruitments.length === 0 ? (
        <p className="py-3 text-sm text-muted">No scheduled recruitment sessions on this date.</p>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {selectedRecruitments.map((entry) => {
            const stepLabel = getStepLabel(entry.stepNumber);
            const statusBadge = getStatusBadgeProps(entry.status);
            const timeLabel = formatManilaTime(entry.scheduledAt);
            const roleLabel = entry.confirmedRole ?? entry.desiredRole;

            return (
              <button
                type="button"
                key={entry.transactionId}
                onClick={() => onSelectRecruitment(entry)}
                className="flex w-full cursor-pointer items-start gap-3 rounded-xl border border-border p-3 text-left transition hover:border-primary/30 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
              >
                <Avatar
                  size="md"
                  name={entry.fullName}
                  avatarObjectKey={entry.avatarObjectKey}
                  className="mt-0.5 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="truncate text-sm font-semibold text-text">{entry.fullName}</p>
                    {entry.nickname && (
                      <span className="truncate text-xs text-muted">({entry.nickname})</span>
                    )}
                  </div>

                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <Badge variant="secondary" className="text-[11px]">
                      Step {entry.stepNumber}: {stepLabel}
                    </Badge>
                    <Badge variant={statusBadge.variant} className="text-[11px]">
                      {statusBadge.label}
                    </Badge>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                    {timeLabel && (
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        {timeLabel}
                      </span>
                    )}
                    <span className="truncate">{roleLabel}</span>
                  </div>

                  {entry.assignedReviewerName && (
                    <p className="mt-1 inline-flex items-center gap-1 truncate text-xs text-muted">
                      <UserCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">Reviewer: {entry.assignedReviewerName}</span>
                    </p>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
