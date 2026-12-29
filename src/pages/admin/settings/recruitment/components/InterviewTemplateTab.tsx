import { useState } from 'react';

import { Eye, Plus, RotateCcw, Trash2 } from 'lucide-react';
import {
  type Control,
  type FieldErrors,
  type UseFormRegister,
  type UseFormSetValue,
  useFieldArray,
  useWatch,
} from 'react-hook-form';

import { Badge, Button, FormInputField, FormSelectField, FormTextareaField } from '@/components/ui';
import {
  DEFAULT_INTERVIEW_TEMPLATE,
  INTERVIEW_PROFILE_REF_OPTIONS,
  RECRUITMENT_ROLES,
  type RecruitmentSettingsInput,
  resolveInterviewTemplate,
} from '@/lib/domain/recruitment';

import { InterviewFormPreviewDialog } from './InterviewFormPreviewDialog';

interface InterviewTemplateTabProps {
  control: Control<RecruitmentSettingsInput>;
  register: UseFormRegister<RecruitmentSettingsInput>;
  setValue: UseFormSetValue<RecruitmentSettingsInput>;
  errors: FieldErrors<RecruitmentSettingsInput>;
}

const ROLE_SCOPE_OPTIONS = [
  { value: '', label: 'All Applicant Roles' },
  ...RECRUITMENT_ROLES.map((role) => ({ value: role, label: `${role} Only` })),
];

