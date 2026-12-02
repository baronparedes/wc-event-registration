import { zodResolver } from '@hookform/resolvers/zod';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';

import { Button, CheckboxField, Dialog, FormInputField, SectionCard } from '@/components/ui';
import { DynamicFieldValidationRulesSection } from '@/components/ui/DynamicFieldValidationRulesSection';
import { VALIDATION_PATTERNS } from '@/config/constants';
import {
  useAttendanceFieldsQuery,
  useCreateAttendanceFieldMutation,
  useUpdateAttendanceFieldMutation,
} from '@/hooks/domain/attendance-fields';
import {
  ATTENDANCE_FIELD_TYPES,
  ATTENDANCE_FIELD_TYPE_LABELS,
  attendanceFieldTypeHasDateValidation,
  attendanceFieldTypeHasMultiSelectValidation,
  attendanceFieldTypeHasNumberValidation,
  attendanceFieldTypeHasOptions,
  attendanceFieldTypeHasRatingValidation,
  attendanceFieldTypeHasTextValidation,
} from '@/lib/domain/attendance-fields';
import type { AttendanceField, AttendanceFieldTypeEnum } from '@/lib/domain/attendance-fields';
import { VisibilityRuleSection } from '@/pages/admin/events/[id]/fields/components/VisibilityRuleSection';

import { AttendanceFieldTypeSelector } from './AttendanceFieldTypeSelector';

function parseOptionalNumber(value: string | undefined): number | undefined {
  if (value === undefined || value.trim() === '') return undefined;
  const parsed = Number(value);
  return Number.isNaN(parsed) ? undefined : parsed;
}

const attendanceFieldPanelSchema = z
  .object({
    field_key: z
      .string()
      .min(1, 'Field key is required')
      .max(100, 'Field key must be 100 characters or less')
      .regex(
        VALIDATION_PATTERNS.fieldKey,
        'Field key must use only lowercase letters, numbers, and underscores (e.g., table_name)',
      ),
    label: z.string().min(1, 'Field label is required').max(200, 'Field label is too long'),
    field_type: z.enum(ATTENDANCE_FIELD_TYPES),
    is_required: z.boolean(),
    is_active: z.boolean(),
    options: z.array(
      z.object({
        label: z.string().min(1, 'Option label is required'),
        value: z.string().min(1, 'Option value is required'),
      }),
    ),
    val_min_length: z.string().optional(),
    val_max_length: z.string().optional(),
    val_pattern: z.string().optional().or(z.literal('')),
    val_min: z.string().optional(),
    val_max: z.string().optional(),
    val_min_selections: z.string().optional(),
    val_max_selections: z.string().optional(),
    val_min_date: z.string().optional().or(z.literal('')),
    val_max_date: z.string().optional().or(z.literal('')),
    val_visibility_depends_on_field_key: z.string().optional().or(z.literal('')),
    val_visibility_equals_value: z.string().optional().or(z.literal('')),
  })
  .superRefine((values, context) => {
    const parsedMax = parseOptionalNumber(values.val_max);
    if (values.field_type === 'rating' && parsedMax !== undefined) {
      if (!Number.isInteger(parsedMax) || parsedMax < 1 || parsedMax > 10) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Rating scale must be a whole number between 1 and 10.',
          path: ['val_max'],
        });
      }
    }
  });

type AttendanceFieldPanelValues = z.infer<typeof attendanceFieldPanelSchema>;

type AttendanceFieldEditPanelProps = {
  eventId: string;
  field: AttendanceField | null;
  onClose: () => void;
};

const inputClass =
  'w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-text focus:outline-none focus:ring-2 focus:border-primary focus:ring-primary/30 disabled:cursor-not-allowed disabled:bg-surface-subtle disabled:text-muted';

