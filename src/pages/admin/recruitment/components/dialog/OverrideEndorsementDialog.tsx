import { useMemo, useState } from 'react';

import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, ShieldAlert, XCircle } from 'lucide-react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';

import { DynamicFieldRenderer } from '@/components/fields';
import {
  AlertBanner,
  Button,
  Dialog,
  FormErrorSummary,
  MarkdownRenderer,
  Spinner,
} from '@/components/ui';
import { useSubmitApprovalDecisionMutation } from '@/hooks/domain/approvals';
import { useRecruitmentSettingsQuery } from '@/hooks/domain/recruitment/queries/useRecruitmentSettingsQuery';
import { useFormErrorFocus } from '@/hooks/utils';
import {
  type DynamicFieldResponseValues,
  buildDynamicFieldResponseSchema,
  createDynamicFieldDefaultValues,
} from '@/lib/domain/dynamic-fields';
import { filterVisibleFieldValues, isFieldVisible } from '@/lib/domain/field-visibility';
import { RatingScaleLegend } from '@/pages/approvals/review/components/recruitment-endorsement/EndorsementSharedCards';
import {
  type EndorsementQuestion,
  LEADER_ATTESTATION_MARKDOWN,
  groupQuestions,
  isMonthYearField,
} from '@/pages/approvals/review/components/recruitment-endorsement/constants';
import { fromMonthInput, toMonthInput } from '@/pages/recruitment/apply/utils';

export interface OverrideEndorsementDialogProps {
  open: boolean;
  onClose: () => void;
  approvalId?: string | null;
  applicationId?: string;
  applicantName: string;
  leaderName?: string | null;
  leaderEmail?: string | null;
  onSuccess?: () => void;
}

const responseRecordSchema = z.record(z.string(), z.unknown());

export interface OverrideEndorsementFormContentProps {
  approvalId?: string | null;
  applicationId?: string;
  applicantName: string;
  leaderName?: string | null;
  leaderEmail?: string | null;
  questions: EndorsementQuestion[];
  onClose: () => void;
  onSuccess?: () => void;
  layout?: 'dialog' | 'page';
}