export function InterviewTemplateTab({
  control,
  register,
  setValue,
  errors,
}: InterviewTemplateTabProps) {
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);

  const watchedInterviewTemplate = useWatch({
    control,
    name: 'interview_template',
  });
  const {
    fields: checklistFields,
    append: appendChecklist,
    remove: removeChecklist,
    replace: replaceChecklist,
  } = useFieldArray({
    control,
    name: 'interview_template.checklist_items',
  });

  const {
    fields: questionFields,
    append: appendQuestion,
    remove: removeQuestion,
    replace: replaceQuestions,
  } = useFieldArray({
    control,
    name: 'interview_template.interview_questions',
  });

  const guidanceNotes = useWatch({
    control,
    name: 'interview_template.guidance_notes',
  });

  const interviewQuestions = useWatch({
    control,
    name: 'interview_template.interview_questions',
  });

  const checklistItems = useWatch({
    control,
    name: 'interview_template.checklist_items',
  });

  const templateErrors = errors.interview_template;

  const handleResetToDefault = () => {
    const defaults = structuredClone(DEFAULT_INTERVIEW_TEMPLATE);
    setValue('interview_template.guidance_notes', defaults.guidance_notes, { shouldDirty: true });
    setValue('interview_template.ending_note', defaults.ending_note, { shouldDirty: true });
    replaceChecklist(defaults.checklist_items);
    replaceQuestions(defaults.interview_questions);
  };

  const handleAddChecklistItem = () => {
    const nextOrder = checklistFields.length + 1;
    appendChecklist({
      item_key: `custom_check_${Date.now()}`,
      label: '',
      group_label: '',
      help_text: '',
      profile_ref_key: null,
      is_active: true,
      display_order: nextOrder,
    });
  };

  const handleAddQuestion = () => {
    const nextOrder = questionFields.length + 1;
    appendQuestion({
      question_key: `custom_question_${Date.now()}`,
      prompt: '',
      help_text: '',
      profile_ref_key: null,
      roles_only: null,
      methods_options: null,
      is_active: true,
      display_order: nextOrder,
    });
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="font-heading text-base font-bold text-text">
            WC Volunteer Interview Form Template
          </h3>
          <p className="mt-1 text-xs text-muted">
            Configure the checklist requirements, interview questions, and interviewer guidance used
            during Step 2 interviews in both My Assignments and the Admin Recruitment Pipeline.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setIsPreviewOpen(true)}
            className="w-full sm:w-auto shrink-0"
          >
            <Eye className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
            Preview Form
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleResetToDefault}
            className="w-full sm:w-auto shrink-0"
          >
            <RotateCcw className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
            Reset to Default WC Form
          </Button>
        </div>
      </div>

      <InterviewFormPreviewDialog
        key={isPreviewOpen ? 'open' : 'closed'}
        isOpen={isPreviewOpen}
        onClose={() => setIsPreviewOpen(false)}
        template={resolveInterviewTemplate(watchedInterviewTemplate)}
      />

      {/* Interviewer Guidance & Ending Note */}
      <div className="space-y-4 rounded-2xl border border-border bg-surface p-5">
        <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
          <div>
            <h4 className="font-heading text-sm font-bold text-text">
              Interviewer Guidance & Closing Note
            </h4>
            <p className="text-xs text-muted">
              Displayed as a collapsible reminder at the top and bottom of the digital interview
              form.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() =>
              setValue('interview_template.guidance_notes', [...(guidanceNotes ?? []), ''], {
                shouldDirty: true,
              })
            }
          >
            <Plus className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
            Add Guidance Tip
          </Button>
        </div>

        <div className="space-y-3">
          {(guidanceNotes ?? []).map((_, index) => (
            <div key={index} className="flex items-start gap-2">
              <div className="flex-1">
                <FormTextareaField
                  label={`Guidance Bullet #${index + 1}`}
                  rows={2}
                  textareaClassName="resize-none"
                  registration={register(`interview_template.guidance_notes.${index}`)}
                  error={templateErrors?.guidance_notes?.[index]?.message}
                />
              </div>
              {(guidanceNotes?.length ?? 0) > 1 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="mt-6 text-danger hover:text-danger"
                  aria-label={`Remove guidance bullet ${index + 1}`}
                  onClick={() =>
                    setValue(
                      'interview_template.guidance_notes',
                      (guidanceNotes ?? []).filter((__, i) => i !== index),
                      { shouldDirty: true },
                    )
                  }
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </div>
          ))}
        </div>

        <FormTextareaField
          label="Ending Reminder Note"
          rows={2}
          textareaClassName="resize-none"
          registration={register('interview_template.ending_note')}
          error={templateErrors?.ending_note?.message}
        />
      </div>

      {/* Checklist Items */}
      <div className="space-y-4">
        <div className="flex flex-col gap-2 rounded-2xl border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h4 className="font-heading text-sm font-bold text-text">
              Requirement Checklist Items ({checklistFields.length})
            </h4>
            <p className="text-xs text-muted">
              Each active item renders with a Yes/No toggle and optional Remarks input.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleAddChecklistItem}
            className="w-full sm:w-auto"
          >
            <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
            Add Checklist Item
          </Button>
        </div>

        {checklistFields.map((fieldItem, index) => {
          const itemErrors = templateErrors?.checklist_items?.[index];
          const currentProfileRef = checklistItems?.[index]?.profile_ref_key ?? '';

          return (
            <div
              key={fieldItem.id}
              className="space-y-3 rounded-2xl border border-border bg-surface p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2.5">
                <div className="flex items-center gap-2">
                  <Badge variant="outline">#{index + 1}</Badge>
                  <span className="font-mono text-xs text-muted">{fieldItem.item_key}</span>
                </div>
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-2 text-xs font-medium text-text">
                    <input
                      type="checkbox"
                      className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
                      {...register(`interview_template.checklist_items.${index}.is_active`)}
                    />
                    Active
                  </label>
                  {checklistFields.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      aria-label={`Remove checklist item ${index + 1}`}
                      className="text-danger hover:text-danger"
                      onClick={() => removeChecklist(index)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <FormInputField
                  label="Checklist Label"
                  registration={register(`interview_template.checklist_items.${index}.label`)}
                  error={itemErrors?.label?.message}
                />
                <FormInputField
                  label="Group Heading (Optional)"
                  placeholder="e.g. Willing to abide by the rules..."
                  registration={register(`interview_template.checklist_items.${index}.group_label`)}
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <FormInputField
                  label="Help Text / Probing Sub-question (Optional)"
                  registration={register(`interview_template.checklist_items.${index}.help_text`)}
                />
                <FormSelectField
                  label="Inline Step 1 Profile Reference"
                  placeholder=""
                  value={currentProfileRef}
                  onChange={(val) =>
                    setValue(
                      `interview_template.checklist_items.${index}.profile_ref_key`,
                      (val || null) as RecruitmentSettingsInput['interview_template'] extends
                        | { checklist_items: Array<{ profile_ref_key?: infer K }> }
                        | undefined
                        ? K
                        : never,
                      { shouldDirty: true },
                    )
                  }
                  options={INTERVIEW_PROFILE_REF_OPTIONS}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Interview Questions */}
      <div className="space-y-4">
        <div className="flex flex-col gap-2 rounded-2xl border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h4 className="font-heading text-sm font-bold text-text">
              Interview Questions ({questionFields.length})
            </h4>
            <p className="text-xs text-muted">
              Open-ended discussion prompts with optional role scoping (e.g. Prayer Coach only) and
              Step 1 profile references.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleAddQuestion}
            className="w-full sm:w-auto"
          >
            <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
            Add Question
          </Button>
        </div>

        {questionFields.map((fieldItem, index) => {
          const qErrors = templateErrors?.interview_questions?.[index];
          const currentRoleScope = interviewQuestions?.[index]?.roles_only?.[0] ?? '';
          const currentProfileRef = interviewQuestions?.[index]?.profile_ref_key ?? '';

          return (
            <div
              key={fieldItem.id}
              className="space-y-3 rounded-2xl border border-border bg-surface p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2.5">
                <div className="flex items-center gap-2">
                  <Badge variant="outline">Q{index + 1}</Badge>
                  <span className="font-mono text-xs text-muted">{fieldItem.question_key}</span>
                  {currentRoleScope && <Badge variant="accent">{currentRoleScope} Only</Badge>}
                </div>
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-2 text-xs font-medium text-text">
                    <input
                      type="checkbox"
                      className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
                      {...register(`interview_template.interview_questions.${index}.is_active`)}
                    />
                    Active
                  </label>
                  {questionFields.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      aria-label={`Remove question ${index + 1}`}
                      className="text-danger hover:text-danger"
                      onClick={() => removeQuestion(index)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </div>

              <FormTextareaField
                label="Question Prompt"
                rows={2}
                textareaClassName="resize-none"
                registration={register(`interview_template.interview_questions.${index}.prompt`)}
                error={qErrors?.prompt?.message}
              />

              <div className="grid gap-3 sm:grid-cols-3">
                <FormInputField
                  label="Help Text / Interviewer Note (Optional)"
                  registration={register(
                    `interview_template.interview_questions.${index}.help_text`,
                  )}
                />
                <FormSelectField
                  label="Role Visibility"
                  placeholder=""
                  value={currentRoleScope}
                  onChange={(val) =>
                    setValue(
                      `interview_template.interview_questions.${index}.roles_only`,
                      val ? [val] : null,
                      { shouldDirty: true },
                    )
                  }
                  options={ROLE_SCOPE_OPTIONS}
                />
                <FormSelectField
                  label="Inline Step 1 Profile Reference"
                  placeholder=""
                  value={currentProfileRef}
                  onChange={(val) =>
                    setValue(
                      `interview_template.interview_questions.${index}.profile_ref_key`,
                      (val || null) as RecruitmentSettingsInput['interview_template'] extends
                        | { interview_questions: Array<{ profile_ref_key?: infer K }> }
                        | undefined
                        ? K
                        : never,
                      { shouldDirty: true },
                    )
                  }
                  options={INTERVIEW_PROFILE_REF_OPTIONS}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