/** Panel for creating or editing an attendance field. Matches the event field panel UX. */
export function AttendanceFieldEditPanel({
  eventId,
  field,
  onClose,
}: AttendanceFieldEditPanelProps) {
  const isEditing = field !== null;
  const { data: allFields = [] } = useAttendanceFieldsQuery(eventId);
  const availableParentFields = allFields.filter((f) => f.field_key !== (field?.field_key ?? ''));

  const createMutation = useCreateAttendanceFieldMutation();
  const updateMutation = useUpdateAttendanceFieldMutation();
  const isPending = createMutation.isPending || updateMutation.isPending;

  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors, isDirty, isValid },
  } = useForm<AttendanceFieldPanelValues>({
    resolver: zodResolver(attendanceFieldPanelSchema),
    mode: 'onChange',
    reValidateMode: 'onChange',
    defaultValues: isEditing
      ? {
          field_key: field.field_key,
          label: field.label,
          field_type: field.field_type,
          is_required: field.is_required,
          is_active: field.is_active,
          options: (field.options ?? []).map((o) => ({ label: o.label, value: o.value })),
          val_min_length:
            field.validation_rules?.min_length !== undefined
              ? String(field.validation_rules.min_length)
              : '',
          val_max_length:
            field.validation_rules?.max_length !== undefined
              ? String(field.validation_rules.max_length)
              : '',
          val_pattern: field.validation_rules?.pattern ?? '',
          val_min:
            field.validation_rules?.min !== undefined ? String(field.validation_rules.min) : '',
          val_max:
            field.validation_rules?.max !== undefined ? String(field.validation_rules.max) : '',
          val_min_selections:
            field.validation_rules?.min_selections !== undefined
              ? String(field.validation_rules.min_selections)
              : '',
          val_max_selections:
            field.validation_rules?.max_selections !== undefined
              ? String(field.validation_rules.max_selections)
              : '',
          val_min_date: field.validation_rules?.min_date ?? '',
          val_max_date: field.validation_rules?.max_date ?? '',
          val_visibility_depends_on_field_key:
            field.validation_rules?.visibility_rule?.depends_on_field_key ?? '',
          val_visibility_equals_value: field.validation_rules?.visibility_rule?.equals_value ?? '',
        }
      : {
          field_key: '',
          label: '',
          field_type: 'text',
          is_required: false,
          is_active: true,
          options: [],
          val_min_length: '',
          val_max_length: '',
          val_pattern: '',
          val_min: '',
          val_max: '',
          val_min_selections: '',
          val_max_selections: '',
          val_min_date: '',
          val_max_date: '',
          val_visibility_depends_on_field_key: '',
          val_visibility_equals_value: '',
        },
  });

  const { fields: optionFields, append, remove } = useFieldArray({ control, name: 'options' });
  const selectedFieldType = useWatch({ control, name: 'field_type' }) as AttendanceFieldTypeEnum;
  const dependsOnFieldKey =
    (useWatch({ control, name: 'val_visibility_depends_on_field_key' }) as string | undefined) ??
    '';
  const showOptions = attendanceFieldTypeHasOptions(selectedFieldType);

  function handleTypeSelect(type: AttendanceFieldTypeEnum) {
    setValue('field_type', type, { shouldDirty: true, shouldValidate: true });
    setValue('options', []);
  }

  async function onSubmit(values: AttendanceFieldPanelValues) {
    const visibilityRule = values.val_visibility_depends_on_field_key
      ? {
          depends_on_field_key: values.val_visibility_depends_on_field_key.trim(),
          equals_value: values.val_visibility_equals_value ?? '',
        }
      : undefined;

    const isRating = attendanceFieldTypeHasRatingValidation(selectedFieldType);
    const minLength = parseOptionalNumber(values.val_min_length);
    const maxLength = parseOptionalNumber(values.val_max_length);
    const minVal = parseOptionalNumber(values.val_min);
    const maxVal = parseOptionalNumber(values.val_max);
    const minSelections = parseOptionalNumber(values.val_min_selections);
    const maxSelections = parseOptionalNumber(values.val_max_selections);

    const validationRules = {
      ...(minLength !== undefined && { min_length: minLength }),
      ...(maxLength !== undefined && { max_length: maxLength }),
      ...(values.val_pattern && { pattern: values.val_pattern }),
      ...(!isRating && minVal !== undefined && { min: minVal }),
      ...(maxVal !== undefined && { max: maxVal }),
      ...(minSelections !== undefined && { min_selections: minSelections }),
      ...(maxSelections !== undefined && { max_selections: maxSelections }),
      ...(values.val_min_date && { min_date: values.val_min_date }),
      ...(values.val_max_date && { max_date: values.val_max_date }),
      ...(visibilityRule && { visibility_rule: visibilityRule }),
    };

    const options = showOptions ? values.options : [];

    try {
      if (isEditing) {
        await updateMutation.mutateAsync({
          id: field.id,
          event_id: eventId,
          label: values.label,
          is_required: values.is_required,
          is_active: values.is_active,
          options,
          validation_rules: validationRules,
        });
        toast.success('Attendance field updated.');
      } else {
        await createMutation.mutateAsync({
          event_id: eventId,
          field_key: values.field_key,
          label: values.label,
          field_type: values.field_type,
          is_required: values.is_required,
          display_order: 0,
          options,
          validation_rules: validationRules,
        });
        toast.success('Attendance field added.');
      }
      onClose();
    } catch (error) {
      let message = 'Something went wrong. Please try again or contact support.';
      if (error instanceof Error) {
        message = error.message;
      }
      toast.error(message);
    }
  }

  const canSave = isDirty && isValid && !isPending;
  const disabledHint = (() => {
    if (isPending) return 'Save in progress.';
    if (errors.field_key?.message) return `Field Key: ${errors.field_key.message}`;
    if (errors.label?.message) return `Field Label: ${errors.label.message}`;
    if (!isDirty) return 'Make at least one change to enable saving.';
    if (!isValid) return 'Fix the validation errors above.';
    return null;
  })();

  return (
    <Dialog isOpen onClose={onClose} size="2xl">
      <Dialog.Header showCloseButton>
        <Dialog.Title>{isEditing ? 'Edit Attendance Field' : 'Add Attendance Field'}</Dialog.Title>
      </Dialog.Header>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSubmit(onSubmit)(e).catch(console.error);
        }}
      >
        <Dialog.Body scrollable className="space-y-5">
          {/* Field Type */}
          {!isEditing ? (
            <SectionCard title="Field Type">
              <AttendanceFieldTypeSelector
                value={selectedFieldType}
                onChange={handleTypeSelect}
                error={errors.field_type?.message}
              />
            </SectionCard>
          ) : (
            <div className="rounded-lg border border-border bg-background px-4 py-3">
              <p className="text-xs text-muted">Field Type</p>
              <p className="mt-0.5 text-sm font-medium text-text">
                {ATTENDANCE_FIELD_TYPE_LABELS[field.field_type] ?? field.field_type}
                <span className="ml-2 text-xs text-muted">(cannot be changed after creation)</span>
              </p>
            </div>
          )}

          {/* Field Details */}
          <SectionCard title="Field Details">
            <div className="space-y-4">
              {!isEditing ? (
                <FormInputField
                  id="field_key"
                  label="Field Key"
                  registration={register('field_key')}
                  error={errors.field_key?.message}
                  required
                  placeholder="e.g., table_number"
                  helperText="Lowercase letters, numbers, and underscores only. Cannot be changed after creation."
                />
              ) : (
                <div className="space-y-1">
                  <p className="text-xs font-medium text-text">Field Key</p>
                  <p className="rounded-md border border-border bg-surface-subtle px-3 py-2 text-sm text-text">
                    {field.field_key}
                    <span className="ml-2 text-xs text-muted">(cannot be changed)</span>
                  </p>
                </div>
              )}

              <FormInputField
                id="label"
                label="Label"
                registration={register('label')}
                error={errors.label?.message}
                required
                placeholder="e.g., Table Number"
              />

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <CheckboxField
                  id="is_required"
                  label="Required"
                  description="Administrators must provide a value for this field."
                  registration={register('is_required')}
                />
                <CheckboxField
                  id="is_active"
                  label="Active"
                  description="Show this field when collecting attendance."
                  registration={register('is_active')}
                />
              </div>
            </div>
          </SectionCard>

          {/* Options */}
          {showOptions && (
            <SectionCard title="Options" subtitle="Define the choices available for this field.">
              <div className="space-y-3">
                {optionFields.length === 0 && (
                  <p className="text-sm text-muted">
                    No options added yet. Add at least one option.
                  </p>
                )}
                {optionFields.map((optField, index) => (
                  <div
                    key={optField.id}
                    className="rounded-xl border border-border bg-background/60 p-4 shadow-xs"
                  >
                    <div className="flex items-center justify-between gap-3 border-b border-border/70 pb-3">
                      <p className="text-sm font-semibold text-text">Option {index + 1}</p>
                      <button
                        type="button"
                        onClick={() => remove(index)}
                        className="text-sm text-red-500 hover:text-red-700"
                      >
                        Remove
                      </button>
                    </div>
                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                      <label className="space-y-1">
                        <span className="block text-xs text-muted">Display label</span>
                        <input
                          {...register(`options.${index}.label`)}
                          placeholder="e.g., Table A"
                          className={inputClass}
                        />
                        {errors.options?.[index]?.label && (
                          <p className="text-xs text-red-600">
                            {errors.options[index].label.message}
                          </p>
                        )}
                      </label>
                      <label className="space-y-1">
                        <span className="block text-xs text-muted">Stored value</span>
                        <input
                          {...register(`options.${index}.value`)}
                          placeholder="e.g., table_a"
                          className={inputClass}
                        />
                        {errors.options?.[index]?.value && (
                          <p className="text-xs text-red-600">
                            {errors.options[index].value.message}
                          </p>
                        )}
                      </label>
                    </div>
                  </div>
                ))}
                <Button
                  type="button"
                  variant="primaryOutline"
                  onClick={() => append({ label: '', value: '' })}
                >
                  Add Option
                </Button>
              </div>
            </SectionCard>
          )}

          {/* Validation Rules */}
          <DynamicFieldValidationRulesSection
            showTextValidation={attendanceFieldTypeHasTextValidation(selectedFieldType)}
            showNumberValidation={attendanceFieldTypeHasNumberValidation(selectedFieldType)}
            showRatingValidation={attendanceFieldTypeHasRatingValidation(selectedFieldType)}
            showMultiSelectValidation={attendanceFieldTypeHasMultiSelectValidation(
              selectedFieldType,
            )}
            showDateValidation={attendanceFieldTypeHasDateValidation(selectedFieldType)}
            register={register}
          />

          {/* Conditional Visibility */}
          <VisibilityRuleSection
            availableParentFields={availableParentFields}
            dependsOnFieldKey={dependsOnFieldKey}
            register={register}
          />
        </Dialog.Body>

        {/* Footer */}
        <Dialog.Footer className="flex-col items-stretch sm:flex-row sm:items-center sm:justify-end">
          {!canSave && disabledHint && (
            <p
              className="text-right text-xs text-amber-700 sm:mr-auto"
              role="status"
              aria-live="polite"
            >
              {disabledHint}
            </p>
          )}
          <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-2.5 sm:gap-3 [&>button]:w-full sm:[&>button]:w-auto">
            <Button
              type="button"
              variant="primaryOutline"
              size="md"
              onClick={onClose}
              disabled={isPending}
            >
              Cancel
            </Button>
            <Button type="submit" variant="default" size="md" disabled={!canSave}>
              {(() => {
                if (isPending) return 'Saving...';
                return isEditing ? 'Save Changes' : 'Add Field';
              })()}
            </Button>
          </div>
        </Dialog.Footer>
      </form>
    </Dialog>
  );
}
