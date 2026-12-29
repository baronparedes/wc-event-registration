import { useState } from 'react';

import { ArrowLeft, ArrowRight, CheckCircle2, ClipboardCheck, Info, RotateCcw } from 'lucide-react';

import {
  AlertBanner,
  Badge,
  Button,
  ButtonGroup,
  type ButtonGroupOption,
  Dialog,
  FormInputField,
  FormTextareaField,
  StepIndicator,
} from '@/components/ui';
import {
  EVALUATION_RECOMMENDATION_META,
  type EvaluationCriterionRatingValue,
  type EvaluationMetadataValue,
  type EvaluationRecommendation,
  type EvaluationTemplateConfig,
  computeEvaluationScore,
  isEvaluationSectionVisible,
} from '@/lib/domain/recruitment';

interface EvaluationFormPreviewDialogProps {
  isOpen: boolean;
  onClose: () => void;
  role: string;
  template: EvaluationTemplateConfig;
}

const PREVIEW_STEPS = ['Session & Guide', 'Criteria Rating', 'Recommendation'] as const;

const RATING_OPTIONS_BASE: ButtonGroupOption<'4' | '3' | '2' | '1'>[] = [
  { value: '4', label: '4' },
  { value: '3', label: '3' },
  { value: '2', label: '2' },
  { value: '1', label: '1' },
];

const RATING_OPTIONS_WITH_NA: ButtonGroupOption<'4' | '3' | '2' | '1' | 'NA'>[] = [
  { value: '4', label: '4' },
  { value: '3', label: '3' },
  { value: '2', label: '2' },
  { value: '1', label: '1' },
  { value: 'NA', label: 'NA' },
];

function buildDefaultPreviewMetadata(
  template: EvaluationTemplateConfig,
): Record<string, EvaluationMetadataValue> {
  const initial: Record<string, EvaluationMetadataValue> = {};
  for (const field of template.metadata_fields) {
    if (field.field_type === 'multi_select') {
      initial[field.field_key] = [...(field.default_values ?? [])];
    } else if (field.field_type === 'checkbox') {
      initial[field.field_key] = false;
    } else {
      initial[field.field_key] = '';
    }
  }
  return initial;
}

function parseRating(raw: string): EvaluationCriterionRatingValue {
  if (raw === 'NA') return 'NA';
  if (raw === '1' || raw === '2' || raw === '3' || raw === '4') {
    return Number(raw) as 1 | 2 | 3 | 4;
  }
  return null;
}

