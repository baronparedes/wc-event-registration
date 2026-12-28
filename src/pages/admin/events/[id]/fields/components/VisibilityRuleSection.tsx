import type { FieldValues, Path, UseFormRegister } from 'react-hook-form';

import { FormInputField, FormSelectField } from '@/components/ui';
import { SectionCard } from '@/components/ui/SectionCard';

export interface VisibilityRuleSectionProps<TFieldValues extends FieldValues = FieldValues> {
  isLocked?: boolean;
  availableParentFields: Array<{ field_key: string; label: string }>;
  dependsOnFieldKey: string;
  register: UseFormRegister<TFieldValues>;
}

/** Section for setting conditional field visibility rules. */
export function VisibilityRuleSection<TFieldValues extends FieldValues = FieldValues>({
  isLocked = false,
  availableParentFields,
  dependsOnFieldKey,
  register,
}: VisibilityRuleSectionProps<TFieldValues>) {
  const hasParentSelected = Boolean(dependsOnFieldKey && dependsOnFieldKey.trim().length > 0);
  const parentFieldOptions = availableParentFields.map((f) => ({
    value: f.field_key,
    label: `${f.label} (${f.field_key})`,
  }));

  return (
    <SectionCard
      title="Conditional Visibility"
      subtitle="Only show this field when a specific option or answer is selected in another field."
    >
      <div className="space-y-4">
        <FormSelectField
          id="val_visibility_depends_on_field_key"
          label="Depends On Field"
          value={dependsOnFieldKey}
          disabled={isLocked || availableParentFields.length === 0}
          registration={register('val_visibility_depends_on_field_key' as Path<TFieldValues>)}
          options={parentFieldOptions}
          placeholder="-- Always Visible (No Dependency) --"
          helperText={
            availableParentFields.length === 0
              ? 'No other fields are available in this event yet to depend on.'
              : undefined
          }
        />

        {hasParentSelected && (
          <FormInputField
            id="val_visibility_equals_value"
            label="When Value Equals"
            type="text"
            disabled={isLocked}
            placeholder="e.g., Others"
            registration={register('val_visibility_equals_value' as Path<TFieldValues>)}
            helperText="This field will only be shown when the parent field equals this value (case-insensitive & trimmed)."
          />
        )}
      </div>
    </SectionCard>
  );
}
