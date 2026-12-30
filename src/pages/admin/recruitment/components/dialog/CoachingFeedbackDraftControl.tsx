import { useState } from 'react';

import { Check, Loader2, PenLine, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';

import { Badge, Button, ButtonGroup, type ButtonGroupOption } from '@/components/ui';
import { useGenerateRecruitmentDraftMutation } from '@/hooks/domain/recruitment/mutations/useGenerateRecruitmentDraftMutation';
import type {
  CoachingFeedbackDraft,
  RecruitmentDraftOutcomeIntent,
  RecruitmentDraftTone,
} from '@/lib/domain/recruitment/aiDraftApi';

const TONE_OPTIONS: ButtonGroupOption<RecruitmentDraftTone>[] = [
  { value: 'encouraging', label: 'Encouraging' },
  { value: 'pastoral', label: 'Pastoral' },
  { value: 'direct', label: 'Direct' },
];

export interface CoachingFeedbackDraftControlProps {
  applicationId: string;
  stepNumber?: number;
  outcomeIntent?: RecruitmentDraftOutcomeIntent;
  currentNotes?: string;
  onApplyFeedback: (feedback: string) => void;
}

export function CoachingFeedbackDraftControl({
  applicationId,
  stepNumber,
  outcomeIntent,
  currentNotes,
  onApplyFeedback,
}: CoachingFeedbackDraftControlProps) {
  const [tone, setTone] = useState<RecruitmentDraftTone>('encouraging');
  const [draft, setDraft] = useState<CoachingFeedbackDraft | null>(null);
  const [isApplied, setIsApplied] = useState(false);

  const generateMutation = useGenerateRecruitmentDraftMutation();

  const handleGenerate = async () => {
    setIsApplied(false);
    try {
      const response = await generateMutation.mutateAsync({
        applicationId,
        mode: 'coaching_feedback',
        tone,
        stepNumber,
        outcomeIntent,
        rawNotes: currentNotes?.trim() ? currentNotes.trim() : undefined,
      });

      if (response.draft.mode !== 'coaching_feedback') {
        throw new Error('Unexpected draft format returned');
      }

      setDraft(response.draft);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to draft coaching feedback');
    }
  };

  const handleUseDraft = () => {
    if (!draft) return;
    onApplyFeedback(draft.feedback);
    setIsApplied(true);
    toast.success('Coaching feedback applied to notes');
  };

  const isPending = generateMutation.isPending;
  let draftButtonLabel = 'Draft with Hub AI';
  if (isPending) {
    draftButtonLabel = 'Drafting...';
  } else if (draft) {
    draftButtonLabel = 'Regenerate';
  }

  return (
    <div className="rounded-lg border border-border bg-surface-subtle p-3 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-text">
            <PenLine className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            Hub AI Coaching Draft
          </span>
          <ButtonGroup<RecruitmentDraftTone>
            value={tone}
            onChange={setTone}
            options={TONE_OPTIONS}
            size="sm"
          />
        </div>

        <Button
          type="button"
          variant={draft ? 'outline' : 'secondary'}
          size="sm"
          onClick={handleGenerate}
          disabled={generateMutation.isPending}
          className="gap-1.5 self-start sm:self-auto"
        >
          {generateMutation.isPending && (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          )}
          {!generateMutation.isPending && draft && (
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {!generateMutation.isPending && !draft && (
            <PenLine className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {draftButtonLabel}
        </Button>
      </div>

      {generateMutation.isError && (
        <div
          role="alert"
          className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger"
        >
          {generateMutation.error?.message || 'Unable to generate coaching feedback.'}
        </div>
      )}

      {draft && (
        <div className="rounded-md border border-border bg-surface p-3 space-y-2.5">
          <p className="text-xs leading-relaxed text-text whitespace-pre-wrap">{draft.feedback}</p>

          {draft.keyPoints.length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-border">
              <span className="text-[11px] font-semibold text-muted block">Key Points</span>
              <div className="flex flex-wrap gap-1.5">
                {draft.keyPoints.map((point, index) => (
                  <Badge key={`${index}-${point}`} variant="secondary" className="font-normal">
                    {point}
                  </Badge>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-end pt-1">
            <Button
              type="button"
              size="sm"
              variant="default"
              onClick={handleUseDraft}
              className="gap-1.5"
            >
              {isApplied && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
              {isApplied ? 'Applied' : 'Use Draft'}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
