import { ClipboardCheck, ExternalLink } from 'lucide-react';

import { Badge, Button } from '@/components/ui';
import {
  EVALUATION_RECOMMENDATION_META,
  type EvaluationTemplatesMap,
  type RecruitmentEvaluationSheet,
  getEvaluationTemplateForRole,
} from '@/lib/domain/recruitment';

export interface EvaluationSummaryCardProps {
  role: string;
  evaluationSheets?: RecruitmentEvaluationSheet[];
  evaluationTemplates?: EvaluationTemplatesMap | null;
  onOpenEvaluationTab?: () => void;
}

export function EvaluationSummaryCard({
  role,
  evaluationSheets = [],
  evaluationTemplates,
  onOpenEvaluationTab,
}: EvaluationSummaryCardProps) {
  const latestSheet = evaluationSheets[0];
  const template =
    latestSheet?.template_snapshot ?? getEvaluationTemplateForRole(role, evaluationTemplates);

  // Only render when this role has a configured evaluation template or an existing sheet
  if (!template && !latestSheet) {
    return null;
  }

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
          <span className="text-xs font-semibold text-text">Evaluation Form ({role})</span>
          <Badge variant={statusBadge.variant}>{statusBadge.label}</Badge>
          {latestSheet?.recommendation && (
            <Badge
              variant={EVALUATION_RECOMMENDATION_META[latestSheet.recommendation].badgeVariant}
            >
              {EVALUATION_RECOMMENDATION_META[latestSheet.recommendation].label}
            </Badge>
          )}
        </div>

        <p className="text-xs text-muted">
          {latestSheet ? (
            <>
              Rating:{' '}
              <span className="font-medium text-text">
                {latestSheet.computed_rating !== null
                  ? latestSheet.computed_rating.toFixed(2)
                  : '—'}
              </span>
              {latestSheet.total_score !== null && latestSheet.rated_items_count > 0
                ? ` (${latestSheet.total_score} ÷ ${latestSheet.rated_items_count} rated)`
                : ''}
              {latestSheet.evaluator_name ? ` · Evaluator: ${latestSheet.evaluator_name}` : ''}
            </>
          ) : (
            `No evaluation form recorded yet for this ${role} candidate.`
          )}
        </p>
      </div>

      {onOpenEvaluationTab && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onOpenEvaluationTab}
          className="w-full sm:w-auto shrink-0"
        >
          <ExternalLink className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
          {latestSheet ? 'Review Evaluation Form' : 'Open Evaluation Form'}
        </Button>
      )}
    </div>
  );
}
