import {
  type DynamicFieldLike,
  type DynamicFieldResponseValues,
  getFieldDefinition,
} from '@/lib/domain/dynamic-fields';
import type { AdminEventField, EventSlotAvailabilityField } from '@/lib/domain/event-fields';
import type { FormField } from '@/lib/domain/forms';
import {
  buildRemainingSlotsByFieldOption,
  buildRemainingSlotsByRoleByFieldOption,
} from '@/pages/events/[slug]/register/hooks/registrationFieldUtils';

export type PreviewRespondentMode = 'member' | 'guest';

const DEFAULT_MEMBER_ROLES = [
  'Prayer Coach',
  'Backroom Support',
  'IMT Support',
  'VMT Support',
  'OIC',
  'Usher',
] as const;

export function filterActiveFormFieldsForPreview(
  fields: FormField[],
  mode: PreviewRespondentMode,
): FormField[] {
  return [...fields]
    .filter((field) => {
      if (!field.is_active) return false;
      if (mode === 'member') {
        return field.field_applicability === 'all' || field.field_applicability === 'member_only';
      }
      return field.field_applicability === 'all' || field.field_applicability === 'public_only';
    })
    .sort((a, b) => a.display_order - b.display_order);
}

export function filterActiveEventFieldsForPreview(
  fields: AdminEventField[],
  mode: PreviewRespondentMode,
): AdminEventField[] {
  return [...fields]
    .filter((field) => {
      if (!field.is_active) return false;
      if (mode === 'member') {
        return field.applicability === 'both' || field.applicability === 'members';
      }
      return field.applicability === 'both' || field.applicability === 'guests';
    })
    .sort((a, b) => a.display_order - b.display_order);
}

/**
 * Extracts distinct roles configured in `max_slots_role_allotments` across event fields,
 * combined with standard volunteer roles so admins can simulate role-based capacities.
 */
export function extractPreviewMemberRoles(fields: AdminEventField[]): string[] {
  const seen = new Map<string, string>();

  for (const field of fields) {
    const allotmentsMap = field.validation_rules?.max_slots_role_allotments;
    if (!allotmentsMap) continue;

    for (const entries of Object.values(allotmentsMap)) {
      for (const entry of entries) {
        const trimmed = entry.role.trim();
        if (!trimmed || trimmed === '*') continue;
        const normalized = trimmed.toLowerCase();
        if (!seen.has(normalized)) {
          seen.set(normalized, trimmed);
        }
      }
    }
  }

  for (const role of DEFAULT_MEMBER_ROLES) {
    const normalized = role.toLowerCase();
    if (!seen.has(normalized)) {
      seen.set(normalized, role);
    }
  }

  return Array.from(seen.values());
}

/**
 * Checks whether any event field has role-based slot allotments configured.
 */
export function hasRoleAllotmentsConfigured(fields: AdminEventField[]): boolean {
  return fields.some((field) => {
    const allotmentsMap = field.validation_rules?.max_slots_role_allotments;
    if (!allotmentsMap) return false;
    return Object.values(allotmentsMap).some((entries) =>
      entries.some((entry) => entry.role.trim() !== '' && entry.role.trim() !== '*'),
    );
  });
}

/**
 * Builds remaining slot maps for preview. Uses live slot availability when present
 * (e.g., published events), and falls back to configured `max_slots` / `max_slots_role_allotments`
 * so draft events still render slot capacity badges accurately.
 */
export function buildPreviewSlotMaps(
  fields: AdminEventField[],
  liveSlotFields?: EventSlotAvailabilityField[],
): {
  remainingSlotsByFieldOption: Record<string, Record<string, number>>;
  remainingSlotsByRoleByFieldOption: Record<string, Record<string, Record<string, number>>>;
} {
  if (liveSlotFields && liveSlotFields.length > 0) {
    return {
      remainingSlotsByFieldOption: buildRemainingSlotsByFieldOption(liveSlotFields),
      remainingSlotsByRoleByFieldOption: buildRemainingSlotsByRoleByFieldOption(liveSlotFields),
    };
  }

  const remainingSlotsByFieldOption: Record<string, Record<string, number>> = {};
  const remainingSlotsByRoleByFieldOption: Record<
    string,
    Record<string, Record<string, number>>
  > = {};

  for (const field of fields) {
    const maxSlots = field.validation_rules?.max_slots;
    const roleAllotments = field.validation_rules?.max_slots_role_allotments;

    if (maxSlots && Object.keys(maxSlots).length > 0) {
      remainingSlotsByFieldOption[field.field_key] = { ...maxSlots };
    }

    if (roleAllotments && Object.keys(roleAllotments).length > 0) {
      const byOption: Record<string, Record<string, number>> = {};
      const derivedTotals: Record<string, number> = {
        ...(remainingSlotsByFieldOption[field.field_key] ?? {}),
      };

      for (const [optionValue, entries] of Object.entries(roleAllotments)) {
        const byRole: Record<string, number> = {};
        let total = 0;

        for (const entry of entries) {
          const normalizedRole = entry.role.trim().toLowerCase();
          if (!normalizedRole) continue;
          byRole[normalizedRole] = entry.alloted_slots;
          total += entry.alloted_slots;
        }

        if (Object.keys(byRole).length > 0) {
          byOption[optionValue] = byRole;
          if (derivedTotals[optionValue] === undefined) {
            derivedTotals[optionValue] = total;
          }
        }
      }

      if (Object.keys(byOption).length > 0) {
        remainingSlotsByRoleByFieldOption[field.field_key] = byOption;
        remainingSlotsByFieldOption[field.field_key] = derivedTotals;
      }
    }
  }

  return { remainingSlotsByFieldOption, remainingSlotsByRoleByFieldOption };
}

