import { useRef, useState } from 'react';

import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Info,
  RotateCcw,
  Save,
  Send,
  Sparkles,
} from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';

import {
  AlertBanner,
  Avatar,
  Badge,
  Button,
  ButtonGroup,
  type ButtonGroupOption,
  FormErrorSummary,
  FormInputField,
  FormTextareaField,
  Spinner,
  StepIndicator,
  WizardStep,
} from '@/components/ui';
import { ROUTE_PATHS } from '@/config/constants';
import { useAdminAuthQuery } from '@/hooks/domain/auth';
import {
  useAdminRecruitmentApplicationDetailQuery,
  useMyRecruitmentAssignmentDetailQuery,
  useRecruitmentSettingsQuery,
  useSaveRecruitmentEvaluationMutation,
} from '@/hooks/domain/recruitment';
import { useWizardStepScroll } from '@/hooks/utils';
import {
  EVALUATION_RECOMMENDATION_META,
  type EvaluationCriterionRatingValue,
  type EvaluationMetadataValue,
  type EvaluationRecommendation,
  type EvaluationTemplateConfig,
  type RecruitmentApplication,
  type RecruitmentEvaluationSheet,
  type RecruitmentPipelineTransaction,
  computeEvaluationScore,
  getEvaluationTemplateForRole,
  isEvaluationSectionVisible,
} from '@/lib/domain/recruitment';
import { localDateTimeToUTC8ISO, toDatetimeLocal } from '@/lib/infrastructure';
import { CoachingFeedbackDraftControl } from '@/pages/admin/recruitment/components/dialog/CoachingFeedbackDraftControl';
import { RecruitmentAiBriefCard } from '@/pages/admin/recruitment/components/dialog/RecruitmentAiBriefCard';

type FormMetadataValue = string | boolean | string[];

interface EvaluationFormValues {
  evaluator_name: string;
  evaluation_date: string;
  metadata_responses: Record<string, FormMetadataValue>;
  criterion_ratings: Record<string, EvaluationCriterionRatingValue>;
  recommendation: EvaluationRecommendation | '';
  recommendation_overridden: boolean;
  comments: string;
}

const WIZARD_STEPS = [
  {
    step: 1,
    title: 'Step 1: Session Info & Guide',
    shortTitle: 'Session & Guide',
    subtitle: 'Confirm evaluator details, session metadata, and review the 4-point rating scale.',
  },
  {
    step: 2,
    title: 'Step 2: Criteria Rating',
    shortTitle: 'Criteria Rating',
    subtitle: 'Rate each criterion from 4 (Excellent) to 1 (Unsatisfactory), or NA where allowed.',
  },
  {
    step: 3,
    title: 'Step 3: Score & Recommendation',
    shortTitle: 'Recommendation',
    subtitle: 'Review the computed rating, confirm your recommendation, and add suggestions.',
  },
] as const;

type WizardStepNumber = (typeof WIZARD_STEPS)[number]['step'];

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

function parseCriterionRatingValue(rawValue: string): EvaluationCriterionRatingValue {
  if (rawValue === 'NA') return 'NA';
  if (rawValue === '1' || rawValue === '2' || rawValue === '3' || rawValue === '4') {
    return Number(rawValue) as 1 | 2 | 3 | 4;
  }
  return null;
}

function getSheetStatusBadge(sheet: RecruitmentEvaluationSheet | undefined): {
  label: string;
  variant: 'default' | 'accent' | 'secondary';
} {
  if (sheet?.status === 'submitted') return { label: 'Submitted', variant: 'default' };
  if (sheet?.status === 'draft') return { label: 'Draft Saved', variant: 'accent' };
  return { label: 'Not Started', variant: 'secondary' };
}

function formatSectionAverageText(
  stats:
    | {
        average: number | null;
        ratedCount: number;
        activeCount: number;
        naCount: number;
      }
    | undefined,
): string {
  if (!stats) return 'Unrated';
  if (stats.average !== null) {
    return `${stats.average.toFixed(2)} (${stats.ratedCount}/${stats.activeCount})`;
  }
  if (stats.naCount > 0) return `All NA (${stats.naCount})`;
  return 'Unrated';
}

interface SubmitValidationError {
  step: WizardStepNumber;
  message: string;
}

