import { useState } from 'react';

import { ClipboardCheck, Eye, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { type Control, type UseFormSetValue, useWatch } from 'react-hook-form';

import { Badge, Button, FormInputField, FormSelectField, FormTextareaField } from '@/components/ui';
import {
  DEFAULT_EVALUATION_TEMPLATES,
  type EvaluationTemplateConfig,
  type EvaluationTemplatesMap,
  RECRUITMENT_ROLES,
  type RecruitmentRole,
  type RecruitmentSettingsInput,
  createBlankEvaluationTemplateForRole,
} from '@/lib/domain/recruitment';

import { EvaluationFormPreviewDialog } from './EvaluationFormPreviewDialog';

interface EvaluationTemplatesTabProps {
  control: Control<RecruitmentSettingsInput>;
  setValue: UseFormSetValue<RecruitmentSettingsInput>;
}

const ROMAN_NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

export function EvaluationTemplatesTab({ control, setValue }: EvaluationTemplatesTabProps) {
  const [selectedRole, setSelectedRole] = useState<RecruitmentRole>('Prayer Coach');
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);

  const watchedTemplates = useWatch({
    control,
    name: 'evaluation_templates',
  });

  const templatesMap: EvaluationTemplatesMap = watchedTemplates ?? {};
  const currentTemplate: EvaluationTemplateConfig | undefined = templatesMap[selectedRole];

  const updateCurrentTemplate = (
    updater: (prev: EvaluationTemplateConfig) => EvaluationTemplateConfig,
  ) => {
    if (!currentTemplate) return;
    const nextMap: EvaluationTemplatesMap = {
      ...templatesMap,
      [selectedRole]: updater(currentTemplate),
    };
    setValue('evaluation_templates', nextMap, { shouldDirty: true, shouldValidate: true });
  };

  const defaultTemplateForRole = DEFAULT_EVALUATION_TEMPLATES[selectedRole];

  const handleCreateTemplateForRole = () => {
    const template = defaultTemplateForRole
      ? structuredClone(defaultTemplateForRole)
      : createBlankEvaluationTemplateForRole(selectedRole);
    setValue(
      'evaluation_templates',
      {
        ...templatesMap,
        [selectedRole]: template,
      },
      { shouldDirty: true, shouldValidate: true },
    );
  };

  const handleResetRoleDefault = () => {
    if (!defaultTemplateForRole) return;
    setValue(
      'evaluation_templates',
      {
        ...templatesMap,
        [selectedRole]: structuredClone(defaultTemplateForRole),
      },
      { shouldDirty: true, shouldValidate: true },
    );
  };

  const handleRemoveTemplateForRole = () => {
    const nextMap: EvaluationTemplatesMap = { ...templatesMap };
    delete nextMap[selectedRole];
    setValue('evaluation_templates', nextMap, { shouldDirty: true, shouldValidate: true });
  };

  const roleOptions = RECRUITMENT_ROLES.map((role) => ({
    value: role,
    label: templatesMap[role] ? `${role} (Configured)` : `${role} (Not Configured)`,
  }));

  return (
    <div className="space-y-6">
      {/* Role Selector Header */}
      <div className="rounded-2xl border border-border bg-surface p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <ClipboardCheck className="h-4 w-4 text-primary" />
              <h2 className="text-base font-bold text-text">Step 5 Role Evaluation Forms</h2>
            </div>
            <p className="text-xs text-muted">
              Each volunteer role can have its own evaluation rubric, sections, NA rules, and
              metadata fields. Changes apply to new evaluations; submitted evaluations preserve
              their template snapshot.
            </p>
          </div>

          <div className="w-full sm:w-72 shrink-0">
            <FormSelectField
              label="Ministry Role"
              placeholder=""
              value={selectedRole}
              onChange={(val) => setSelectedRole(val as RecruitmentRole)}
              options={roleOptions}
            />
          </div>
        </div>
      </div>

      {!currentTemplate ? (
        <div className="rounded-2xl border border-dashed border-border bg-surface p-8 text-center">
          <ClipboardCheck className="mx-auto h-9 w-9 text-muted" />
          <h3 className="mt-3 text-base font-semibold text-text">
            No Evaluation Template for {selectedRole} Yet
          </h3>
          <p className="mx-auto mt-1 max-w-md text-xs text-muted">
            Create an evaluation template for <strong>{selectedRole}</strong> to enable the Step 5
            Evaluation Form wizard for {selectedRole} candidates.
          </p>
          <div className="mt-4">
            <Button type="button" onClick={handleCreateTemplateForRole}>
              <Plus className="mr-1.5 h-4 w-4" />
              Create Evaluation Template for {selectedRole}
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Template Metadata & Actions */}
          <div className="rounded-2xl border border-border bg-surface p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-text">{selectedRole} Template</h3>
                <Badge variant="default">Configured</Badge>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsPreviewOpen(true)}
                >
                  <Eye className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                  Preview Form
                </Button>
                {defaultTemplateForRole ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleResetRoleDefault}
                  >
                    <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                    Reset to Default
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleRemoveTemplateForRole}
                    className="text-danger"
                  >
                    <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                    Remove Role Template
                  </Button>
                )}
              </div>
            </div>

            <FormInputField
              label="Form Title"
              value={currentTemplate.title}
              onChange={(e) =>
                updateCurrentTemplate((prev) => ({ ...prev, title: e.target.value }))
              }
            />

            {/* Guidance Notes */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-text">Evaluator Guidance Notes</span>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() =>
                    updateCurrentTemplate((prev) => ({
                      ...prev,
                      guidance_notes: [...prev.guidance_notes, 'New guidance note'],
                    }))
                  }
                >
                  <Plus className="mr-1 h-3 w-3" />
                  Add Note
                </Button>
              </div>
              {currentTemplate.guidance_notes.map((note, idx) => (
                <div key={idx} className="flex items-start gap-2">
                  <div className="flex-1">
                    <FormTextareaField
                      rows={2}
                      value={note}
                      aria-label={`Guidance note ${idx + 1}`}
                      onChange={(e) =>
                        updateCurrentTemplate((prev) => ({
                          ...prev,
                          guidance_notes: prev.guidance_notes.map((n, i) =>
                            i === idx ? e.target.value : n,
                          ),
                        }))
                      }
                    />
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      updateCurrentTemplate((prev) => ({
                        ...prev,
                        guidance_notes: prev.guidance_notes.filter((_, i) => i !== idx),
                      }))
                    }
                    aria-label={`Remove guidance note ${idx + 1}`}
                    className="mt-1 shrink-0 text-danger"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          </div>

          {/* Role Metadata Fields */}
          <div className="rounded-2xl border border-border bg-surface p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-text">Session Metadata Fields</h3>
                <p className="text-xs text-muted">
                  Optional extra header fields for this role (e.g., Number of Visitors for Prayer
                  Coach).
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  updateCurrentTemplate((prev) => {
                    const nextOrder = prev.metadata_fields.length + 1;
                    return {
                      ...prev,
                      metadata_fields: [
                        ...prev.metadata_fields,
                        {
                          field_key: `meta_field_${Date.now()}`,
                          label: 'New Field',
                          field_type: 'text',
                          placeholder: '',
                          is_required: false,
                          is_active: true,
                          display_order: nextOrder,
                        },
                      ],
                    };
                  })
                }
              >
                <Plus className="mr-1.5 h-3.5 w-3.5" />
                Add Metadata Field
              </Button>
            </div>

            {currentTemplate.metadata_fields.length === 0 ? (
              <p className="text-xs text-muted">
                No extra metadata fields configured for this role.
              </p>
            ) : (
              <div className="space-y-2.5">
                {currentTemplate.metadata_fields.map((field, idx) => (
                  <div
                    key={field.field_key}
                    className="grid gap-3 rounded-xl border border-border bg-background p-3 sm:grid-cols-12 sm:items-end"
                  >
                    <div className="sm:col-span-5">
                      <FormInputField
                        label="Field Label"
                        value={field.label}
                        onChange={(e) =>
                          updateCurrentTemplate((prev) => ({
                            ...prev,
                            metadata_fields: prev.metadata_fields.map((f, i) =>
                              i === idx ? { ...f, label: e.target.value } : f,
                            ),
                          }))
                        }
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <FormSelectField
                        label="Type"
                        placeholder=""
                        value={field.field_type}
                        onChange={(val) =>
                          updateCurrentTemplate((prev) => ({
                            ...prev,
                            metadata_fields: prev.metadata_fields.map((f, i) => {
                              if (i !== idx) return f;
                              const nextType = val as
                                | 'text'
                                | 'number'
                                | 'textarea'
                                | 'multi_select'
                                | 'checkbox';
                              return {
                                ...f,
                                field_type: nextType,
                                ...(nextType === 'multi_select' &&
                                (!f.options || f.options.length === 0)
                                  ? { options: ['Option 1'], default_values: [] }
                                  : {}),
                              };
                            }),
                          }))
                        }
                        options={[
                          { value: 'text', label: 'Text' },
                          { value: 'number', label: 'Number' },
                          { value: 'textarea', label: 'Long Text' },
                          { value: 'multi_select', label: 'Multi-Select' },
                          { value: 'checkbox', label: 'Checkbox' },
                        ]}
                      />
                    </div>
                    <div className="flex items-center gap-4 sm:col-span-3 sm:pb-2">
                      <label className="inline-flex items-center gap-1.5 text-xs text-text cursor-pointer">
                        <input
                          type="checkbox"
                          checked={field.is_active}
                          onChange={(e) =>
                            updateCurrentTemplate((prev) => ({
                              ...prev,
                              metadata_fields: prev.metadata_fields.map((f, i) =>
                                i === idx ? { ...f, is_active: e.target.checked } : f,
                              ),
                            }))
                          }
                          className="h-4 w-4 rounded border-border accent-primary"
                        />
                        Active
                      </label>
                      <label className="inline-flex items-center gap-1.5 text-xs text-text cursor-pointer">
                        <input
                          type="checkbox"
                          checked={field.is_required}
                          onChange={(e) =>
                            updateCurrentTemplate((prev) => ({
                              ...prev,
                              metadata_fields: prev.metadata_fields.map((f, i) =>
                                i === idx ? { ...f, is_required: e.target.checked } : f,
                              ),
                            }))
                          }
                          className="h-4 w-4 rounded border-border accent-primary"
                        />
                        Required
                      </label>
                    </div>
                    <div className="sm:col-span-1 sm:flex sm:justify-end">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        aria-label={`Remove metadata field ${field.label}`}
                        onClick={() =>
                          updateCurrentTemplate((prev) => ({
                            ...prev,
                            metadata_fields: prev.metadata_fields.filter((_, i) => i !== idx),
                          }))
                        }
                        className="text-danger"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>

                    {field.field_type === 'multi_select' &&
                      (() => {
                        const fieldOptions = field.options ?? [];
                        const fieldDefaults = field.default_values ?? [];
                        return (
                          <div className="sm:col-span-12 space-y-2 border-t border-border pt-3">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-text">
                                Options ({fieldOptions.length})
                              </span>
                              <Button
                                type="button"
                                variant="outline"
                                size="xs"
                                onClick={() =>
                                  updateCurrentTemplate((prev) => ({
                                    ...prev,
                                    metadata_fields: prev.metadata_fields.map((f, i) =>
                                      i === idx
                                        ? {
                                            ...f,
                                            options: [
                                              ...fieldOptions,
                                              `Option ${fieldOptions.length + 1}`,
                                            ],
                                          }
                                        : f,
                                    ),
                                  }))
                                }
                              >
                                <Plus className="mr-1 h-3 w-3" />
                                Add Option
                              </Button>
                            </div>

                            <div className="space-y-2">
                              {fieldOptions.map((option, optIdx) => {
                                const isDefault = fieldDefaults.includes(option);
                                return (
                                  <div
                                    key={`${field.field_key}-opt-${optIdx}`}
                                    className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-2 sm:flex-row sm:items-center"
                                  >
                                    <div className="flex-1">
                                      <FormInputField
                                        value={option}
                                        aria-label={`${field.label} option ${optIdx + 1}`}
                                        onChange={(e) => {
                                          const nextOption = e.target.value;
                                          updateCurrentTemplate((prev) => ({
                                            ...prev,
                                            metadata_fields: prev.metadata_fields.map((f, i) => {
                                              if (i !== idx) return f;
                                              const nextOptions = fieldOptions.map((o, oi) =>
                                                oi === optIdx ? nextOption : o,
                                              );
                                              const nextDefaults = fieldDefaults.map((d) =>
                                                d === option ? nextOption : d,
                                              );
                                              return {
                                                ...f,
                                                options: nextOptions,
                                                default_values: nextDefaults,
                                              };
                                            }),
                                          }));
                                        }}
                                      />
                                    </div>
                                    <div className="flex items-center gap-3 shrink-0">
                                      <label className="inline-flex items-center gap-1.5 text-xs text-text cursor-pointer">
                                        <input
                                          type="checkbox"
                                          checked={isDefault}
                                          onChange={(e) =>
                                            updateCurrentTemplate((prev) => ({
                                              ...prev,
                                              metadata_fields: prev.metadata_fields.map((f, i) => {
                                                if (i !== idx) return f;
                                                const nextDefaults = e.target.checked
                                                  ? Array.from(new Set([...fieldDefaults, option]))
                                                  : fieldDefaults.filter((d) => d !== option);
                                                return { ...f, default_values: nextDefaults };
                                              }),
                                            }))
                                          }
                                          className="h-4 w-4 rounded border-border accent-primary"
                                        />
                                        Pre-selected
                                      </label>
                                      <Button
                                        type="button"
                                        variant="outline"
                                        size="xs"
                                        disabled={fieldOptions.length <= 1}
                                        aria-label={`Remove option ${option}`}
                                        onClick={() =>
                                          updateCurrentTemplate((prev) => ({
                                            ...prev,
                                            metadata_fields: prev.metadata_fields.map((f, i) =>
                                              i === idx
                                                ? {
                                                    ...f,
                                                    options: fieldOptions.filter(
                                                      (_, oi) => oi !== optIdx,
                                                    ),
                                                    default_values: fieldDefaults.filter(
                                                      (d) => d !== option,
                                                    ),
                                                  }
                                                : f,
                                            ),
                                          }))
                                        }
                                        className="text-danger"
                                      >
                                        <Trash2 className="h-3 w-3" />
                                      </Button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })()}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Evaluation Sections & Criteria */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-text">Evaluation Sections & Criteria</h3>
                <p className="text-xs text-muted">
                  Each criterion is rated 1–4. Enable &ldquo;Allow NA&rdquo; on sections whose items
                  can be skipped without affecting the average score.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  updateCurrentTemplate((prev) => {
                    const nextIndex = prev.sections.length;
                    const secKey = `section_${Date.now()}`;
                    return {
                      ...prev,
                      sections: [
                        ...prev.sections,
                        {
                          section_key: secKey,
                          roman_numeral: ROMAN_NUMERALS[nextIndex] ?? String(nextIndex + 1),
                          title: 'NEW SECTION',
                          allow_na: false,
                          is_active: true,
                          display_order: nextIndex + 1,
                          items: [
                            {
                              item_key: `${secKey}_item_1`,
                              label: 'New criterion item',
                              is_active: true,
                              display_order: 1,
                            },
                          ],
                        },
                      ],
                    };
                  })
                }
              >
                <Plus className="mr-1.5 h-3.5 w-3.5" />
                Add Section
              </Button>
            </div>

            {currentTemplate.sections.map((section, sectionIdx) => (
              <div
                key={section.section_key}
                className="rounded-2xl border border-border bg-surface p-4 sm:p-5 space-y-4"
              >
                <div className="grid gap-3 sm:grid-cols-12 sm:items-end">
                  <div className="sm:col-span-2">
                    <FormInputField
                      label="Numeral"
                      value={section.roman_numeral}
                      onChange={(e) =>
                        updateCurrentTemplate((prev) => ({
                          ...prev,
                          sections: prev.sections.map((s, i) =>
                            i === sectionIdx ? { ...s, roman_numeral: e.target.value } : s,
                          ),
                        }))
                      }
                    />
                  </div>
                  <div className="sm:col-span-5">
                    <FormInputField
                      label="Section Title"
                      value={section.title}
                      onChange={(e) =>
                        updateCurrentTemplate((prev) => ({
                          ...prev,
                          sections: prev.sections.map((s, i) =>
                            i === sectionIdx ? { ...s, title: e.target.value } : s,
                          ),
                        }))
                      }
                    />
                  </div>
                  <div className="flex items-center gap-4 sm:col-span-4 sm:pb-2">
                    <label className="inline-flex items-center gap-1.5 text-xs text-text cursor-pointer">
                      <input
                        type="checkbox"
                        checked={section.allow_na}
                        onChange={(e) =>
                          updateCurrentTemplate((prev) => ({
                            ...prev,
                            sections: prev.sections.map((s, i) =>
                              i === sectionIdx ? { ...s, allow_na: e.target.checked } : s,
                            ),
                          }))
                        }
                        className="h-4 w-4 rounded border-border accent-primary"
                      />
                      Allow NA
                    </label>
                    <label className="inline-flex items-center gap-1.5 text-xs text-text cursor-pointer">
                      <input
                        type="checkbox"
                        checked={section.is_active}
                        onChange={(e) =>
                          updateCurrentTemplate((prev) => ({
                            ...prev,
                            sections: prev.sections.map((s, i) =>
                              i === sectionIdx ? { ...s, is_active: e.target.checked } : s,
                            ),
                          }))
                        }
                        className="h-4 w-4 rounded border-border accent-primary"
                      />
                      Active
                    </label>
                  </div>
                  <div className="sm:col-span-1 sm:flex sm:justify-end">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={currentTemplate.sections.length <= 1}
                      aria-label={`Remove section ${section.title}`}
                      onClick={() =>
                        updateCurrentTemplate((prev) => ({
                          ...prev,
                          sections: prev.sections.filter((_, i) => i !== sectionIdx),
                        }))
                      }
                      className="text-danger"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>

                {/* Section Criteria */}
                <div className="space-y-2 border-t border-border pt-3">
                  {section.items.map((item, itemIdx) => (
                    <div
                      key={item.item_key}
                      className="flex flex-col gap-2 rounded-xl border border-border bg-background p-2.5 sm:flex-row sm:items-center"
                    >
                      <span className="text-xs font-semibold text-muted w-6 shrink-0">
                        {itemIdx + 1})
                      </span>
                      <div className="flex-1">
                        <FormInputField
                          value={item.label}
                          aria-label={`${section.title} criterion ${itemIdx + 1}`}
                          onChange={(e) =>
                            updateCurrentTemplate((prev) => ({
                              ...prev,
                              sections: prev.sections.map((s, si) =>
                                si === sectionIdx
                                  ? {
                                      ...s,
                                      items: s.items.map((it, ii) =>
                                        ii === itemIdx ? { ...it, label: e.target.value } : it,
                                      ),
                                    }
                                  : s,
                              ),
                            }))
                          }
                        />
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <label className="inline-flex items-center gap-1.5 text-xs text-text cursor-pointer">
                          <input
                            type="checkbox"
                            checked={item.is_active}
                            onChange={(e) =>
                              updateCurrentTemplate((prev) => ({
                                ...prev,
                                sections: prev.sections.map((s, si) =>
                                  si === sectionIdx
                                    ? {
                                        ...s,
                                        items: s.items.map((it, ii) =>
                                          ii === itemIdx
                                            ? { ...it, is_active: e.target.checked }
                                            : it,
                                        ),
                                      }
                                    : s,
                                ),
                              }))
                            }
                            className="h-4 w-4 rounded border-border accent-primary"
                          />
                          Active
                        </label>
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          disabled={section.items.length <= 1}
                          aria-label={`Remove criterion ${itemIdx + 1}`}
                          onClick={() =>
                            updateCurrentTemplate((prev) => ({
                              ...prev,
                              sections: prev.sections.map((s, si) =>
                                si === sectionIdx
                                  ? {
                                      ...s,
                                      items: s.items.filter((_, ii) => ii !== itemIdx),
                                    }
                                  : s,
                              ),
                            }))
                          }
                          className="text-danger"
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    </div>
                  ))}

                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() =>
                      updateCurrentTemplate((prev) => ({
                        ...prev,
                        sections: prev.sections.map((s, si) =>
                          si === sectionIdx
                            ? {
                                ...s,
                                items: [
                                  ...s.items,
                                  {
                                    item_key: `${s.section_key}_${Date.now()}`,
                                    label: 'New criterion',
                                    is_active: true,
                                    display_order: s.items.length + 1,
                                  },
                                ],
                              }
                            : s,
                        ),
                      }))
                    }
                  >
                    <Plus className="mr-1 h-3 w-3" />
                    Add Criterion to {section.title}
                  </Button>
                </div>
              </div>
            ))}
          </div>

          {/* Recommendation Bands Reference */}
          <div className="rounded-2xl border border-border bg-surface p-5 space-y-3">
            <h3 className="text-sm font-bold text-text">Recommendation Score Bands</h3>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {currentTemplate.recommendation_bands.map((band) => (
                <div
                  key={band.code}
                  className="rounded-xl border border-border bg-background p-3 text-xs"
                >
                  <div className="font-semibold text-text">{band.label}</div>
                  <div className="mt-0.5 text-muted">
                    {band.min_score.toFixed(2)} – {band.max_score.toFixed(2)}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <EvaluationFormPreviewDialog
            key={`${selectedRole}-${isPreviewOpen ? 'open' : 'closed'}`}
            isOpen={isPreviewOpen}
            onClose={() => setIsPreviewOpen(false)}
            role={selectedRole}
            template={currentTemplate}
          />
        </div>
      )}
    </div>
  );
}
