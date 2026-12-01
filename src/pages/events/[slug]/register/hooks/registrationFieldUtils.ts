import type { EventFieldType } from '@/lib/domain/event-fields';

export type WizardStep = 1 | 2 | 3;

export function formatUtcDateTime(value: string | null): string {
  if (!value) {
    return 'Not set';
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return 'Not set';
  }

  return parsed.toLocaleString();
}

export function normalizePrefillValueForField(value: unknown, fieldType: EventFieldType): unknown {
  if (value === undefined) {
    return undefined;
  }

  if (
    fieldType === 'text' ||
    fieldType === 'textarea' ||
    fieldType === 'email' ||
    fieldType === 'phone'
  ) {
    return value === null ? '' : String(value);
  }

  if (
    fieldType === 'select' ||
    fieldType === 'radio' ||
    fieldType === 'date' ||
    fieldType === 'datetime'
  ) {
    return value === null ? '' : String(value);
  }

  if (fieldType === 'number' || fieldType === 'rating') {
    if (value === null || value === '') {
      return undefined;
    }

    if (typeof value === 'number' || typeof value === 'string') {
      return value;
    }

    return String(value);
  }

  if (fieldType === 'checkbox' || fieldType === 'boolean') {
    if (typeof value === 'boolean') {
      return value;
    }

    if (typeof value === 'string') {
      const lowered = value.trim().toLowerCase();
      if (lowered === 'true' || lowered === '1' || lowered === 'yes') return true;
      if (lowered === 'false' || lowered === '0' || lowered === 'no') return false;
    }

    if (typeof value === 'number') {
      return value === 1;
    }

    return Boolean(value);
  }

  if (fieldType === 'multi_select') {
    if (Array.isArray(value)) {
      return value.map((entry) => String(entry));
    }

    if (value === null || value === '') {
      return [];
    }

    return [String(value)];
  }

  if (fieldType === 'multi_select_toggle') {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return {};
    }

    return Object.fromEntries(
      Object.entries(value).map(([key, entryValue]) => [
        key,
        entryValue === null ? null : Boolean(entryValue),
      ]),
    );
  }

  return value;
}

export function stepBadgeClassName(currentStep: WizardStep, badgeStep: WizardStep): string {
  if (currentStep === badgeStep) {
    return 'bg-primary text-white ring-2 ring-primary/25';
  }

  if (currentStep > badgeStep) {
    return 'bg-secondary text-white';
  }

  return 'bg-surface text-muted border border-border';
}

type SlotAvailabilityFieldEntry = {
  field_key: string;
  options: Array<{
    value: string;
    remaining_slots: number;
    remaining_slots_by_role?: Record<string, number>;
  }>;
};

export function buildRemainingSlotsByFieldOption(
  slotFields: SlotAvailabilityFieldEntry[],
): Record<string, Record<string, number>> {
  return slotFields.reduce<Record<string, Record<string, number>>>((fieldAcc, fieldEntry) => {
    fieldAcc[fieldEntry.field_key] = fieldEntry.options.reduce<Record<string, number>>(
      (optionAcc, optionEntry) => {
        optionAcc[optionEntry.value] = optionEntry.remaining_slots;
        return optionAcc;
      },
      {},
    );
    return fieldAcc;
  }, {});
}

export function buildRemainingSlotsByRoleByFieldOption(
  slotFields: SlotAvailabilityFieldEntry[],
): Record<string, Record<string, Record<string, number>>> {
  return slotFields.reduce<Record<string, Record<string, Record<string, number>>>>(
    (fieldAcc, fieldEntry) => {
      fieldAcc[fieldEntry.field_key] = fieldEntry.options.reduce<
        Record<string, Record<string, number>>
      >((optionAcc, optionEntry) => {
        optionAcc[optionEntry.value] = optionEntry.remaining_slots_by_role ?? {};
        return optionAcc;
      }, {});
      return fieldAcc;
    },
    {},
  );
}