/**
 * Validates that selected choice options still have remaining slots for the
 * given member role (if role-based or overall capacity is configured).
 */
export function findCapacityValidationErrors(
  visibleFields: DynamicFieldLike[],
  values: DynamicFieldResponseValues,
  memberRole?: string,
  remainingSlotsByFieldOption?: Record<string, Record<string, number>>,
  remainingSlotsByRoleByFieldOption?: Record<string, Record<string, Record<string, number>>>,
): Array<{ fieldKey: string; message: string }> {
  const errors: Array<{ fieldKey: string; message: string }> = [];
  const normalizedRole = memberRole?.split('/')[0]?.trim().toLowerCase() || null;

  for (const field of visibleFields) {
    if (
      field.field_type !== 'select' &&
      field.field_type !== 'radio' &&
      field.field_type !== 'multi_select' &&
      field.field_type !== 'multi_select_toggle'
    ) {
      continue;
    }

    const rawValue = values[field.field_key];
    let selectedValues: string[] = [];

    if (typeof rawValue === 'string' && rawValue.trim() !== '') {
      selectedValues = [rawValue];
    } else if (Array.isArray(rawValue)) {
      selectedValues = rawValue.map(String).filter((entry) => entry.trim() !== '');
    } else if (rawValue && typeof rawValue === 'object') {
      selectedValues = Object.keys(rawValue as Record<string, unknown>);
    }

    if (selectedValues.length === 0) continue;

    const fieldSlots = remainingSlotsByFieldOption?.[field.field_key];
    const fieldRoleSlots = remainingSlotsByRoleByFieldOption?.[field.field_key];
    const allotmentsMap = field.validation_rules?.max_slots_role_allotments as
      | Record<string, Array<{ role: string; alloted_slots: number }>>
      | undefined;

    for (const optionValue of selectedValues) {
      const optionLabel =
        field.options?.find((opt) => opt.value === optionValue)?.label ?? optionValue;
      const roleEntries = allotmentsMap?.[optionValue] ?? [];

      if (roleEntries.length > 0) {
        const wildcard = roleEntries.find((entry) => entry.role.trim() === '*');
        if (wildcard) {
          const remaining = fieldRoleSlots?.[optionValue]?.['*'] ?? wildcard.alloted_slots;
          if (remaining <= 0) {
            errors.push({
              fieldKey: field.field_key,
              message: `"${optionLabel}" has no remaining slots.`,
            });
            break;
          }
          continue;
        }

        if (normalizedRole) {
          const roleEntry = roleEntries.find(
            (entry) => entry.role.trim().toLowerCase() === normalizedRole,
          );
          if (roleEntry) {
            const remaining =
              fieldRoleSlots?.[optionValue]?.[normalizedRole] ?? roleEntry.alloted_slots;
            if (remaining <= 0) {
              errors.push({
                fieldKey: field.field_key,
                message: `"${optionLabel}" has no remaining slots for ${memberRole}.`,
              });
              break;
            }
            continue;
          }
        }
      }

      const overallRemaining = fieldSlots?.[optionValue];
      if (typeof overallRemaining === 'number' && overallRemaining <= 0) {
        errors.push({
          fieldKey: field.field_key,
          message: `"${optionLabel}" has no remaining slots.`,
        });
        break;
      }
    }
  }

  return errors;
}

export function formatPreviewAnswerValue(field: DynamicFieldLike, value: unknown): string {
  if (value === null || value === undefined || value === '') {
    return '—';
  }
  if (Array.isArray(value) && value.length === 0) {
    return '—';
  }
  if (
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.keys(value as Record<string, unknown>).length === 0
  ) {
    return '—';
  }

  const definition = getFieldDefinition(field.field_type);
  const formatted = definition.formatValue(value, {
    rules: field.validation_rules,
    options: field.options,
  });
  return formatted || '—';
}
