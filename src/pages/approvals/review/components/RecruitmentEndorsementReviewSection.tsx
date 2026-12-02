import { type ChangeEvent, useMemo, useRef, useState } from 'react';

import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';

import { Button, SectionCard, StepIndicator, WizardStep } from '@/components/ui';
import { useFormErrorFocus, useWizardStepScroll } from '@/hooks/utils';
import {
  type DynamicFieldResponseValues,
  buildDynamicFieldResponseSchema,
  createDynamicFieldDefaultValues,
} from '@/lib/domain/dynamic-fields';
import { filterVisibleFieldValues, isFieldVisible } from '@/lib/domain/field-visibility';
import {
  type RecruitmentEndorsementReviewDetails,
  recruitmentEndorsementReviewDetailsSchema,
} from '@/lib/domain/recruitment';
import { fromMonthInput, toMonthInput } from '@/pages/recruitment/apply/utils';

import { AttestationQuestionnaireStep } from './recruitment-endorsement/AttestationQuestionnaireStep';
import { EndorsementDecisionStep } from './recruitment-endorsement/EndorsementDecisionStep';
import { ApplicantProfileCard } from './recruitment-endorsement/EndorsementSharedCards';
import { ReadOnlyEndorsementView } from './recruitment-endorsement/ReadOnlyEndorsementView';
import { groupQuestions } from './recruitment-endorsement/constants';

type RecruitmentEndorsementReviewSectionProps = {
  entityDetails: Record<string, unknown>;
  canDecide: boolean;
  isSubmitting: boolean;
  decisionNotes: string;
  onDecisionNotesChange: (event: ChangeEvent<HTMLTextAreaElement>) => void;
  onDecision: (decision: 'approved' | 'rejected', answers: Record<string, unknown>) => void;
};

const responseRecordSchema = z.record(z.string(), z.unknown());

export function RecruitmentEndorsementReviewSection({
  entityDetails,
  ...props
}: RecruitmentEndorsementReviewSectionProps) {
  const parsedDetails = recruitmentEndorsementReviewDetailsSchema.safeParse(entityDetails);
  if (!parsedDetails.success) {
    return (
      <div role="alert" className="mt-4 border border-danger/30 bg-surface p-4 text-sm text-danger">
        Endorsement details are invalid or unavailable.
      </div>
    );
  }

  return <RecruitmentEndorsementReviewForm details={parsedDetails.data} {...props} />;
}

function RecruitmentEndorsementReviewForm({
  details,
  canDecide,
  isSubmitting,
  decisionNotes,
  onDecisionNotesChange,
  onDecision,
}: Omit<RecruitmentEndorsementReviewSectionProps, 'entityDetails'> & {
  details: RecruitmentEndorsementReviewDetails;
}) {
  const [activeStep, setActiveStep] = useState<number>(1);
  const [step2ErrorKeys, setStep2ErrorKeys] = useState<string[]>([]);
  const { focusFirstError } = useFormErrorFocus();
  const stepOneRef = useRef<HTMLDivElement | null>(null);
  const stepTwoRef = useRef<HTMLDivElement | null>(null);
  const stepThreeRef = useRef<HTMLDivElement | null>(null);

  useWizardStepScroll(activeStep, [stepOneRef, stepTwoRef, stepThreeRef]);

  const questions = useMemo(
    () =>
      details.endorsement_questions
        .filter((question) => question.is_active !== false)
        .sort((left, right) => (left.display_order ?? 0) - (right.display_order ?? 0)),
    [details.endorsement_questions],
  );

  const form = useForm<DynamicFieldResponseValues>({
    resolver: zodResolver(responseRecordSchema),
    defaultValues: {
      ...createDynamicFieldDefaultValues(questions),
      ...details.attestation_answers,
    },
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
      setStep2ErrorKeys(keysWithErrors);
      return null;
    }
    setStep2ErrorKeys([]);
    return result.data;
  };

  const handleContinueToStep3 = () => {
    const valid = validateVisibleAnswers();
    if (valid) {
      setStep2ErrorKeys([]);
      setActiveStep(3);
    } else {
      const errKeys = Object.keys(form.formState.errors).filter(Boolean);
      focusFirstError(errKeys);
    }
  };

  const handleDecisionSubmit = (decision: 'approved' | 'rejected') => {
    if (decision === 'rejected' && !decisionNotes.trim()) {
      toast.error('Please provide a reason or note when declining an applicant.');
      return;
    }

    const answers = validateVisibleAnswers();
    if (!answers && decision === 'approved') {
      setActiveStep(2);
      const errKeys = Object.keys(form.formState.errors).filter(Boolean);
      focusFirstError(errKeys);
      return;
    }

    onDecision(decision, answers ?? filterVisibleFieldValues(visibleQuestions, form.getValues()));
  };

  if (!canDecide) {
    return (
      <ReadOnlyEndorsementView
        details={details}
        questions={questions}
        groupedQuestions={groupedQuestions}
      />
    );
  }

  return (
    <div className="space-y-6">
      <StepIndicator
        currentStep={activeStep}
        totalSteps={3}
        labels={['Applicant', 'Attestation', 'Decision']}
        categoryLabel="Endorsement Review"
      />

      {activeStep === 1 && (
        <WizardStep
          title="Applicant Overview"
          subtitle="Review the disciple's application details before completing the endorsement."
        >
          <div ref={stepOneRef} className="space-y-6">
            <ApplicantProfileCard details={details} />

            <SectionCard
              title="Welcome Center Volunteer Ministry"
              subtitle="DGroup Leader Endorsement Context"
            >
              <p className="text-sm leading-relaxed text-muted">
                Your disciple has applied to serve as a volunteer in the Welcome Center ministry as{' '}
                <strong className="text-text">{details.desired_role}</strong>. As their DGroup
                Leader, your firsthand observations regarding their spiritual walk, character, and
                readiness help ensure thoughtful placement and volunteer care.
              </p>
            </SectionCard>

            <div className="flex justify-end pt-2">
              <Button type="button" onClick={() => setActiveStep(2)} className="w-full sm:w-auto">
                Continue to Attestation <ArrowRight className="ml-1.5 h-4 w-4" />
              </Button>
            </div>
          </div>
        </WizardStep>
      )}

      {activeStep === 2 && (
        <AttestationQuestionnaireStep
          stepRef={stepTwoRef}
          form={form}
          groupedQuestions={groupedQuestions}
          visibleQuestions={visibleQuestions}
          step2ErrorKeys={step2ErrorKeys}
          onJumpToFirstError={() => focusFirstError(step2ErrorKeys)}
          onBack={() => setActiveStep(1)}
          onContinue={handleContinueToStep3}
        />
      )}

      {activeStep === 3 && (
        <EndorsementDecisionStep
          stepRef={stepThreeRef}
          details={details}
          values={values}
          decisionNotes={decisionNotes}
          isSubmitting={isSubmitting}
          onDecisionNotesChange={onDecisionNotesChange}
          onBack={() => setActiveStep(2)}
          onSubmitDecision={handleDecisionSubmit}
        />
      )}
    </div>
  );
}
