import type { ChangeEvent, RefObject } from 'react';

import { ArrowLeft, CheckCircle2, XCircle } from 'lucide-react';

import { Button, FormTextareaField, SectionCard, WizardStep } from '@/components/ui';
import type { DynamicFieldResponseValues } from '@/lib/domain/dynamic-fields';
import type { RecruitmentEndorsementReviewDetails } from '@/lib/domain/recruitment';

type EndorsementDecisionStepProps = {
  stepRef: RefObject<HTMLDivElement | null>;
  details: RecruitmentEndorsementReviewDetails;
  values: DynamicFieldResponseValues;
  decisionNotes: string;
  isSubmitting: boolean;
  onDecisionNotesChange: (event: ChangeEvent<HTMLTextAreaElement>) => void;
  onBack: () => void;
  onSubmitDecision: (decision: 'approved' | 'rejected') => void;
};

export function EndorsementDecisionStep({
  stepRef,
  details,
  values,
  decisionNotes,
  isSubmitting,
  onDecisionNotesChange,
  onBack,
  onSubmitDecision,
}: EndorsementDecisionStepProps) {
  return (
    <WizardStep
      title="Endorsement Decision"
      subtitle="Review your recommendation and submit your endorsement decision."
    >
      <div ref={stepRef} className="space-y-6">
        <SectionCard title="Recommendation Summary">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <div className="text-xs text-muted">Applicant</div>
              <div className="text-sm font-semibold text-text">{details.full_name}</div>
            </div>
            <div>
              <div className="text-xs text-muted">Desired Role</div>
              <div className="text-sm font-semibold text-text">{details.desired_role}</div>
            </div>
            {Boolean(values.recommendation_decision) && (
              <div>
                <div className="text-xs text-muted">Recommendation</div>
                <div className="text-sm font-semibold text-text">
                  {String(values.recommendation_decision)}
                </div>
              </div>
            )}
            {Boolean(values.leader_attestation_statement) && (
              <div>
                <div className="text-xs text-muted">Attestation Commitment</div>
                <div className="text-sm font-semibold text-text">
                  {String(values.leader_attestation_statement)}
                </div>
              </div>
            )}
          </div>
        </SectionCard>

        <SectionCard
          title="Notes & Feedback"
          subtitle="Optional for endorsement, required if declining."
        >
          <FormTextareaField
            id="endorsement-decision-notes"
            label="Notes / Feedback for Applicant"
            value={decisionNotes}
            onChange={onDecisionNotesChange}
            rows={3}
            textareaClassName="resize-none"
            placeholder="e.g. Strongly recommended. Diligent and consistent in spiritual growth."
            helperText="A note is required when declining an applicant."
            disabled={isSubmitting}
          />
        </SectionCard>

        <div className="flex flex-col-reverse gap-3 pt-3 sm:flex-row sm:justify-between">
          <Button
            type="button"
            variant="outline"
            disabled={isSubmitting}
            onClick={onBack}
            className="w-full sm:w-auto"
          >
            <ArrowLeft className="mr-1.5 h-4 w-4" /> Back to Attestation
          </Button>
          <div className="flex flex-col-reverse gap-3 sm:flex-row">
            <Button
              type="button"
              variant="destructive"
              disabled={isSubmitting}
              onClick={() => onSubmitDecision('rejected')}
              className="w-full sm:w-auto"
            >
              <XCircle className="mr-1.5 h-4 w-4" />
              {isSubmitting ? 'Declining...' : 'Decline'}
            </Button>
            <Button
              type="button"
              variant="default"
              disabled={isSubmitting}
              onClick={() => onSubmitDecision('approved')}
              className="w-full sm:w-auto"
            >
              <CheckCircle2 className="mr-1.5 h-4 w-4" />
              {isSubmitting ? 'Endorsing...' : 'Endorse Applicant'}
            </Button>
          </div>
        </div>
      </div>
    </WizardStep>
  );
}
