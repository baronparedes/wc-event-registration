import type { RefObject } from 'react';

import { ArrowLeft, ArrowRight } from 'lucide-react';
import { Controller, type UseFormReturn } from 'react-hook-form';

import { DynamicFieldRenderer } from '@/components/fields';
import { Button, FormErrorSummary, MarkdownRenderer, WizardStep } from '@/components/ui';
import type { DynamicFieldResponseValues } from '@/lib/domain/dynamic-fields';
import { fromMonthInput, toMonthInput } from '@/pages/recruitment/apply/utils';

import { RatingScaleLegend } from './EndorsementSharedCards';
import {
  type EndorsementQuestion,
  type GroupedEndorsementQuestions,
  LEADER_ATTESTATION_MARKDOWN,
  isMonthYearField,
} from './constants';

type AttestationQuestionnaireStepProps = {
  stepRef: RefObject<HTMLDivElement | null>;
  form: UseFormReturn<DynamicFieldResponseValues>;
  groupedQuestions: GroupedEndorsementQuestions;
  visibleQuestions: EndorsementQuestion[];
  step2ErrorKeys: string[];
  onJumpToFirstError: () => void;
  onBack: () => void;
  onContinue: () => void;
};

export function AttestationQuestionnaireStep({
  stepRef,
  form,
  groupedQuestions,
  visibleQuestions,
  step2ErrorKeys,
  onJumpToFirstError,
  onBack,
  onContinue,
}: AttestationQuestionnaireStepProps) {
  return (
    <WizardStep
      title="Leader Attestation Questionnaire"
      subtitle="Please complete each section of the attestation questionnaire based on your discipleship observations."
    >
      <div ref={stepRef} className="space-y-6">
        <form onSubmit={(e) => e.preventDefault()} className="divide-y divide-border">
          {groupedQuestions.map(({ group, questions: grpQuestions }) => {
            const visibleGrpQuestions = grpQuestions.filter((q) =>
              visibleQuestions.some((vq) => vq.field_key === q.field_key),
            );
            if (visibleGrpQuestions.length === 0) return null;

            return (
              <div key={group.id} className="space-y-4 py-6 first:pt-0 last:pb-0">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    {group.icon}
                    <h3 className="font-heading text-base font-semibold text-text sm:text-lg">
                      {group.title}
                    </h3>
                  </div>
                  <p className="text-xs text-muted">{group.description}</p>
                </div>

                {group.id === 'spiritual_character' && <RatingScaleLegend />}

                <div className="space-y-5">
                  {visibleGrpQuestions.map((question) => {
                    const error = form.formState.errors[question.field_key]?.message;

                    if (question.field_key === 'leader_attestation_statement') {
                      return (
                        <div
                          key={question.field_key}
                          className={`overflow-hidden rounded-xl border bg-surface transition-all ${
                            error ? 'border-danger ring-1 ring-danger/30' : 'border-border'
                          }`}
                        >
                          <div className="bg-background p-4 sm:p-6">
                            <MarkdownRenderer content={LEADER_ATTESTATION_MARKDOWN} />
                          </div>

                          <div className="border-t border-border bg-surface p-4 sm:p-5">
                            <div className="mb-3 space-y-0.5">
                              <label
                                className="block text-sm font-semibold text-text"
                                htmlFor={`field-${question.field_key}`}
                              >
                                As their DGroup Leader, do you attest to the statements above?
                                {question.is_required && <span className="text-danger"> *</span>}
                              </label>
                              <p className="text-xs text-muted">
                                Please select your attestation commitment before continuing to the
                                decision.
                              </p>
                            </div>

                            <DynamicFieldRenderer
                              field={question}
                              dynamicForm={form}
                              radioOptionsLayout="responsive-row"
                            />

                            {error && <p className="mt-2 text-sm text-danger">{String(error)}</p>}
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
                          className="block text-sm font-medium text-text"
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
                                className={`block w-full rounded-md border bg-background px-3.5 py-2.5 text-sm leading-6 text-text focus:outline-none focus:ring-2 ${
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
                            ratingVariant="segmented"
                          />
                        )}
                        {error && <p className="text-sm text-danger">{String(error)}</p>}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </form>

        {step2ErrorKeys.length > 0 && (
          <FormErrorSummary
            errorCount={step2ErrorKeys.length}
            title={
              step2ErrorKeys.length === 1
                ? '1 required question needs attention before continuing.'
                : `${step2ErrorKeys.length} required questions need attention before continuing.`
            }
            onJumpToFirstError={onJumpToFirstError}
            actionLabel="Jump to first question"
          />
        )}

        <div className="flex flex-col-reverse gap-3 pt-3 sm:flex-row sm:justify-between">
          <Button type="button" variant="outline" onClick={onBack} className="w-full sm:w-auto">
            <ArrowLeft className="mr-1.5 h-4 w-4" /> Back to Overview
          </Button>
          <Button type="button" onClick={onContinue} className="w-full sm:w-auto">
            Continue to Decision <ArrowRight className="ml-1.5 h-4 w-4" />
          </Button>
        </div>
      </div>
    </WizardStep>
  );
}
