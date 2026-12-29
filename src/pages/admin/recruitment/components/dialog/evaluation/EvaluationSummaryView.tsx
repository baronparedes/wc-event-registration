import { useState } from 'react';

import { Calendar, ClipboardCheck, ExternalLink, MessageSquare, User } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

import { AlertBanner, Badge, Button, FormSelectField } from '@/components/ui';
import {
  EVALUATION_RECOMMENDATION_META,
  type EvaluationCriterionRatingValue,
  type EvaluationMetadataValue,
  type EvaluationTemplatesMap,
  type RecruitmentApplication,
  type RecruitmentEvaluationSheet,
  type RecruitmentPipelineTransaction,
  computeEvaluationScore,
  getEvaluationTemplateForRole,
  isEvaluationSectionVisible,
} from '@/lib/domain/recruitment';

function formatMetadataDisplayValue(val: EvaluationMetadataValue | undefined): string | null {
  if (val === null || val === undefined || val === '') return null;
  if (Array.isArray(val)) return val.length > 0 ? val.join(', ') : null;
  if (typeof val === 'boolean') return val ? 'Yes' : 'No';
  return String(val);
}

function formatManilaTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Manila',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

function getRatingBadgeVariant(
  rating: EvaluationCriterionRatingValue | undefined,
): 'default' | 'accent' | 'destructive' | 'outline' {
  if (rating === 4 || rating === 3) return 'default';
  if (rating === 2) return 'accent';
  if (rating === 1) return 'destructive';
  return 'outline';
}

function getEditButtonLabel(sheet: RecruitmentEvaluationSheet | undefined): string {
  if (!sheet) return 'Start Evaluation Form';
  return sheet.status === 'submitted' ? 'Edit Evaluation Form' : 'Continue Draft';
}

export interface EvaluationSummaryViewProps {
  application: RecruitmentApplication;
  transactions: RecruitmentPipelineTransaction[];
  evaluationSheets?: RecruitmentEvaluationSheet[];
  evaluationTemplates?: EvaluationTemplatesMap | null;
  canEdit?: boolean;
}

