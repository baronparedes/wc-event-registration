import { extractSelectedOptionValues, isObjectRecord } from './optionValues.ts';
import type {
  CapacityConstrainedFieldType,
  EventFieldWithValidation,
  FieldOptionCapacityWorkItem,
  FieldValidationError,
  FullCapacityValidationParams,
  OptionCapacityContext,
} from './types.ts';

function isPositiveInteger(value: unknown): value is number {
  return (
    typeof value === 'number' && Number.isFinite(value) && Number.isInteger(value) && value > 0
  );
}

function isCapacityConstrainedFieldType(
  fieldType: string,
): fieldType is CapacityConstrainedFieldType {
  return (
    fieldType === 'select' ||
    fieldType === 'radio' ||
    fieldType === 'multi_select' ||
    fieldType === 'multi_select_toggle'
  );
}

export function parseMaxSlotsByOption(
  validationRules: Record<string, unknown> | null | undefined,
): Record<string, number> {
  if (!validationRules) {
    return {};
  }

  const rawMaxSlots = validationRules.max_slots;
  if (!isObjectRecord(rawMaxSlots)) {
    return {};
  }

  return Object.entries(rawMaxSlots).reduce<Record<string, number>>((acc, [option, rawValue]) => {
    if (isPositiveInteger(rawValue)) {
      acc[option] = rawValue;
    }

    return acc;
  }, {});
}

export function normalizeRoleValue(value: string | null | undefined): string | null {
  const normalized = (value ?? '').trim().toLowerCase();
  return normalized.length > 0 ? normalized : null;
}

export function normalizePrimaryRoleValue(value: string | null | undefined): string | null {
  const raw = (value ?? '').trim();
  if (!raw) {
    return null;
  }

  const primaryRole = raw
    .split('/')
    .map((segment) => segment.trim())
    .find((segment) => segment.length > 0);

  return normalizeRoleValue(primaryRole);
}

function applyRoleAllotmentEntry(
  roleAcc: Record<string, number>,
  roleValue: string | null,
  rawLimit: unknown,
): Record<string, number> {
  const normalizedRole = normalizeRoleValue(roleValue);
  if (!normalizedRole || !isPositiveInteger(rawLimit)) {
    return roleAcc;
  }

  if (normalizedRole === '*') {
    return { '*': rawLimit };
  }

  if (roleAcc['*'] !== undefined) {
    return roleAcc;
  }

  roleAcc[normalizedRole] = rawLimit;
  return roleAcc;
}

export function parseMaxSlotRoleAllotmentsByOption(
  validationRules: Record<string, unknown> | null | undefined,
): Record<string, Record<string, number>> {
  if (!validationRules) {
    return {};
  }

  const rawAllotments = validationRules.max_slots_role_allotments;
  if (!isObjectRecord(rawAllotments)) {
    return {};
  }

  return Object.entries(rawAllotments).reduce<Record<string, Record<string, number>>>(
    (acc, [option, rawEntry]) => {
      if (Array.isArray(rawEntry)) {
        const perRoleAllotment = rawEntry.reduce<Record<string, number>>((roleAcc, entry) => {
          if (!isObjectRecord(entry)) {
            return roleAcc;
          }

          const roleValue = typeof entry.role === 'string' ? entry.role : null;
          return applyRoleAllotmentEntry(roleAcc, roleValue, entry.alloted_slots);
        }, {});

        if (Object.keys(perRoleAllotment).length > 0) {
          acc[option] = perRoleAllotment;
        }

        return acc;
      }

      // Backward compatibility for legacy role-keyed object shape.
      if (!isObjectRecord(rawEntry)) {
        return acc;
      }

      const perRoleAllotment = Object.entries(rawEntry).reduce<Record<string, number>>(
        (roleAcc, [role, rawLimit]) => applyRoleAllotmentEntry(roleAcc, role, rawLimit),
        {},
      );

      if (Object.keys(perRoleAllotment).length > 0) {
        acc[option] = perRoleAllotment;
      }

      return acc;
    },
    {},
  );
}

/**
 * Builds the option-capacity context for a field response, including derived max slots from role allotments.
 */