function buildInitialValues(
  sheet: RecruitmentEvaluationSheet | undefined,
  template: EvaluationTemplateConfig,
  step5Tx: RecruitmentPipelineTransaction | undefined,
  fallbackEvaluatorName: string,
): EvaluationFormValues {
  const metadataResponses: Record<string, FormMetadataValue> = {};
  for (const field of template.metadata_fields) {
    const existing = sheet?.metadata_responses?.[field.field_key];
    if (field.field_type === 'multi_select') {
      metadataResponses[field.field_key] = Array.isArray(existing)
        ? existing.map(String)
        : [...(field.default_values ?? [])];
    } else if (field.field_type === 'checkbox') {
      metadataResponses[field.field_key] = Boolean(existing);
    } else {
      metadataResponses[field.field_key] =
        existing === null || existing === undefined ? '' : String(existing);
    }
  }

  const criterionRatings: Record<string, EvaluationCriterionRatingValue> = {};
  for (const section of template.sections) {
    for (const item of section.items) {
      criterionRatings[item.item_key] = sheet?.criterion_ratings?.[item.item_key] ?? null;
    }
  }

  const defaultDateSource =
    sheet?.evaluation_date ??
    step5Tx?.completed_at ??
    step5Tx?.scheduled_at ??
    new Date().toISOString();

  const isOverridden = Boolean(
    sheet?.recommendation &&
    sheet?.computed_recommendation &&
    sheet.recommendation !== sheet.computed_recommendation,
  );

  return {
    evaluator_name:
      sheet?.evaluator_name || step5Tx?.assigned_reviewer_name || fallbackEvaluatorName || '',
    evaluation_date: toDatetimeLocal(defaultDateSource),
    metadata_responses: metadataResponses,
    criterion_ratings: criterionRatings,
    recommendation: sheet?.recommendation ?? '',
    recommendation_overridden: isOverridden,
    comments: sheet?.comments ?? '',
  };
}

interface EvaluationWizardFormProps {
  application: RecruitmentApplication;
  role: string;
  template: EvaluationTemplateConfig;
  attemptNumber: number;
  existingSheet: RecruitmentEvaluationSheet | undefined;
  step5Tx: RecruitmentPipelineTransaction | undefined;
  fallbackEvaluatorName: string;
  isReadOnly: boolean;
  readOnlyReason: string | null;
  backPath: string;
}

