import { ClipboardCheck, ExternalLink } from 'lucide-react';

import { Badge, Button } from '@/components/ui';
import {
  type InterviewRecommendation,
  type InterviewTemplateConfig,
  type RecruitmentInterviewSheet,
  getInterviewChecklistSummary,
  resolveInterviewTemplate,
} from '@/lib/domain/recruitment';

const RECOMMENDATION_BADGE: Record<
  InterviewRecommendation,
  { label: string; variant: 'default' | 'accent' | 'destructive' }
> = {
  recommended: { label: 'Recommended', variant: 'default' },
  needs_follow_up: { label: 'Needs Follow-up', variant: 'accent' },
  not_recommended: { label: 'Not Recommended', variant: 'destructive' },
};

export interface InterviewSummaryCardProps {
  interviewSheets?: RecruitmentInterviewSheet[];
  interviewTemplate?: InterviewTemplateConfig | null;
  onOpenInterviewTab?: () => void;
}

export function InterviewSummaryCard({
  interviewSheets = [],
  interviewTemplate,
  onOpenInterviewTab,
}: InterviewSummaryCardProps) {
  const latestSheet = interviewSheets[0];
  const template = resolveInterviewTemplate(
    latestSheet?.status === 'submitted' && latestSheet.template_snapshot
      ? latestSheet.template_snapshot
      : interviewTemplate,
  );
  const summary = getInterviewChecklistSummary(latestSheet, template.checklist_items);

  let statusBadge: { label: string; variant: 'default' | 'accent' | 'secondary' } = {
    label: 'Not Started',
    variant: 'secondary',
  };
  if (latestSheet?.status === 'submitted') {
    statusBadge = { label: 'Submitted', variant: 'default' };
  } else if (latestSheet?.status === 'draft') {
    statusBadge = { label: 'Draft', variant: 'accent' };
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-background p-3.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="space-y-1 min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <ClipboardCheck className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
          <span className="text-xs font-semibold text-text">Interview Form</span>
          <Badge variant={statusBadge.variant}>{statusBadge.label}</Badge>
          {latestSheet?.recommendation && (
            <Badge variant={RECOMMENDATION_BADGE[latestSheet.recommendation].variant}>
              {RECOMMENDATION_BADGE[latestSheet.recommendation].label}
            </Badge>
          )}
        </div>

        <p className="text-xs text-muted">
          {latestSheet ? (
            <>
              Checklist: <span className="font-medium text-text">{summary.yesCount} Yes</span> /{' '}
              {summary.totalCount} items
              {latestSheet.interviewer_name
                ? ` · Interviewer: ${latestSheet.interviewer_name}`
                : ''}
            </>
          ) : (
            'No interview form recorded yet for this applicant.'
          )}
        </p>
      </div>

      {onOpenInterviewTab && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onOpenInterviewTab}
          className="w-full sm:w-auto shrink-0"
        >
          <ExternalLink className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
          {latestSheet ? 'Review Interview Form' : 'Open Interview Form'}
        </Button>
      )}
    </div>
  );
}