export function buildOptionCapacityContext(
  fieldType: string,
  validationRules: Record<string, unknown> | null | undefined,
  responseValue: unknown,
): OptionCapacityContext | null {
  if (!isCapacityConstrainedFieldType(fieldType)) {
    return null;
  }

  const roleAllotmentsByOption = parseMaxSlotRoleAllotmentsByOption(validationRules);
  const maxSlotsByOption = {
    ...parseMaxSlotsByOption(validationRules),
  };

  for (const [optionValue, roleAllotments] of Object.entries(roleAllotmentsByOption)) {
    const derivedSlots = Object.values(roleAllotments).reduce((sum, slots) => sum + slots, 0);
    if (derivedSlots > 0) {
      maxSlotsByOption[optionValue] = derivedSlots;
    }
  }

  if (Object.keys(maxSlotsByOption).length === 0) {
    // Missing option capacity means open/unlimited registration.
    return null;
  }

  const selectedOptions = extractSelectedOptionValues(fieldType, responseValue);
  if (selectedOptions.length === 0) {
    return null;
  }

  const constrainedSelections = selectedOptions.filter(
    (optionValue) => maxSlotsByOption[optionValue] !== undefined,
  );
  if (constrainedSelections.length === 0) {
    return null;
  }

  return {
    maxSlotsByOption,
    roleAllotmentsByOption,
    constrainedSelections,
  };
}

/**
 * Filters selections to options where slots are consumed without role matching.
 */
export function getSlotConsumingSelectionsWithoutRole(
  constrainedSelections: string[],
  roleAllotmentsByOption: Record<string, Record<string, number>>,
): string[] {
  return constrainedSelections.filter((optionValue) => {
    const roleAllotmentsForOption = roleAllotmentsByOption[optionValue] ?? {};
    const wildcardAllotment = roleAllotmentsForOption['*'];
    return Object.keys(roleAllotmentsForOption).length === 0 || wildcardAllotment !== undefined;
  });
}

/**
 * Builds all field-level capacity work items for the provided response payload.
 */
export function buildFieldOptionCapacityWorkItems(
  fields: EventFieldWithValidation[],
  responses: Record<string, unknown>,
): FieldOptionCapacityWorkItem[] {
  return fields.reduce<FieldOptionCapacityWorkItem[]>((acc, field) => {
    const fieldKey = field.field_key;
    const capacityContext = buildOptionCapacityContext(
      field.field_type,
      field.validation_rules as Record<string, unknown>,
      responses[fieldKey],
    );

    if (!capacityContext) {
      return acc;
    }

    acc.push({
      field,
      fieldKey,
      ...capacityContext,
      slotConsumingSelectionsWithoutRole: getSlotConsumingSelectionsWithoutRole(
        capacityContext.constrainedSelections,
        capacityContext.roleAllotmentsByOption,
      ),
    });

    return acc;
  }, []);
}

export function createOptionUsageCounter(optionValues: string[]): Record<string, number> {
  return optionValues.reduce<Record<string, number>>((acc, option) => {
    acc[option] = 0;
    return acc;
  }, {});
}

export function incrementOptionUsageFromSelection(
  usageByOption: Record<string, number>,
  optionValues: string[],
  usedOptions: string[],
): void {
  for (const option of optionValues) {
    if (usedOptions.includes(option)) {
      usageByOption[option] = (usageByOption[option] ?? 0) + 1;
    }
  }
}

export function buildFullCapacityValidationErrors(
  params: FullCapacityValidationParams,
): FieldValidationError[] {
  const { fieldKey, fieldLabel, optionValues, options, maxSlotsByOption, usageByOption } = params;

  const optionLabelByValue = new Map(options.map((entry) => [entry.value, entry.label]));

  return optionValues.reduce<FieldValidationError[]>((errors, option) => {
    const maxSlots = maxSlotsByOption[option];
    const usedSlots = usageByOption[option] ?? 0;

    if (typeof maxSlots === 'number' && usedSlots >= maxSlots) {
      const optionLabel = optionLabelByValue.get(option) ?? option;
      errors.push({
        fieldKey,
        message: `${fieldLabel} option "${optionLabel}" is already full. Please select another option.`,
      });
    }

    return errors;
  }, []);
}