function EvaluationWizardForm({
  application,
  role,
  template,
  attemptNumber,
  existingSheet,
  step5Tx,
  fallbackEvaluatorName,
  isReadOnly,
  readOnlyReason,
  backPath,
}: EvaluationWizardFormProps) {
  const navigate = useNavigate();
  const saveMutation = useSaveRecruitmentEvaluationMutation();
  const [currentStep, setCurrentStep] = useState<WizardStepNumber>(1);
  const [submitErrors, setSubmitErrors] = useState<SubmitValidationError[]>([]);
  const stepCardRef = useRef<HTMLDivElement | null>(null);
  useWizardStepScroll(currentStep, [stepCardRef, stepCardRef, stepCardRef]);

  const form = useForm<EvaluationFormValues>({
    defaultValues: buildInitialValues(existingSheet, template, step5Tx, fallbackEvaluatorName),
  });

  const { register, control, setValue, getValues } = form;

  const metadataResponses = useWatch({ control, name: 'metadata_responses' });
  const criterionRatings = useWatch({ control, name: 'criterion_ratings' });
  const recommendation = useWatch({ control, name: 'recommendation' });
  const recommendationOverridden = useWatch({ control, name: 'recommendation_overridden' });

  const scoreSummary = computeEvaluationScore(template, criterionRatings ?? {}, metadataResponses);
  const activeSections = template.sections
    .filter((section) => isEvaluationSectionVisible(section, metadataResponses))
    .sort((a, b) => a.display_order - b.display_order);
  const activeMetadataFields = template.metadata_fields
    .filter((field) => field.is_active)
    .sort((a, b) => a.display_order - b.display_order);

  // Derive effective recommendation: auto-follow computed band unless evaluator explicitly overrode it
  const effectiveRecommendation: EvaluationRecommendation | '' =
    recommendationOverridden && recommendation
      ? recommendation
      : (scoreSummary.computedRecommendation ?? recommendation ?? '');

  const isRecommendationOverridden = Boolean(
    effectiveRecommendation &&
    scoreSummary.computedRecommendation &&
    effectiveRecommendation !== scoreSummary.computedRecommendation,
  );

  const goToStep = (next: WizardStepNumber) => {
    setCurrentStep(next);
  };

  const handleCriterionChange = (itemKey: string, rawValue: string) => {
    const nextValue = parseCriterionRatingValue(rawValue);

    setValue(`criterion_ratings.${itemKey}`, nextValue, { shouldDirty: true });

    if (!getValues('recommendation_overridden')) {
      const updatedRatings = {
        ...getValues('criterion_ratings'),
        [itemKey]: nextValue,
      };
      const updatedSummary = computeEvaluationScore(
        template,
        updatedRatings,
        getValues('metadata_responses'),
      );
      if (updatedSummary.computedRecommendation) {
        setValue('recommendation', updatedSummary.computedRecommendation, { shouldDirty: true });
      }
    }
  };

  const handleToggleMultiSelectOption = (fieldKey: string, option: string) => {
    const current = getValues(`metadata_responses.${fieldKey}`);
    const list = Array.isArray(current) ? current : [];
    const next = list.includes(option) ? list.filter((item) => item !== option) : [...list, option];
    setValue(`metadata_responses.${fieldKey}`, next, { shouldDirty: true });
  };

  const handleToggleCheckboxMetadata = (fieldKey: string, checked: boolean) => {
    setValue(`metadata_responses.${fieldKey}`, checked, { shouldDirty: true });
  };

  const handleSelectRecommendation = (code: EvaluationRecommendation) => {
    setValue('recommendation', code, { shouldDirty: true });
    setValue(
      'recommendation_overridden',
      Boolean(scoreSummary.computedRecommendation && code !== scoreSummary.computedRecommendation),
      { shouldDirty: true },
    );
  };

  const handleResetRecommendationToComputed = () => {
    if (scoreSummary.computedRecommendation) {
      setValue('recommendation', scoreSummary.computedRecommendation, { shouldDirty: true });
      setValue('recommendation_overridden', false, { shouldDirty: true });
    }
  };

  const buildMetadataPayload = (
    rawMetadata: Record<string, FormMetadataValue>,
  ): Record<string, EvaluationMetadataValue> => {
    const payload: Record<string, EvaluationMetadataValue> = {};
    for (const field of activeMetadataFields) {
      const raw = rawMetadata[field.field_key];
      if (field.field_type === 'multi_select') {
        payload[field.field_key] = Array.isArray(raw) ? raw : [];
      } else if (field.field_type === 'checkbox') {
        payload[field.field_key] = Boolean(raw);
      } else {
        const text = typeof raw === 'string' ? raw.trim() : '';
        if (!text) {
          payload[field.field_key] = null;
        } else if (field.field_type === 'number') {
          const parsed = Number(text);
          payload[field.field_key] = Number.isFinite(parsed) ? parsed : text;
        } else {
          payload[field.field_key] = text;
        }
      }
    }
    return payload;
  };

  const validateForSubmit = (values: EvaluationFormValues): SubmitValidationError[] => {
    const errors: SubmitValidationError[] = [];
    if (!values.evaluator_name.trim()) {
      errors.push({ step: 1, message: 'Evaluator Name is required.' });
    }
    if (!values.evaluation_date.trim()) {
      errors.push({ step: 1, message: 'Evaluation Date & Time is required.' });
    }
    for (const field of activeMetadataFields) {
      if (!field.is_required) continue;
      const val = values.metadata_responses[field.field_key];
      if (field.field_type === 'multi_select') {
        if (!Array.isArray(val) || val.length === 0) {
          errors.push({ step: 1, message: `Please select at least one ${field.label}.` });
        }
      } else if (field.field_type === 'checkbox') {
        if (!val) {
          errors.push({ step: 1, message: `${field.label} is required.` });
        }
      } else if (typeof val !== 'string' || !val.trim()) {
        errors.push({ step: 1, message: `${field.label} is required.` });
      }
    }

    const latestScore = computeEvaluationScore(
      template,
      values.criterion_ratings,
      values.metadata_responses,
    );
    if (latestScore.unansweredItemsCount > 0) {
      errors.push({
        step: 2,
        message: `Please rate all ${latestScore.totalActiveItemsCount} criteria (${latestScore.unansweredItemsCount} remaining).`,
      });
    }

    const finalRecommendation =
      values.recommendation_overridden && values.recommendation
        ? values.recommendation
        : (latestScore.computedRecommendation ?? values.recommendation);

    if (!finalRecommendation) {
      errors.push({ step: 3, message: 'Please select a Recommendation (P / RE / RT / TA).' });
    }

    return errors;
  };

  const handleSave = (mode: 'draft' | 'submit') => {
    const values = getValues();
    if (mode === 'submit') {
      const validationErrors = validateForSubmit(values);
      if (validationErrors.length > 0) {
        setSubmitErrors(validationErrors);
        const firstStep = validationErrors[0].step;
        if (firstStep !== currentStep) {
          goToStep(firstStep);
        }
        return;
      }
    }

    setSubmitErrors([]);

    const latestScore = computeEvaluationScore(
      template,
      values.criterion_ratings,
      values.metadata_responses,
    );
    const finalRecommendation: EvaluationRecommendation | null =
      values.recommendation_overridden && values.recommendation
        ? values.recommendation
        : (latestScore.computedRecommendation ??
          (values.recommendation ? values.recommendation : null));

    const evaluationDateIso = values.evaluation_date.trim()
      ? localDateTimeToUTC8ISO(values.evaluation_date.trim())
      : null;

    saveMutation.mutate(
      {
        application_id: application.id,
        attempt_number: attemptNumber,
        role,
        mode,
        evaluator_name: values.evaluator_name.trim(),
        evaluation_date: evaluationDateIso,
        metadata_responses: buildMetadataPayload(values.metadata_responses),
        criterion_ratings: values.criterion_ratings,
        recommendation: finalRecommendation,
        comments: values.comments.trim() || null,
      },
      {
        onSuccess: () => {
          toast.success(
            mode === 'submit'
              ? 'Evaluation form submitted successfully.'
              : 'Evaluation draft saved.',
          );
          if (mode === 'submit') {
            navigate(backPath);
          }
        },
        onError: (err) => {
          toast.error(err instanceof Error ? err.message : 'Failed to save evaluation form');
        },
      },
    );
  };

  const currentStepMeta = WIZARD_STEPS[currentStep - 1];
  const sheetStatusBadge = getSheetStatusBadge(existingSheet);

  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-6 sm:px-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => navigate(backPath)}
          className="gap-1.5"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </Button>

        <div className="flex items-center gap-2">
          <Badge variant="outline">Step 5 · Attempt #{attemptNumber}</Badge>
          <Badge variant={sheetStatusBadge.variant}>{sheetStatusBadge.label}</Badge>
        </div>
      </div>

      {/* Applicant & Form Header Card */}
      <div className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <Avatar
              avatarObjectKey={application.avatar_object_key}
              name={application.full_name}
              size="lg"
              className="shrink-0"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg font-bold text-text sm:text-xl">{template.title}</h1>
                <Badge variant="secondary">{role}</Badge>
              </div>
              <p className="mt-0.5 text-sm text-muted">
                Sharer: <span className="font-medium text-text">{application.full_name}</span>
                {application.nickname ? ` (${application.nickname})` : ''}
              </p>
            </div>
          </div>

          {/* Live Score Pill */}
          <div className="rounded-xl border border-border bg-background px-3.5 py-2 text-right">
            <div className="text-[11px] font-medium uppercase tracking-wide text-muted">
              Live Rating
            </div>
            <div className="mt-0.5 flex items-baseline justify-end gap-1.5">
              <span className="text-lg font-bold text-text">
                {scoreSummary.computedRating !== null
                  ? scoreSummary.computedRating.toFixed(2)
                  : '—'}
              </span>
              <span className="text-xs text-muted">
                ({scoreSummary.ratedItemsCount}/{scoreSummary.totalActiveItemsCount} rated
                {scoreSummary.naItemsCount > 0 ? `, ${scoreSummary.naItemsCount} NA` : ''})
              </span>
            </div>
          </div>
        </div>
      </div>

      {isReadOnly && readOnlyReason && (
        <AlertBanner variant="info" title="View-Only Mode" description={readOnlyReason} />
      )}

      {submitErrors.length > 0 && (
        <FormErrorSummary
          errorCount={submitErrors.length}
          title="Please complete the required fields before submitting:"
          onJumpToFirstError={() => goToStep(submitErrors[0].step)}
          actionLabel={`Go to Step ${submitErrors[0].step}`}
        >
          <ul className="mt-1 list-inside list-disc space-y-0.5 text-xs text-text">
            {submitErrors.map((err) => (
              <li key={`${err.step}-${err.message}`}>{err.message}</li>
            ))}
          </ul>
        </FormErrorSummary>
      )}

      {/* Hub AI Evaluation Prep Brief */}
      <RecruitmentAiBriefCard
        applicationId={application.id}
        mode="evaluation_prep"
        defaultExpanded
        autoLoad
      />

      {/* Stepper */}
      <div ref={stepCardRef} className="rounded-2xl border border-border bg-surface p-4 sm:p-6">
        <StepIndicator
          currentStep={currentStep}
          totalSteps={WIZARD_STEPS.length}
          labels={WIZARD_STEPS.map((s) => s.shortTitle)}
          categoryLabel="Evaluation steps"
          onStepClick={(step) => goToStep(step as WizardStepNumber)}
        />

        <div className="mt-5 border-t border-border pt-5">
          {/* STEP 1: Session Info & Guide */}
          {currentStep === 1 && (
            <WizardStep title={currentStepMeta.title} subtitle={currentStepMeta.subtitle}>
              <div className="space-y-5">
                {template.guidance_notes.length > 0 && (
                  <div className="rounded-xl border border-border bg-background p-4">
                    <div className="flex items-center gap-2 text-sm font-semibold text-text">
                      <Info className="h-4 w-4 text-primary" />
                      To the Evaluator
                    </div>
                    <ul className="mt-2 list-inside list-disc space-y-1.5 text-xs text-muted sm:text-sm">
                      {template.guidance_notes.map((note, idx) => (
                        <li key={idx}>{note}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="grid gap-4 sm:grid-cols-2">
                  <FormInputField
                    label="Evaluator Name"
                    placeholder="Enter evaluator's full name"
                    required
                    disabled={isReadOnly}
                    registration={register('evaluator_name')}
                  />
                  <FormInputField
                    label="Evaluation Date & Time"
                    type="datetime-local"
                    required
                    disabled={isReadOnly}
                    registration={register('evaluation_date')}
                  />
                  {activeMetadataFields.map((field) => {
                    if (field.field_type === 'multi_select') {
                      const rawSelected = metadataResponses?.[field.field_key];
                      const selectedOptions = Array.isArray(rawSelected) ? rawSelected : [];
                      return (
                        <div key={field.field_key} className="sm:col-span-2 space-y-2">
                          <div className="text-sm font-semibold text-text">
                            {field.label}
                            {field.is_required && <span className="ml-1 text-danger">*</span>}
                          </div>
                          <div className="grid gap-2 sm:grid-cols-2">
                            {(field.options ?? []).map((option) => {
                              const isChecked = selectedOptions.includes(option);
                              return (
                                <label
                                  key={option}
                                  className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm transition-colors ${
                                    isChecked
                                      ? 'border-primary bg-primary/5 text-text font-medium'
                                      : 'border-border bg-background text-text hover:bg-surface-hover'
                                  } ${isReadOnly ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'}`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={isChecked}
                                    disabled={isReadOnly}
                                    onChange={() =>
                                      handleToggleMultiSelectOption(field.field_key, option)
                                    }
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
                      const isChecked = Boolean(metadataResponses?.[field.field_key]);
                      return (
                        <div key={field.field_key} className="sm:col-span-2">
                          <label
                            className={`flex items-center gap-2.5 rounded-xl border border-border bg-background px-3.5 py-3 text-sm text-text ${
                              isReadOnly ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              disabled={isReadOnly}
                              onChange={(e) =>
                                handleToggleCheckboxMetadata(field.field_key, e.target.checked)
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
                            required={field.is_required}
                            disabled={isReadOnly}
                            rows={2}
                            registration={register(`metadata_responses.${field.field_key}`)}
                          />
                        </div>
                      );
                    }
                    return (
                      <FormInputField
                        key={field.field_key}
                        label={field.label}
                        type={field.field_type === 'number' ? 'number' : 'text'}
                        min={field.field_type === 'number' ? 0 : undefined}
                        placeholder={field.placeholder ?? ''}
                        required={field.is_required}
                        disabled={isReadOnly}
                        registration={register(`metadata_responses.${field.field_key}`)}
                      />
                    );
                  })}
                </div>

                {/* Rating Scale Legend */}
                <div className="rounded-xl border border-border bg-background p-4">
                  <div className="flex items-center gap-2 text-sm font-semibold text-text">
                    <ClipboardCheck className="h-4 w-4 text-primary" />
                    Rating Scale Guide
                  </div>
                  <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                    {template.rating_scale.map((item) => (
                      <div
                        key={item.value}
                        className="flex items-start gap-2.5 rounded-lg border border-border bg-surface p-2.5"
                      >
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-primary/10 text-xs font-bold text-primary">
                          {item.value}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-text">{item.label}</div>
                          <p className="mt-0.5 text-[11px] leading-snug text-muted">
                            {item.description}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </WizardStep>
          )}

          {/* STEP 2: Criteria Rating */}
          {currentStep === 2 && (
            <WizardStep title={currentStepMeta.title} subtitle={currentStepMeta.subtitle}>
              <div className="space-y-5">
                {/* Compact Legend Reminder */}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border border-border bg-background px-3.5 py-2.5 text-xs text-muted">
                  {template.rating_scale.map((item) => (
                    <span key={item.value}>
                      <strong className="text-text">{item.value}</strong> – {item.label}
                    </span>
                  ))}
                  <span className="ml-auto font-medium text-text">
                    {scoreSummary.totalActiveItemsCount - scoreSummary.unansweredItemsCount}/
                    {scoreSummary.totalActiveItemsCount} answered
                  </span>
                </div>

                {activeSections.map((section) => {
                  const sectionItems = section.items
                    .filter((item) => item.is_active)
                    .sort((a, b) => a.display_order - b.display_order);
                  const secStats = scoreSummary.sectionSummaries[section.section_key];

                  return (
                    <div
                      key={section.section_key}
                      className="rounded-xl border border-border bg-background p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2.5">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-primary">
                            {section.roman_numeral}.
                          </span>
                          <h3 className="text-sm font-bold text-text">{section.title}</h3>
                          {section.allow_na && (
                            <Badge variant="outline" className="text-[11px]">
                              NA allowed
                            </Badge>
                          )}
                        </div>
                        <span className="text-xs text-muted">
                          {secStats
                            ? `${secStats.ratedCount + secStats.naCount}/${secStats.activeCount} answered${
                                secStats.average !== null
                                  ? ` · Avg ${secStats.average.toFixed(2)}`
                                  : ''
                              }`
                            : ''}
                        </span>
                      </div>

                      <div className="mt-3 divide-y divide-border">
                        {sectionItems.map((item, idx) => {
                          const currentVal = criterionRatings?.[item.item_key] ?? null;
                          const stringVal =
                            currentVal === null || currentVal === undefined
                              ? ''
                              : String(currentVal);

                          return (
                            <div
                              key={item.item_key}
                              className="flex flex-col gap-2.5 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                            >
                              <div className="min-w-0 flex-1 pr-2">
                                <p className="text-sm text-text">
                                  <span className="mr-1.5 font-semibold text-muted">
                                    {idx + 1})
                                  </span>
                                  {item.label}
                                </p>
                                {item.help_text && (
                                  <p className="mt-0.5 text-xs text-muted">{item.help_text}</p>
                                )}
                              </div>

                              <div className="shrink-0">
                                {section.allow_na ? (
                                  <ButtonGroup
                                    options={RATING_OPTIONS_WITH_NA}
                                    value={stringVal as '4' | '3' | '2' | '1' | 'NA'}
                                    onChange={(val) => handleCriterionChange(item.item_key, val)}
                                    disabled={isReadOnly}
                                    aria-label={item.label}
                                  />
                                ) : (
                                  <ButtonGroup
                                    options={RATING_OPTIONS_BASE}
                                    value={stringVal as '4' | '3' | '2' | '1'}
                                    onChange={(val) => handleCriterionChange(item.item_key, val)}
                                    disabled={isReadOnly}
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
            </WizardStep>
          )}

          {/* STEP 3: Score, Recommendation & Comments */}
          {currentStep === 3 && (
            <WizardStep title={currentStepMeta.title} subtitle={currentStepMeta.subtitle}>
              <div className="space-y-5">
                {/* Score Summary Card */}
                <div className="rounded-xl border border-border bg-background p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="text-xs font-semibold uppercase tracking-wide text-muted">
                        Computed Evaluation Rating
                      </div>
                      <div className="mt-1 flex items-baseline gap-2.5">
                        <span className="text-3xl font-bold text-text">
                          {scoreSummary.computedRating !== null
                            ? scoreSummary.computedRating.toFixed(2)
                            : '—'}
                        </span>
                        <span className="text-xs text-muted">
                          {scoreSummary.totalScore !== null
                            ? `(Total ${scoreSummary.totalScore} ÷ ${scoreSummary.ratedItemsCount} rated${
                                scoreSummary.naItemsCount > 0
                                  ? `, ${scoreSummary.naItemsCount} NA excluded`
                                  : ''
                              })`
                            : 'No criteria rated yet'}
                        </span>
                      </div>
                    </div>

                    {scoreSummary.computedRecommendation && (
                      <div className="text-left sm:text-right">
                        <div className="text-xs text-muted">Suggested by Score Band</div>
                        <Badge
                          variant={
                            EVALUATION_RECOMMENDATION_META[scoreSummary.computedRecommendation]
                              .badgeVariant
                          }
                          className="mt-1"
                        >
                          {
                            EVALUATION_RECOMMENDATION_META[scoreSummary.computedRecommendation]
                              .label
                          }
                        </Badge>
                      </div>
                    )}
                  </div>

                  {/* Section Breakdown */}
                  <div className="mt-4 grid gap-2 border-t border-border pt-3.5 sm:grid-cols-2">
                    {activeSections.map((section) => {
                      const stats = scoreSummary.sectionSummaries[section.section_key];
                      return (
                        <div
                          key={section.section_key}
                          className="flex items-center justify-between rounded-lg border border-border bg-surface px-3 py-2 text-xs"
                        >
                          <span className="font-medium text-text">
                            {section.roman_numeral}. {section.title}
                          </span>
                          <span className="font-semibold text-primary">
                            {formatSectionAverageText(stats)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Recommendation Picker */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-text">
                        Recommendation <span className="text-danger">*</span>
                      </h3>
                      <p className="text-xs text-muted">
                        Auto-selected from the computed rating band; you may override if needed.
                      </p>
                    </div>
                    {isRecommendationOverridden && !isReadOnly && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleResetRecommendationToComputed}
                        className="gap-1.5 text-xs"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Reset to Computed Band
                      </Button>
                    )}
                  </div>

                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {template.recommendation_bands.map((band) => {
                      const isSelected = effectiveRecommendation === band.code;
                      const isComputed = scoreSummary.computedRecommendation === band.code;
                      return (
                        <button
                          key={band.code}
                          type="button"
                          disabled={isReadOnly}
                          onClick={() => handleSelectRecommendation(band.code)}
                          className={`flex items-center justify-between rounded-xl border p-3.5 text-left transition-colors ${
                            isSelected
                              ? 'border-primary bg-primary/5 ring-1 ring-primary'
                              : 'border-border bg-surface hover:bg-surface-hover'
                          } ${isReadOnly ? 'cursor-not-allowed opacity-70' : ''}`}
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-semibold text-text">{band.label}</span>
                              {isComputed && (
                                <Badge variant="outline" className="text-[10px]">
                                  Score Match
                                </Badge>
                              )}
                            </div>
                            <div className="mt-0.5 text-xs text-muted">
                              Rating Scale: {band.min_score.toFixed(2)} –{' '}
                              {band.max_score.toFixed(2)}
                            </div>
                          </div>
                          {isSelected && <CheckCircle2 className="h-5 w-5 shrink-0 text-primary" />}
                        </button>
                      );
                    })}
                  </div>

                  {isRecommendationOverridden && (
                    <AlertBanner
                      variant="warning"
                      title="Manual Recommendation Override"
                      description={`Your selected recommendation differs from the computed score band (${
                        scoreSummary.computedRecommendation
                          ? EVALUATION_RECOMMENDATION_META[scoreSummary.computedRecommendation]
                              .label
                          : ''
                      }). Consider noting your reason in Comments & Suggestions below.`}
                    />
                  )}
                </div>

                {/* Comments & Suggestions */}
                <div className="space-y-2.5">
                  <FormTextareaField
                    label="Comments and Suggestions"
                    placeholder="Share observed strengths, growth areas, and coaching suggestions..."
                    rows={4}
                    disabled={isReadOnly}
                    registration={register('comments')}
                  />
                  {!isReadOnly && (
                    <CoachingFeedbackDraftControl
                      applicationId={application.id}
                      stepNumber={5}
                      currentNotes={getValues('comments')}
                      onApplyFeedback={(feedback) =>
                        setValue('comments', feedback, { shouldDirty: true })
                      }
                    />
                  )}
                </div>
              </div>
            </WizardStep>
          )}

          {/* Footer Navigation */}
          <div className="mt-6 flex flex-col-reverse gap-2.5 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-2">
              {currentStep > 1 && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => goToStep((currentStep - 1) as WizardStepNumber)}
                  disabled={saveMutation.isPending}
                >
                  <ArrowLeft className="mr-1.5 h-4 w-4" />
                  Previous
                </Button>
              )}
              {!isReadOnly && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => handleSave('draft')}
                  disabled={saveMutation.isPending}
                >
                  <Save className="mr-1.5 h-4 w-4" />
                  Save Draft
                </Button>
              )}
            </div>

            <div className="flex flex-wrap gap-2 sm:justify-end">
              {currentStep < 3 ? (
                <Button
                  type="button"
                  onClick={() => goToStep((currentStep + 1) as WizardStepNumber)}
                  disabled={saveMutation.isPending}
                >
                  Next
                  <ArrowRight className="ml-1.5 h-4 w-4" />
                </Button>
              ) : (
                !isReadOnly && (
                  <Button
                    type="button"
                    onClick={() => handleSave('submit')}
                    disabled={saveMutation.isPending}
                  >
                    {saveMutation.isPending ? (
                      <>
                        <Spinner size="sm" className="mr-1.5" />
                        Submitting...
                      </>
                    ) : (
                      <>
                        <Send className="mr-1.5 h-4 w-4" />
                        {existingSheet?.status === 'submitted'
                          ? 'Update Submitted Evaluation'
                          : 'Submit Evaluation'}
                      </>
                    )}
                  </Button>
                )
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function EvaluationWizardPage() {
  const { applicationId = '' } = useParams<{ applicationId: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const searchParams = new URLSearchParams(location.search);
  const requestedAttemptParam = Number(searchParams.get('attempt') ?? '');

  const { data: authState, isLoading: isAuthLoading, can } = useAdminAuthQuery();
  const isAuthenticated = Boolean(authState?.session);
  const isRecruitmentManager = can('canManageRecruitment');

  const adminDetailQuery = useAdminRecruitmentApplicationDetailQuery(
    applicationId,
    isAuthenticated && isRecruitmentManager && Boolean(applicationId),
  );
  const assignmentDetailQuery = useMyRecruitmentAssignmentDetailQuery(
    applicationId,
    isAuthenticated && !isRecruitmentManager && Boolean(applicationId),
  );
  const settingsQuery = useRecruitmentSettingsQuery(
    isAuthenticated && isRecruitmentManager && Boolean(applicationId),
  );

  if (isAuthLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Spinner size="lg" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to={ROUTE_PATHS.home} replace />;
  }

  const isLoading = isRecruitmentManager
    ? adminDetailQuery.isLoading || settingsQuery.isLoading
    : assignmentDetailQuery.isLoading;

  if (isLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Spinner size="lg" />
      </div>
    );
  }

  const detail = isRecruitmentManager ? adminDetailQuery.data : assignmentDetailQuery.data;
  const error = isRecruitmentManager ? adminDetailQuery.error : assignmentDetailQuery.error;

  const backPath = isRecruitmentManager ? ROUTE_PATHS.adminRecruitment : ROUTE_PATHS.assignments;

  if (error || !detail) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12">
        <AlertBanner
          variant="error"
          title="Unable to Load Evaluation Form"
          description={
            error instanceof Error
              ? error.message
              : 'You may not have access to evaluate this applicant.'
          }
        />
        <div className="mt-4">
          <Button type="button" variant="outline" onClick={() => navigate(backPath)}>
            <ArrowLeft className="mr-1.5 h-4 w-4" />
            Return
          </Button>
        </div>
      </div>
    );
  }

  const { application, transactions } = detail;
  const evaluationSheets = detail.evaluation_sheets ?? [];
  const step5Transactions = transactions
    .filter((t) => t.step_number === 5)
    .sort((a, b) => {
      if (a.attempt_number !== b.attempt_number) return b.attempt_number - a.attempt_number;
      return b.created_at.localeCompare(a.created_at);
    });

  const latestStep5Attempt = step5Transactions[0]?.attempt_number ?? 1;
  const targetAttemptNumber =
    Number.isInteger(requestedAttemptParam) && requestedAttemptParam >= 1
      ? requestedAttemptParam
      : latestStep5Attempt;

  const targetStep5Tx = step5Transactions.find((t) => t.attempt_number === targetAttemptNumber);
  const existingSheet = evaluationSheets.find((s) => s.attempt_number === targetAttemptNumber);

  const role = existingSheet?.role || application.confirmed_role || application.desired_role;
  const templatesMap = isRecruitmentManager
    ? settingsQuery.data?.evaluation_templates
    : assignmentDetailQuery.data?.evaluation_templates;

  const template =
    existingSheet?.template_snapshot ?? getEvaluationTemplateForRole(role, templatesMap);

  if (!template) {
    return (
      <div className="mx-auto max-w-xl space-y-4 px-4 py-12">
        <div className="rounded-2xl border border-border bg-surface p-6 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-background text-muted">
            <AlertCircle className="h-5 w-5" />
          </div>
          <h1 className="mt-3 text-base font-bold text-text">
            No Evaluation Template Configured for {role}
          </h1>
          <p className="mt-1 text-sm text-muted">
            An evaluation form template has not been set up for the <strong>{role}</strong> role
            yet. Recruitment Managers can configure role evaluation templates under Admin Settings →
            Recruitment → Evaluation Forms.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Button type="button" variant="outline" onClick={() => navigate(backPath)}>
              <ArrowLeft className="mr-1.5 h-4 w-4" />
              Back
            </Button>
            {isRecruitmentManager && (
              <Button type="button" onClick={() => navigate(ROUTE_PATHS.adminSettingsRecruitment)}>
                <Sparkles className="mr-1.5 h-4 w-4" />
                Configure in Recruitment Settings
              </Button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const isTargetAttemptCompleted = targetStep5Tx?.status === 'completed';
  const isReadOnly =
    !isRecruitmentManager && (isTargetAttemptCompleted || application.current_step > 5);
  const readOnlyReason = isReadOnly
    ? 'Step 5 has already been completed. Contact a Recruitment Manager if edits are needed.'
    : null;

  const sessionUser = authState?.session?.user;
  const fallbackEvaluatorName =
    sessionUser?.user_metadata?.full_name ??
    sessionUser?.user_metadata?.name ??
    sessionUser?.email ??
    '';

  return (
    <EvaluationWizardForm
      key={`${application.id}-${targetAttemptNumber}-${existingSheet?.updated_at ?? 'new'}`}
      application={application}
      role={role}
      template={template}
      attemptNumber={targetAttemptNumber}
      existingSheet={existingSheet}
      step5Tx={targetStep5Tx}
      fallbackEvaluatorName={typeof fallbackEvaluatorName === 'string' ? fallbackEvaluatorName : ''}
      isReadOnly={isReadOnly}
      readOnlyReason={readOnlyReason}
      backPath={backPath}
    />
  );
}
