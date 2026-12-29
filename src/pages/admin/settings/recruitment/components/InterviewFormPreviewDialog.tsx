import { useState } from 'react';

import { ArrowLeft, ArrowRight, CheckCircle2, Info, RotateCcw } from 'lucide-react';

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
  INTERVIEW_RECOMMENDATION_OPTIONS,
  type InterviewRecommendation,
  type InterviewTemplateConfig,
} from '@/lib/domain/recruitment';

interface InterviewFormPreviewDialogProps {
  isOpen: boolean;
  onClose: () => void;
  template: InterviewTemplateConfig;
}

const PREVIEW_STEPS = ['Prep & Setup', 'Checklist', 'Questions', 'Closing'] as const;

const YES_NO_OPTIONS: ButtonGroupOption<'yes' | 'no'>[] = [
  { value: 'yes', label: 'Yes' },
  { value: 'no', label: 'No' },
];

export function InterviewFormPreviewDialog({
  isOpen,
  onClose,
  template,
}: InterviewFormPreviewDialogProps) {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [checklistAnswers, setChecklistAnswers] = useState<Record<string, 'yes' | 'no'>>({});
  const [questionNotes, setQuestionNotes] = useState<Record<string, string>>({});
  const [showRoleSpecific, setShowRoleSpecific] = useState(true);
  const [recommendation, setRecommendation] = useState<InterviewRecommendation | null>(null);
  const [remarks, setRemarks] = useState('');

  if (!isOpen) return null;

  const activeChecklist = template.checklist_items
    .filter((i) => i.is_active)
    .sort((a, b) => a.display_order - b.display_order);

  const activeQuestions = template.interview_questions
    .filter((q) => {
      if (!q.is_active) return false;
      if (!showRoleSpecific && q.roles_only && q.roles_only.length > 0) return false;
      return true;
    })
    .sort((a, b) => a.display_order - b.display_order);

  const yesCount = activeChecklist.filter((i) => checklistAnswers[i.item_key] === 'yes').length;
  const noCount = activeChecklist.filter((i) => checklistAnswers[i.item_key] === 'no').length;

  const handleReset = () => {
    setStep(1);
    setChecklistAnswers({});
    setQuestionNotes({});
    setShowRoleSpecific(true);
    setRecommendation(null);
    setRemarks('');
  };

  return (
    <Dialog isOpen={isOpen} onClose={onClose} size="5xl">
      <Dialog.Header showCloseButton onClose={onClose}>
        <div className="flex flex-wrap items-center justify-between gap-2 pr-8">
          <div className="flex flex-wrap items-center gap-2">
            <Dialog.Title>WC Volunteer Interview Form</Dialog.Title>
            <Badge variant="outline">Interactive Preview</Badge>
          </div>
          <Badge variant="secondary">
            Checklist: {yesCount} Yes · {noCount} No / {activeChecklist.length}
          </Badge>
        </div>
      </Dialog.Header>

      <Dialog.Body className="space-y-4">
        <AlertBanner
          variant="info"
          title="Preview Mode"
          description="Test how the Interview Form looks and behaves with your current edits. Nothing is saved."
        />

        <StepIndicator
          currentStep={step}
          totalSteps={PREVIEW_STEPS.length}
          labels={[...PREVIEW_STEPS]}
          categoryLabel="Interview preview steps"
          onStepClick={(next) => setStep(next as 1 | 2 | 3 | 4)}
        />

        {/* Step 1: Prep & Setup */}
        {step === 1 && (
          <div className="space-y-4">
            {template.guidance_notes.length > 0 && (
              <div className="rounded-xl border border-border bg-background p-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-text">
                  <Info className="h-4 w-4 text-primary" />
                  Interviewer Guidance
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
                label="Interviewer Name"
                value="Sample Interviewer"
                onChange={() => {}}
                disabled
              />
              <FormInputField
                label="Applicant"
                value="Sample Applicant"
                onChange={() => {}}
                disabled
              />
            </div>
          </div>
        )}

        {/* Step 2: Checklist */}
        {step === 2 && (
          <div className="max-h-[55vh] space-y-2.5 overflow-y-auto pr-1">
            {activeChecklist.map((item, idx) => (
              <div
                key={item.item_key}
                className="flex flex-col gap-2 rounded-xl border border-border bg-background p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  {item.group_label && (
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-primary">
                      {item.group_label}
                    </div>
                  )}
                  <p className="text-xs text-text sm:text-sm">
                    <span className="mr-1.5 font-semibold text-muted">{idx + 1}.</span>
                    {item.label}
                  </p>
                  {item.help_text && (
                    <p className="mt-0.5 text-[11px] text-muted">{item.help_text}</p>
                  )}
                </div>
                <div className="shrink-0">
                  <ButtonGroup
                    options={YES_NO_OPTIONS}
                    value={checklistAnswers[item.item_key] ?? ('' as 'yes' | 'no')}
                    onChange={(val) =>
                      setChecklistAnswers((prev) => ({ ...prev, [item.item_key]: val }))
                    }
                    aria-label={item.label}
                  />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Step 3: Questions */}
        {step === 3 && (
          <div className="space-y-3">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-text">
              <input
                type="checkbox"
                checked={showRoleSpecific}
                onChange={(e) => setShowRoleSpecific(e.target.checked)}
                className="h-4 w-4 rounded border-border accent-primary"
              />
              Include role-specific questions (e.g., Prayer Coach)
            </label>

            <div className="max-h-[50vh] space-y-3 overflow-y-auto pr-1">
              {activeQuestions.map((q, idx) => (
                <div
                  key={q.question_key}
                  className="space-y-2 rounded-xl border border-border bg-background p-3.5"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-text sm:text-sm">
                      {idx + 1}. {q.prompt}
                    </span>
                    {q.roles_only && q.roles_only.length > 0 && (
                      <Badge variant="outline" className="text-[10px]">
                        {q.roles_only.join(', ')} Only
                      </Badge>
                    )}
                  </div>
                  {q.help_text && <p className="text-xs text-muted">{q.help_text}</p>}
                  {q.methods_options && q.methods_options.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {q.methods_options.map((method) => (
                        <Badge key={method} variant="secondary" className="text-[11px]">
                          {method}
                        </Badge>
                      ))}
                    </div>
                  )}
                  <FormTextareaField
                    placeholder="Capture interview notes..."
                    rows={2}
                    textareaClassName="resize-none"
                    value={questionNotes[q.question_key] ?? ''}
                    onChange={(e) =>
                      setQuestionNotes((prev) => ({
                        ...prev,
                        [q.question_key]: e.target.value,
                      }))
                    }
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Step 4: Closing */}
        {step === 4 && (
          <div className="space-y-4">
            {template.ending_note && (
              <div className="rounded-xl border border-border bg-background p-3.5 text-xs text-muted">
                <div className="font-semibold text-text">Closing Note</div>
                <p className="mt-1">{template.ending_note}</p>
              </div>
            )}

            <div className="grid gap-2 sm:grid-cols-3">
              {INTERVIEW_RECOMMENDATION_OPTIONS.map((option) => {
                const isSelected = recommendation === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setRecommendation(option.value)}
                    className={`flex items-center justify-between rounded-xl border p-3 text-left text-sm transition-colors ${
                      isSelected
                        ? 'border-primary bg-primary/5 font-semibold text-text ring-1 ring-primary'
                        : 'border-border bg-surface text-text hover:bg-surface-hover'
                    }`}
                  >
                    <span>{option.label}</span>
                    {isSelected && <CheckCircle2 className="h-4 w-4 text-primary" />}
                  </button>
                );
              })}
            </div>

            <FormTextareaField
              label="Overall Remarks"
              placeholder="Preview overall remarks..."
              rows={3}
              textareaClassName="resize-none"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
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
          <Button
            type="button"
            variant="outline"
            onClick={() => setStep((s) => (s - 1) as 1 | 2 | 3)}
          >
            <ArrowLeft className="mr-1.5 h-4 w-4" />
            Previous
          </Button>
        )}
        {step < 4 ? (
          <Button type="button" onClick={() => setStep((s) => (s + 1) as 2 | 3 | 4)}>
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