export function OverrideEndorsementFormContent({
  approvalId,
  applicationId,
  applicantName,
  leaderName,
  leaderEmail,
  questions,
  onClose,
  onSuccess,
  layout = 'dialog',
}: OverrideEndorsementFormContentProps) {
  const [overrideReason, setOverrideReason] = useState('');
  const [overrideReasonError, setOverrideReasonError] = useState<string | null>(null);
  const [errorKeys, setErrorKeys] = useState<string[]>([]);
  const { focusFirstError } = useFormErrorFocus();
  const submitDecisionMutation = useSubmitApprovalDecisionMutation();

  const defaultValues = useMemo(() => {
    const base = createDynamicFieldDefaultValues(questions);
    if (leaderName && questions.some((q) => q.field_key === 'leader_full_name')) {
      base.leader_full_name = leaderName;
    }
    return base;
  }, [questions, leaderName]);

  const form = useForm<DynamicFieldResponseValues>({
    resolver: zodResolver(responseRecordSchema),
    defaultValues,
  });

  const values = useWatch({ control: form.control }) ?? {};
  const visibleQuestions = questions.filter((question) =>
    isFieldVisible(question, questions, values),
  );
  const groupedQuestions = useMemo(() => groupQuestions(questions), [questions]);

  const validateVisibleAnswers = (): Record<string, unknown> | null => {
    form.clearErrors();
    const visibleValues = filterVisibleFieldValues(visibleQuestions, form.getValues());
    for (const key of Object.keys(visibleValues)) {
      const val = visibleValues[key];
      if (typeof val === 'string') {
        const monthInput = toMonthInput(val);
        if (monthInput) {
          const formatted = fromMonthInput(monthInput);
          if (formatted) {
            visibleValues[key] = formatted;
            form.setValue(key, formatted, { shouldValidate: false });
          }
        }
      }
    }

    const result = buildDynamicFieldResponseSchema(visibleQuestions).safeParse(visibleValues);
    if (!result.success) {
      const keysWithErrors: string[] = [];
      for (const issue of result.error.issues) {
        const fieldKey = issue.path[0];
        if (typeof fieldKey === 'string') {
          form.setError(fieldKey, { type: 'validate', message: issue.message });
          if (!keysWithErrors.includes(fieldKey)) {
            keysWithErrors.push(fieldKey);
          }
        }
      }
      setErrorKeys(keysWithErrors);
      return null;
    }

    setErrorKeys([]);
    return result.data;
  };

  const handleSubmit = async (decision: 'approved' | 'rejected') => {
    const trimmedReason = overrideReason.trim();
    const hasReason = trimmedReason.length > 0;
    if (!hasReason) {
      setOverrideReasonError(
        'Please provide an override reason explaining why you are submitting this endorsement on behalf of the DGroup Leader.',
      );
    } else {
      setOverrideReasonError(null);
    }

    const validatedAnswers = validateVisibleAnswers();
    if (!validatedAnswers) {
      const errKeys = Object.keys(form.formState.errors).filter(Boolean);
      focusFirstError(errKeys);
      toast.error('Please complete all required endorsement questionnaire fields.');
      return;
    }

    if (!hasReason) {
      toast.error('An override reason is required.');
      return;
    }

    try {
      await submitDecisionMutation.mutateAsync({
        ...(approvalId ? { approval_id: approvalId } : { application_id: applicationId }),
        decision,
        notes: trimmedReason,
        attestation_answers: validatedAnswers,
      });

      toast.success(
        decision === 'approved'
          ? `DGroup endorsement for ${applicantName} recorded via admin override.`
          : `DGroup endorsement for ${applicantName} declined via admin override.`,
      );
      onSuccess?.();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to submit endorsement override.');
    }
  };

  const leaderDisplay =
    leaderName && leaderEmail
      ? `${leaderName} (${leaderEmail})`
      : leaderName || leaderEmail || 'the assigned DGroup Leader';

  const isSubmitting = submitDecisionMutation.isPending;

  const formBody = (
    <>
      <AlertBanner
        variant="warning"
        title="Admin Override — Filling Out on Leader’s Behalf"
        description={`You are submitting the DGroup endorsement questionnaire for ${applicantName} on behalf of ${leaderDisplay}. This action and your override reason are permanently recorded in the audit log.`}
      />

      {errorKeys.length > 0 && (
        <FormErrorSummary
          errorCount={errorKeys.length}
          title="Please complete the required endorsement fields"
          onJumpToFirstError={() => focusFirstError(errorKeys)}
        >
          <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs">
            {errorKeys.map((key) => {
              const q = visibleQuestions.find((item) => item.field_key === key);
              const msg = form.formState.errors[key]?.message;
              return (
                <li key={key}>
                  {q?.label ?? key}: {typeof msg === 'string' ? msg : 'Required'}
                </li>
              );
            })}
          </ul>
        </FormErrorSummary>
      )}

      <div
        className={
          layout === 'page'
            ? 'space-y-6 rounded-2xl border border-border bg-surface p-5 sm:p-6 shadow-xs'
            : 'max-h-[48vh] overflow-y-auto pr-1 space-y-6 rounded-xl border border-border bg-background/50 p-4'
        }
      >
        {groupedQuestions.map(({ group, questions: grpQuestions }) => {
          const visibleGrpQuestions = grpQuestions.filter((q) =>
            visibleQuestions.some((vq) => vq.field_key === q.field_key),
          );
          if (visibleGrpQuestions.length === 0) return null;

          return (
            <div
              key={group.id}
              className="space-y-4 border-b border-border pb-6 last:border-b-0 last:pb-0"
            >
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  {group.icon}
                  <h4 className="font-heading text-sm font-semibold text-text sm:text-base">
                    {group.title}
                  </h4>
                </div>
                <p className="text-xs text-muted">{group.description}</p>
              </div>

              {group.id === 'spiritual_character' && <RatingScaleLegend />}

              <div className="space-y-4">
                {visibleGrpQuestions.map((question) => {
                  const error = form.formState.errors[question.field_key]?.message;

                  if (question.field_key === 'leader_attestation_statement') {
                    return (
                      <div
                        key={question.field_key}
                        data-field-key={question.field_key}
                        data-field-error={error ? question.field_key : undefined}
                        className={`overflow-hidden rounded-xl border bg-surface transition-all ${
                          error ? 'border-danger ring-1 ring-danger/30' : 'border-border'
                        }`}
                      >
                        <div className="bg-background p-3.5 sm:p-4">
                          <MarkdownRenderer content={LEADER_ATTESTATION_MARKDOWN} />
                        </div>
                        <div className="border-t border-border bg-surface p-3.5 sm:p-4">
                          <label
                            className="mb-2 block text-xs font-semibold text-text sm:text-sm"
                            htmlFor={`field-${question.field_key}`}
                          >
                            Leader attestation commitment
                            {question.is_required && <span className="text-danger"> *</span>}
                          </label>
                          <DynamicFieldRenderer
                            field={question}
                            dynamicForm={form}
                            radioOptionsLayout="responsive-row"
                          />
                          {error && <p className="mt-2 text-xs text-danger">{String(error)}</p>}
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={question.field_key}
                      data-field-key={question.field_key}
                      data-field-error={error ? question.field_key : undefined}
                      className="space-y-1.5"
                    >
                      <label
                        className="block text-xs font-medium text-text sm:text-sm"
                        htmlFor={`field-${question.field_key}`}
                      >
                        {question.label}
                        {question.is_required && <span className="text-danger"> *</span>}
                      </label>
                      {question.help_text && question.field_type !== 'rating' && (
                        <p className="text-xs text-muted">{question.help_text}</p>
                      )}
                      {isMonthYearField(question) ? (
                        <Controller
                          control={form.control}
                          name={question.field_key}
                          render={({ field }) => (
                            <input
                              id={`field-${question.field_key}`}
                              type="month"
                              className={`block w-full rounded-md border bg-surface px-3 py-2 text-sm text-text focus:outline-none focus:ring-2 ${
                                error
                                  ? 'border-danger focus:ring-danger/30'
                                  : 'border-border focus:border-primary focus:ring-primary/30'
                              }`}
                              value={toMonthInput(
                                typeof field.value === 'string' ? field.value : undefined,
                              )}
                              onBlur={field.onBlur}
                              onChange={(event) => {
                                const val = fromMonthInput(event.target.value);
                                field.onChange(question.is_required ? val : val || null);
                              }}
                              ref={field.ref}
                            />
                          )}
                        />
                      ) : (
                        <DynamicFieldRenderer
                          field={question}
                          dynamicForm={form}
                          radioOptionsLayout="responsive-row"
                        />
                      )}
                      {error && <p className="text-xs text-danger">{String(error)}</p>}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Required Override Reason */}
      <div className="space-y-1.5">
        <label
          htmlFor="endorsement-override-reason"
          className="block text-xs font-semibold text-text"
        >
          Override Reason / Decision Notes <span className="text-danger">*</span>
        </label>
        <textarea
          id="endorsement-override-reason"
          rows={2}
          value={overrideReason}
          onChange={(event) => {
            setOverrideReason(event.target.value);
            if (overrideReasonError && event.target.value.trim()) {
              setOverrideReasonError(null);
            }
          }}
          disabled={isSubmitting}
          placeholder="e.g., DGroup Leader provided answers via phone call / Viber due to email access issues..."
          className={`block w-full resize-none rounded-xl border bg-surface p-3 text-sm text-text placeholder:text-muted shadow-xs focus:outline-hidden ${
            overrideReasonError
              ? 'border-danger focus:border-danger'
              : 'border-border focus:border-primary'
          }`}
        />
        {overrideReasonError && <p className="text-xs text-danger">{overrideReasonError}</p>}
      </div>
    </>
  );

  const footerActions = (
    <>
      <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
        Cancel
      </Button>
      <Button
        type="button"
        variant="destructive"
        disabled={isSubmitting}
        onClick={() => handleSubmit('rejected')}
      >
        {isSubmitting ? (
          <Spinner size="sm" className="mr-1.5" />
        ) : (
          <XCircle className="mr-1.5 h-4 w-4" />
        )}
        Override &amp; Decline
      </Button>
      <Button
        type="button"
        variant="accent"
        disabled={isSubmitting}
        onClick={() => handleSubmit('approved')}
      >
        {isSubmitting ? (
          <Spinner size="sm" className="mr-1.5" />
        ) : (
          <CheckCircle2 className="mr-1.5 h-4 w-4" />
        )}
        Override &amp; Endorse
      </Button>
    </>
  );

  if (layout === 'page') {
    return (
      <div className="space-y-6">
        {formBody}
        <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end [&>button]:w-full sm:[&>button]:w-auto">
          {footerActions}
        </div>
      </div>
    );
  }

  return (
    <>
      <Dialog.Body className="space-y-4">{formBody}</Dialog.Body>
      <Dialog.Footer>{footerActions}</Dialog.Footer>
    </>
  );
}

export function OverrideEndorsementDialog({
  open,
  onClose,
  approvalId,
  applicationId,
  applicantName,
  leaderName,
  leaderEmail,
  onSuccess,
}: OverrideEndorsementDialogProps) {
  const { data: settings, isLoading, isError } = useRecruitmentSettingsQuery(open);

  const activeQuestions = useMemo<EndorsementQuestion[]>(() => {
    const raw = settings?.endorsement_questions ?? [];
    return raw
      .filter((question) => question.is_active !== false)
      .sort((left, right) => (left.display_order ?? 0) - (right.display_order ?? 0));
  }, [settings?.endorsement_questions]);

  const renderBody = () => {
    if (isLoading) {
      return (
        <Dialog.Body>
          <div className="flex items-center justify-center py-12">
            <Spinner size="md" />
          </div>
        </Dialog.Body>
      );
    }

    if (isError || activeQuestions.length === 0) {
      return (
        <>
          <Dialog.Body>
            <AlertBanner
              variant="error"
              title="Endorsement Questionnaire Unavailable"
              description="Unable to load the active DGroup endorsement questions. Please try again or check Recruitment Settings."
            />
          </Dialog.Body>
          <Dialog.Footer>
            <Button type="button" variant="outline" onClick={onClose}>
              Close
            </Button>
          </Dialog.Footer>
        </>
      );
    }

    return (
      <OverrideEndorsementFormContent
        key={`${approvalId ?? applicationId ?? 'override'}-${activeQuestions.length}`}
        approvalId={approvalId}
        applicationId={applicationId}
        applicantName={applicantName}
        leaderName={leaderName}
        leaderEmail={leaderEmail}
        questions={activeQuestions}
        onClose={onClose}
        onSuccess={onSuccess}
      />
    );
  };

  return (
    <Dialog isOpen={open} onClose={onClose} size="3xl">
      <Dialog.Header showCloseButton>
        <div className="flex items-start gap-2.5">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
          <div>
            <Dialog.Title>Override DGroup Endorsement</Dialog.Title>
            <Dialog.Description>
              Complete the DGroup Leader endorsement questionnaire for {applicantName}.
            </Dialog.Description>
          </div>
        </div>
      </Dialog.Header>

      {renderBody()}
    </Dialog>
  );
}