export function EvaluationFormPreviewDialog({
  isOpen,
  onClose,
  role,
  template,
}: EvaluationFormPreviewDialogProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [metadata, setMetadata] = useState<Record<string, EvaluationMetadataValue>>(() =>
    buildDefaultPreviewMetadata(template),
  );
  const [ratings, setRatings] = useState<Record<string, EvaluationCriterionRatingValue>>({});
  const [overrideRec, setOverrideRec] = useState<EvaluationRecommendation | null>(null);
  const [comments, setComments] = useState('');

  if (!isOpen) return null;

  const activeMetadataFields = template.metadata_fields
    .filter((f) => f.is_active)
    .sort((a, b) => a.display_order - b.display_order);

  const visibleSections = template.sections
    .filter((s) => isEvaluationSectionVisible(s, metadata))
    .sort((a, b) => a.display_order - b.display_order);

  const scoreSummary = computeEvaluationScore(template, ratings, metadata);
  const effectiveRecommendation = overrideRec ?? scoreSummary.computedRecommendation;

  const handleReset = () => {
    setStep(1);
    setMetadata(buildDefaultPreviewMetadata(template));
    setRatings({});
    setOverrideRec(null);
    setComments('');
  };

  const handleToggleMultiSelect = (fieldKey: string, option: string) => {
    setMetadata((prev) => {
      const current = Array.isArray(prev[fieldKey]) ? (prev[fieldKey] as string[]) : [];
      const next = current.includes(option)
        ? current.filter((item) => item !== option)
        : [...current, option];
      return { ...prev, [fieldKey]: next };
    });
  };

  return (
    <Dialog isOpen={isOpen} onClose={onClose} size="5xl">
      <Dialog.Header showCloseButton onClose={onClose}>
        <div className="flex flex-wrap items-center justify-between gap-2 pr-8">
          <div className="flex flex-wrap items-center gap-2">
            <Dialog.Title>{template.title}</Dialog.Title>
            <Badge variant="secondary">{role}</Badge>
            <Badge variant="outline">Interactive Preview</Badge>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="text-muted">Live Rating:</span>
            <Badge variant="default">
              {scoreSummary.computedRating !== null ? scoreSummary.computedRating.toFixed(2) : '—'}
            </Badge>
          </div>
        </div>
      </Dialog.Header>

      <Dialog.Body className="space-y-4">
        <AlertBanner
          variant="info"
          title="Preview Mode"
          description="Interact with positions, criteria ratings, and recommendations to test your live template edits. Nothing is saved."
        />

        <StepIndicator
          currentStep={step}
          totalSteps={PREVIEW_STEPS.length}
          labels={[...PREVIEW_STEPS]}
          categoryLabel="Preview steps"
          onStepClick={(next) => setStep(next as 1 | 2 | 3)}
        />

        {/* Step 1: Session Info & Guide */}
        {step === 1 && (
          <div className="space-y-4">
            {template.guidance_notes.length > 0 && (
              <div className="rounded-xl border border-border bg-background p-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-text">
                  <Info className="h-4 w-4 text-primary" />
                  To the Evaluator
                </div>
                <ul className="mt-2 list-inside list-disc space-y-1 text-xs text-muted">
                  {template.guidance_notes.map((note, idx) => (
                    <li key={idx}>{note}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <FormInputField
                label="Evaluator Name"
                value="Sample Evaluator"
                onChange={() => {}}
                disabled
              />
              <FormInputField
                label="Sharer / Applicant"
                value="Sample Applicant"
                onChange={() => {}}
                disabled
              />

              {activeMetadataFields.map((field) => {
                if (field.field_type === 'multi_select') {
                  const selected = Array.isArray(metadata[field.field_key])
                    ? (metadata[field.field_key] as string[])
                    : [];
                  return (
                    <div key={field.field_key} className="sm:col-span-2 space-y-2">
                      <div className="text-sm font-semibold text-text">
                        {field.label}
                        {field.is_required && <span className="ml-1 text-danger">*</span>}
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {(field.options ?? []).map((option) => {
                          const isChecked = selected.includes(option);
                          return (
                            <label
                              key={option}
                              className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm transition-colors ${
                                isChecked
                                  ? 'border-primary bg-primary/5 font-medium text-text'
                                  : 'border-border bg-background text-text hover:bg-surface-hover'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => handleToggleMultiSelect(field.field_key, option)}
                                className="h-4 w-4 rounded border-border accent-primary"
                              />
                              <span>{option}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                }

                if (field.field_type === 'checkbox') {
                  return (
                    <div key={field.field_key} className="sm:col-span-2">
                      <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-border bg-background px-3.5 py-3 text-sm text-text">
                        <input
                          type="checkbox"
                          checked={Boolean(metadata[field.field_key])}
                          onChange={(e) =>
                            setMetadata((prev) => ({
                              ...prev,
                              [field.field_key]: e.target.checked,
                            }))
                          }
                          className="h-4 w-4 rounded border-border accent-primary"
                        />
                        <span className="font-medium">{field.label}</span>
                      </label>
                    </div>
                  );
                }

                if (field.field_type === 'textarea') {
                  return (
                    <div key={field.field_key} className="sm:col-span-2">
                      <FormTextareaField
                        label={field.label}
                        placeholder={field.placeholder ?? ''}
                        rows={2}
                        textareaClassName="resize-none"
                        value={String(metadata[field.field_key] ?? '')}
                        onChange={(e) =>
                          setMetadata((prev) => ({
                            ...prev,
                            [field.field_key]: e.target.value,
                          }))
                        }
                      />
                    </div>
                  );
                }

                return (
                  <FormInputField
                    key={field.field_key}
                    label={field.label}
                    type={field.field_type === 'number' ? 'number' : 'text'}
                    placeholder={field.placeholder ?? ''}
                    value={String(metadata[field.field_key] ?? '')}
                    onChange={(e) =>
                      setMetadata((prev) => ({
                        ...prev,
                        [field.field_key]: e.target.value,
                      }))
                    }
                  />
                );
              })}
            </div>

            <div className="rounded-xl border border-border bg-background p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-text">
                <ClipboardCheck className="h-4 w-4 text-primary" />
                Rating Scale Guide
              </div>
              <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                {template.rating_scale.map((item) => (
                  <div
                    key={item.value}
                    className="flex items-start gap-2 rounded-lg border border-border bg-surface p-2.5"
                  >
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-primary/10 text-xs font-bold text-primary">
                      {item.value}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-text">{item.label}</div>
                      <p className="text-[11px] text-muted">{item.description}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Step 2: Criteria Rating */}
        {step === 2 && (
          <div className="max-h-[55vh] space-y-4 overflow-y-auto pr-1">
            {visibleSections.map((section) => {
              const items = section.items
                .filter((i) => i.is_active)
                .sort((a, b) => a.display_order - b.display_order);
              const stats = scoreSummary.sectionSummaries[section.section_key];

              return (
                <div
                  key={section.section_key}
                  className="rounded-xl border border-border bg-background p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-primary">
                        {section.roman_numeral}.
                      </span>
                      <h4 className="text-sm font-bold text-text">{section.title}</h4>
                      {section.allow_na && (
                        <Badge variant="outline" className="text-[10px]">
                          NA allowed
                        </Badge>
                      )}
                    </div>
                    {stats && (
                      <span className="text-xs text-muted">
                        {stats.ratedCount + stats.naCount}/{stats.activeCount} answered
                        {stats.average !== null ? ` · Avg ${stats.average.toFixed(2)}` : ''}
                      </span>
                    )}
                  </div>

                  <div className="mt-2.5 divide-y divide-border">
                    {items.map((item, idx) => {
                      const val = ratings[item.item_key];
                      const strVal = val === null || val === undefined ? '' : String(val);
                      return (
                        <div
                          key={item.item_key}
                          className="flex flex-col gap-2 py-2.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <p className="text-xs text-text sm:text-sm">
                            <span className="mr-1.5 font-semibold text-muted">{idx + 1})</span>
                            {item.label}
                          </p>
                          <div className="shrink-0">
                            {section.allow_na ? (
                              <ButtonGroup
                                options={RATING_OPTIONS_WITH_NA}
                                value={strVal as '4' | '3' | '2' | '1' | 'NA'}
                                onChange={(next) =>
                                  setRatings((prev) => ({
                                    ...prev,
                                    [item.item_key]: parseRating(next),
                                  }))
                                }
                                aria-label={item.label}
                              />
                            ) : (
                              <ButtonGroup
                                options={RATING_OPTIONS_BASE}
                                value={strVal as '4' | '3' | '2' | '1'}
                                onChange={(next) =>
                                  setRatings((prev) => ({
                                    ...prev,
                                    [item.item_key]: parseRating(next),
                                  }))
                                }
                                aria-label={item.label}
                              />
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Step 3: Score & Recommendation */}
        {step === 3 && (
          <div className="space-y-4">
            <div className="rounded-xl border border-border bg-background p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wide text-muted">
                    Computed Evaluation Rating
                  </div>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="text-2xl font-bold text-text">
                      {scoreSummary.computedRating !== null
                        ? scoreSummary.computedRating.toFixed(2)
                        : '—'}
                    </span>
                    <span className="text-xs text-muted">
                      {scoreSummary.totalScore !== null
                        ? `(Total ${scoreSummary.totalScore} ÷ ${scoreSummary.ratedItemsCount} rated)`
                        : 'Rate criteria in Step 2 to test live scoring'}
                    </span>
                  </div>
                </div>
                {scoreSummary.computedRecommendation && (
                  <Badge
                    variant={
                      EVALUATION_RECOMMENDATION_META[scoreSummary.computedRecommendation]
                        .badgeVariant
                    }
                  >
                    {EVALUATION_RECOMMENDATION_META[scoreSummary.computedRecommendation].label}
                  </Badge>
                )}
              </div>
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              {template.recommendation_bands.map((band) => {
                const isSelected = effectiveRecommendation === band.code;
                return (
                  <button
                    key={band.code}
                    type="button"
                    onClick={() => setOverrideRec(band.code)}
                    className={`flex items-center justify-between rounded-xl border p-3 text-left transition-colors ${
                      isSelected
                        ? 'border-primary bg-primary/5 ring-1 ring-primary'
                        : 'border-border bg-surface hover:bg-surface-hover'
                    }`}
                  >
                    <div>
                      <div className="text-sm font-semibold text-text">{band.label}</div>
                      <div className="text-xs text-muted">
                        {band.min_score.toFixed(2)} – {band.max_score.toFixed(2)}
                      </div>
                    </div>
                    {isSelected && <CheckCircle2 className="h-4 w-4 text-primary" />}
                  </button>
                );
              })}
            </div>

            <FormTextareaField
              label="Comments and Suggestions"
              placeholder="Preview comments..."
              rows={3}
              textareaClassName="resize-none"
              value={comments}
              onChange={(e) => setComments(e.target.value)}
            />
          </div>
        )}
      </Dialog.Body>

      <Dialog.Footer>
        <Button type="button" variant="outline" onClick={handleReset}>
          <RotateCcw className="mr-1.5 h-4 w-4" />
          Reset Preview
        </Button>
        {step > 1 && (
          <Button type="button" variant="outline" onClick={() => setStep((s) => (s - 1) as 1 | 2)}>
            <ArrowLeft className="mr-1.5 h-4 w-4" />
            Previous
          </Button>
        )}
        {step < 3 ? (
          <Button type="button" onClick={() => setStep((s) => (s + 1) as 2 | 3)}>
            Next
            <ArrowRight className="ml-1.5 h-4 w-4" />
          </Button>
        ) : (
          <Button type="button" onClick={onClose}>
            Done Previewing
          </Button>
        )}
      </Dialog.Footer>
    </Dialog>
  );
}
