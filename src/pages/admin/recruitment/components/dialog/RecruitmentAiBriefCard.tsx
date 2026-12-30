import { useState } from 'react';

import { AlertCircle, ChevronDown, ChevronUp, FileText, RefreshCw } from 'lucide-react';
import { twMerge } from 'tailwind-merge';

import { Badge, type BadgeVariant, Button } from '@/components/ui';
import { useRecruitmentBriefQuery } from '@/hooks/domain/recruitment/queries/useRecruitmentBriefQuery';
import type {
  DeploymentHandoffBrief,
  EvaluationPrepBrief,
  InterviewPrepBrief,
  ReadinessSignal,
  RecruitmentBriefMode,
} from '@/lib/domain/recruitment/aiBriefApi';

export interface RecruitmentAiBriefCardProps {
  applicationId: string;
  mode: RecruitmentBriefMode;
  defaultExpanded?: boolean;
  autoLoad?: boolean;
  className?: string;
}

const MODE_COPY: Record<
  RecruitmentBriefMode,
  { title: string; idleDescription: string; loadingMessage: string }
> = {
  interview_prep: {
    title: 'Interview Prep Brief',
    idleDescription:
      'Synthesizes applicant background, biblical survey gaps, endorsement notes, and suggested questions for the interview.',
    loadingMessage: 'Synthesizing interview prep brief with Hub AI...',
  },
  evaluation_prep: {
    title: 'Evaluation Prep Brief',
    idleDescription:
      'Synthesizes interview findings, prior step notes, strengths, and focus points to observe during evaluation.',
    loadingMessage: 'Synthesizing evaluation prep brief with Hub AI...',
  },
  deployment_handoff: {
    title: 'Deployment Handoff Brief',
    idleDescription:
      'Synthesizes role fit, evaluation outcomes, onboarding milestones, and post-deployment follow-up items.',
    loadingMessage: 'Synthesizing deployment handoff brief with Hub AI...',
  },
};

const READINESS_BADGE_MAP: Record<ReadinessSignal, { label: string; variant: BadgeVariant }> = {
  strong: { label: 'Strong Readiness', variant: 'default' },
  moderate: { label: 'Moderate Readiness', variant: 'accent' },
  needs_attention: { label: 'Needs Attention', variant: 'destructive' },
};

