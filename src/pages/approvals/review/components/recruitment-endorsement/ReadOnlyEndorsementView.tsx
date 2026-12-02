import { Badge, MarkdownRenderer, SectionCard } from '@/components/ui';
import type { RecruitmentEndorsementReviewDetails } from '@/lib/domain/recruitment';

import { ApplicantProfileCard, RatingScaleLegend } from './EndorsementSharedCards';
import {
  type EndorsementQuestion,
  type GroupedEndorsementQuestions,
  LEADER_ATTESTATION_MARKDOWN,
  displayAnswer,
} from './constants';

type ReadOnlyEndorsementViewProps = {
  details: RecruitmentEndorsementReviewDetails;
  questions: EndorsementQuestion[];
  groupedQuestions: GroupedEndorsementQuestions;
};

export function ReadOnlyEndorsementView({
  details,
  questions,
  groupedQuestions,
}: ReadOnlyEndorsementViewProps) {
  return (
    <div className="space-y-6">
      <ApplicantProfileCard details={details} />

      <SectionCard
        title="DGroup Leader Attestation"
        subtitle="Submitted discipleship evaluation and attestation responses."
      >
        <div className="divide-y divide-border">
          {groupedQuestions.map(({ group, questions: grpQuestions }) => {
            const visibleGrpQuestions = grpQuestions.filter((q) =>
              questions.some((vq) => vq.field_key === q.field_key),
            );
            if (visibleGrpQuestions.length === 0) return null;

            return (
              <div key={group.id} className="space-y-3 py-5 first:pt-0 last:pb-0">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    {group.icon}
                    <h4 className="font-heading text-sm font-semibold text-text">{group.title}</h4>
                  </div>
                  <p className="text-xs text-muted">{group.description}</p>
                </div>

                {group.id === 'spiritual_character' && <RatingScaleLegend />}

                <div className="divide-y divide-border/60">
                  {visibleGrpQuestions.map((question) => {
                    if (question.field_key === 'leader_attestation_statement') {
                      const answer = details.attestation_answers[question.field_key];
                      const isAttested = answer === 'I attest';
                      return (
                        <div key={question.field_key} className="py-3 first:pt-0 last:pb-0">
                          <div className="overflow-hidden rounded-xl border border-border bg-surface">
                            <div className="bg-background p-4 sm:p-6">
                              <MarkdownRenderer content={LEADER_ATTESTATION_MARKDOWN} />
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-surface px-4 py-3 sm:px-6">
                              <span className="text-xs font-semibold text-text">
                                Leader Attestation Commitment:
                              </span>
                              <Badge variant={isAttested ? 'default' : 'destructive'}>
                                {String(answer || '—')}
                              </Badge>
                            </div>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div key={question.field_key} className="py-3 first:pt-0 last:pb-0">
                        <p className="text-xs font-medium text-muted">{question.label}</p>
                        <p className="mt-1 whitespace-pre-wrap text-sm text-text">
                          {displayAnswer(
                            question,
                            details.attestation_answers[question.field_key],
                          ) || '—'}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </SectionCard>
    </div>
  );
}