export function EvaluationSummaryView({
  application,
  transactions,
  evaluationSheets = [],
  evaluationTemplates,
  canEdit = false,
}: EvaluationSummaryViewProps) {
  const navigate = useNavigate();

  const step5Transactions = transactions
    .filter((t) => t.step_number === 5)
    .sort((a, b) => b.attempt_number - a.attempt_number);

  const latestStep5Attempt = step5Transactions[0]?.attempt_number ?? 1;
  const availableAttempts = Array.from(
    new Set([latestStep5Attempt, ...evaluationSheets.map((s) => s.attempt_number)]),
  ).sort((a, b) => b - a);

  const [selectedAttempt, setSelectedAttempt] = useState<number>(availableAttempts[0] ?? 1);

  const activeSheet = evaluationSheets.find((s) => s.attempt_number === selectedAttempt);
  const role = activeSheet?.role || application.confirmed_role || application.desired_role;
  const template =
    activeSheet?.template_snapshot ?? getEvaluationTemplateForRole(role, evaluationTemplates);

  const openEvaluationWizard = (attempt: number) => {
    navigate(`/recruitment/evaluation/${application.id}?attempt=${attempt}`);
  };

  if (!template && !activeSheet) {
    return (
      <div className="rounded-xl border border-border bg-background p-6 text-center">
        <ClipboardCheck className="mx-auto h-8 w-8 text-muted" />
        <h3 className="mt-2.5 text-sm font-semibold text-text">
          No Evaluation Template for {role}
        </h3>
        <p className="mt-1 text-xs text-muted">
          An evaluation form template has not been configured for <strong>{role}</strong> yet.
          Configure one under Admin Settings → Recruitment → Evaluation Forms.
        </p>
      </div>
    );
  }

  const scoreSummary = activeSheet
    ? computeEvaluationScore(
        template,
        activeSheet.criterion_ratings,
        activeSheet.metadata_responses,
      )
    : null;

  const isOverridden = Boolean(
    activeSheet?.recommendation &&
    activeSheet?.computed_recommendation &&
    activeSheet.recommendation !== activeSheet.computed_recommendation,
  );

  return (
    <div className="space-y-4">
      {/* Header Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-background p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold text-text">
              {template?.title ?? `Evaluation Report for ${role}`}
            </h3>
            <Badge variant="outline">{role}</Badge>
            {activeSheet ? (
              <Badge variant={activeSheet.status === 'submitted' ? 'default' : 'accent'}>
                {activeSheet.status === 'submitted' ? 'Submitted' : 'Draft'}
              </Badge>
            ) : (
              <Badge variant="secondary">Not Started</Badge>
            )}
          </div>
          <p className="text-xs text-muted">
            Step 5 · Attempt #{selectedAttempt}
            {activeSheet?.submitted_at
              ? ` · Submitted ${formatManilaTimestamp(activeSheet.submitted_at)}`
              : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {availableAttempts.length > 1 && (
            <div className="w-36">
              <FormSelectField
                value={String(selectedAttempt)}
                onChange={(val) => setSelectedAttempt(Number(val))}
                placeholder=""
                options={availableAttempts.map((attempt) => ({
                  value: String(attempt),
                  label: `Attempt #${attempt}`,
                }))}
                aria-label="Select evaluation attempt"
              />
            </div>
          )}

          {canEdit && template && (
            <Button
              type="button"
              size="sm"
              onClick={() => openEvaluationWizard(selectedAttempt)}
              className="w-full sm:w-auto"
            >
              <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
              {getEditButtonLabel(activeSheet)}
            </Button>
          )}
        </div>
      </div>

      {!activeSheet ? (
        <div className="rounded-xl border border-dashed border-border bg-background p-6 text-center">
          <p className="text-sm font-medium text-text">
            No evaluation recorded for Attempt #{selectedAttempt}.
          </p>
          <p className="mt-1 text-xs text-muted">
            {canEdit
              ? 'Click "Start Evaluation Form" above to score this candidate.'
              : 'Waiting for the assigned Step 5 evaluator to submit the evaluation form.'}
          </p>
        </div>
      ) : (
        <>
          {/* Score & Recommendation Summary */}
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-border bg-surface p-3.5">
              <div className="text-[11px] font-medium uppercase tracking-wide text-muted">
                Computed Rating
              </div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-2xl font-bold text-text">
                  {activeSheet.computed_rating !== null
                    ? activeSheet.computed_rating.toFixed(2)
                    : '—'}
                </span>
                <span className="text-xs text-muted">
                  {activeSheet.total_score !== null && activeSheet.rated_items_count > 0
                    ? `(${activeSheet.total_score} ÷ ${activeSheet.rated_items_count})`
                    : ''}
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-border bg-surface p-3.5">
              <div className="text-[11px] font-medium uppercase tracking-wide text-muted">
                Recommendation
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                {activeSheet.recommendation ? (
                  <Badge
                    variant={
                      EVALUATION_RECOMMENDATION_META[activeSheet.recommendation].badgeVariant
                    }
                  >
                    {EVALUATION_RECOMMENDATION_META[activeSheet.recommendation].label}
                  </Badge>
                ) : (
                  <span className="text-xs text-muted">Not selected</span>
                )}
                {isOverridden && (
                  <Badge variant="outline" className="text-[10px]">
                    Overridden
                  </Badge>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-border bg-surface p-3.5 space-y-1 text-xs">
              <div className="flex items-center gap-1.5 text-muted">
                <User className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate text-text font-medium">
                  {activeSheet.evaluator_name || 'Unknown Evaluator'}
                </span>
              </div>
              {activeSheet.evaluation_date && (
                <div className="flex items-center gap-1.5 text-muted">
                  <Calendar className="h-3.5 w-3.5 shrink-0" />
                  <span>{formatManilaTimestamp(activeSheet.evaluation_date)}</span>
                </div>
              )}
              {template?.metadata_fields
                .filter((f) => f.is_active)
                .map((field) => {
                  const formatted = formatMetadataDisplayValue(
                    activeSheet.metadata_responses?.[field.field_key],
                  );
                  if (!formatted) return null;
                  return (
                    <div key={field.field_key} className="text-muted">
                      {field.label}: <span className="font-medium text-text">{formatted}</span>
                    </div>
                  );
                })}
            </div>
          </div>

          {isOverridden && activeSheet.computed_recommendation && (
            <AlertBanner
              variant="info"
              title="Manual Recommendation Override"
              description={`Score band suggested ${EVALUATION_RECOMMENDATION_META[activeSheet.computed_recommendation].label}, overridden by evaluator to ${activeSheet.recommendation ? EVALUATION_RECOMMENDATION_META[activeSheet.recommendation].label : ''}.`}
            />
          )}

          {/* Section-by-Section Criteria Breakdown */}
          {template && (
            <div className="space-y-3">
              {template.sections
                .filter((s) => isEvaluationSectionVisible(s, activeSheet.metadata_responses))
                .sort((a, b) => a.display_order - b.display_order)
                .map((section) => {
                  const secStats = scoreSummary?.sectionSummaries[section.section_key];
                  return (
                    <div
                      key={section.section_key}
                      className="rounded-xl border border-border bg-surface p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2">
                        <h4 className="text-xs font-bold uppercase tracking-wide text-text">
                          {section.roman_numeral}. {section.title}
                        </h4>
                        {secStats && (
                          <span className="text-xs text-muted">
                            {secStats.average !== null
                              ? `Avg ${secStats.average.toFixed(2)}`
                              : 'No numeric ratings'}
                            {secStats.naCount > 0 ? ` · ${secStats.naCount} NA` : ''}
                          </span>
                        )}
                      </div>

                      <div className="mt-2 divide-y divide-border">
                        {section.items
                          .filter((i) => i.is_active)
                          .sort((a, b) => a.display_order - b.display_order)
                          .map((item, idx) => {
                            const rating = activeSheet.criterion_ratings?.[item.item_key];
                            return (
                              <div
                                key={item.item_key}
                                className="flex items-start justify-between gap-3 py-2 text-xs first:pt-0 last:pb-0"
                              >
                                <span className="text-text">
                                  <span className="mr-1.5 font-semibold text-muted">
                                    {idx + 1})
                                  </span>
                                  {item.label}
                                </span>
                                <Badge variant={getRatingBadgeVariant(rating)} className="shrink-0">
                                  {rating === null || rating === undefined ? '—' : String(rating)}
                                </Badge>
                              </div>
                            );
                          })}
                      </div>
                    </div>
                  );
                })}
            </div>
          )}

          {/* Comments & Suggestions */}
          {activeSheet.comments && (
            <div className="rounded-xl border border-border bg-surface p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-text">
                <MessageSquare className="h-3.5 w-3.5 text-primary" />
                Comments and Suggestions
              </div>
              <p className="mt-1.5 whitespace-pre-wrap text-xs text-muted">
                {activeSheet.comments}
              </p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