function BulletListSection({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;

  return (
    <div className="space-y-1.5">
      <h4 className="text-xs font-semibold uppercase tracking-wide text-muted">{title}</h4>
      <ul className="list-disc space-y-1 pl-4 text-sm text-text">
        {items.map((item, idx) => (
          <li key={`${title}-${idx}`}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

function InterviewPrepContent({ brief }: { brief: InterviewPrepBrief }) {
  return (
    <div className="space-y-4">
      <p className="text-sm leading-relaxed text-text">{brief.summary}</p>
      <BulletListSection title="Highlights" items={brief.highlights} />
      {brief.surveyGapsToClarify.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-muted">
            Survey Gaps to Clarify
          </h4>
          <div className="space-y-2">
            {brief.surveyGapsToClarify.map((gap, idx) => (
              <div
                key={`gap-${idx}`}
                className="rounded-md border border-border bg-surface-subtle p-2.5 text-sm"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-text">{gap.topic}</span>
                  <Badge variant="outline" className="px-2 py-0.5 text-[11px]">
                    {gap.questionRef}
                  </Badge>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-muted">{gap.guidance}</p>
              </div>
            ))}
          </div>
        </div>
      )}
      <BulletListSection title="Suggested Questions" items={brief.suggestedQuestions} />
      <BulletListSection title="Watchouts" items={brief.watchouts} />
    </div>
  );
}

function EvaluationPrepContent({ brief }: { brief: EvaluationPrepBrief }) {
  const readiness = READINESS_BADGE_MAP[brief.readinessSignal];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted">
          Readiness Signal:
        </span>
        <Badge variant={readiness.variant}>{readiness.label}</Badge>
      </div>
      <p className="text-sm leading-relaxed text-text">{brief.summary}</p>
      <BulletListSection title="Strengths" items={brief.strengths} />
      <BulletListSection title="Areas to Observe" items={brief.areasToObserve} />
      <BulletListSection title="Suggested Focus Points" items={brief.suggestedFocusPoints} />
    </div>
  );
}

function DeploymentHandoffContent({ brief }: { brief: DeploymentHandoffBrief }) {
  return (
    <div className="space-y-4">
      <p className="text-sm leading-relaxed text-text">{brief.summary}</p>
      <BulletListSection title="Role Fit Notes" items={brief.roleFitNotes} />
      <BulletListSection title="Onboarding Highlights" items={brief.onboardingHighlights} />
      <BulletListSection title="Follow-Up Items" items={brief.followUpItems} />
    </div>
  );
}

export function RecruitmentAiBriefCard({
  applicationId,
  mode,
  defaultExpanded = true,
  autoLoad = false,
  className,
}: RecruitmentAiBriefCardProps) {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);
  const { data, error, isFetching, isRefreshing, refetch, refreshBrief } = useRecruitmentBriefQuery(
    applicationId,
    mode,
    { autoLoad },
  );

  const brief = data?.brief ?? null;
  const isStale = Boolean(data?.isStale);
  const isBusy = isFetching || isRefreshing;
  const copy = MODE_COPY[mode];

  const handleGenerate = () => {
    setIsExpanded(true);
    void refetch();
  };

  const handleRefresh = () => {
    setIsExpanded(true);
    void refreshBrief();
  };

  return (
    <section
      className={twMerge('rounded-lg border border-border bg-surface text-text', className)}
      aria-label={copy.title}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">
          <FileText className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <h3 className="truncate text-sm font-semibold text-text">{copy.title}</h3>
          <Badge variant="outline" className="px-2 py-0.5 text-[11px]">
            Hub AI
          </Badge>
        </div>

        <div className="flex items-center gap-1.5">
          {brief && isStale && (
            <Badge variant="accent" className="px-2 py-0.5 text-[11px]">
              New updates available
            </Badge>
          )}
          {brief && (
            <Button
              variant="ghost"
              size="xs"
              onClick={handleRefresh}
              disabled={isBusy}
              aria-label="Refresh Hub AI Brief"
            >
              <RefreshCw
                className={twMerge('h-3.5 w-3.5', isBusy && 'animate-spin')}
                aria-hidden="true"
              />
              Refresh
            </Button>
          )}
          <Button
            variant="ghost"
            size="xs"
            onClick={() => setIsExpanded((prev) => !prev)}
            aria-expanded={isExpanded}
            aria-label={isExpanded ? 'Collapse Hub AI Brief' : 'Expand Hub AI Brief'}
          >
            {isExpanded ? (
              <ChevronUp className="h-4 w-4 text-muted" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4 text-muted" aria-hidden="true" />
            )}
          </Button>
        </div>
      </div>

      {isExpanded && (
        <div className="border-t border-border px-4 py-3">
          {isBusy && !brief && (
            <div
              className="flex items-center gap-2.5 rounded-md bg-surface-subtle px-3 py-3 text-sm text-muted"
              role="status"
            >
              <RefreshCw
                className="h-4 w-4 shrink-0 animate-spin text-primary"
                aria-hidden="true"
              />
              <span>{copy.loadingMessage}</span>
            </div>
          )}

          {error && !isBusy && (
            <div
              className="flex flex-col gap-3 rounded-md border border-border bg-surface-subtle p-3 sm:flex-row sm:items-center sm:justify-between"
              role="alert"
            >
              <div className="flex items-start gap-2 text-sm text-danger">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{error.message || 'Failed to generate Hub AI brief.'}</span>
              </div>
              <Button variant="outline" size="xs" onClick={brief ? handleRefresh : handleGenerate}>
                Retry
              </Button>
            </div>
          )}

          {!brief && !isBusy && !error && (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-muted">{copy.idleDescription}</p>
              <Button
                variant="primaryOutline"
                size="xs"
                onClick={handleGenerate}
                className="shrink-0"
              >
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                Generate with Hub AI
              </Button>
            </div>
          )}

          {brief && (
            <div className="space-y-4">
              {brief.mode === 'interview_prep' && <InterviewPrepContent brief={brief} />}
              {brief.mode === 'evaluation_prep' && <EvaluationPrepContent brief={brief} />}
              {brief.mode === 'deployment_handoff' && <DeploymentHandoffContent brief={brief} />}

              <p className="border-t border-border pt-2.5 text-xs text-muted">
                Hub AI-assisted summary — human review required
              </p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
