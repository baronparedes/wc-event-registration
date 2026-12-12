export type AttendanceFieldRow = {
  id: string;
  field_key: string;
  label: string;
  field_type: string;
  is_required: boolean;
  options: Array<{ label: string; value: string }> | null;
  validation_rules: Record<string, unknown> | null;
};

type AttendanceValidationRules = {
  min?: number;
  max?: number;
  min_selections?: number;
  max_selections?: number;
  min_length?: number;
  max_length?: number;
  pattern?: string;
};

export type NormalizedAttendanceAnswer = {
  hasValue: boolean;
  answer_text: string | null;
  answer_number: number | null;
  error?: string;
};

function emptyAnswer(error?: string): NormalizedAttendanceAnswer {
  return {
    hasValue: false,
    answer_text: null,
    answer_number: null,
    ...(error ? { error } : {}),
  };
}

export function parseBoolean(value: unknown): boolean | null {
  if (typeof value === 'boolean') return value;

  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (normalized === 'true' || normalized === 'yes' || normalized === '1') return true;
    if (normalized === 'false' || normalized === 'no' || normalized === '0') return false;
  }

  return null;
}

export function parseList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((item) => String(item).trim()).filter((item) => item.length > 0);
  }

  if (typeof value === 'string') {
    return value
      .split(/[|;]/)
      .map((part) => part.trim())
      .filter((part) => part.length > 0);
  }

  return [];
}

export function parseToggleMap(value: unknown): Record<string, boolean> | null {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const entries = Object.entries(value as Record<string, unknown>);
    return entries.reduce<Record<string, boolean> | null>((acc, [key, rawValue]) => {
      if (!acc) return null;
      const boolValue = parseBoolean(rawValue);
      if (!key.trim() || boolValue === null) return null;
      acc[key.trim()] = boolValue;
      return acc;
    }, {});
  }

  if (typeof value === 'string') {
    const parts = parseList(value);
    return parts.reduce<Record<string, boolean> | null>((acc, part) => {
      if (!acc) return null;
      const separatorIndex = part.indexOf(':');
      if (separatorIndex <= 0) return null;

      const key = part.slice(0, separatorIndex).trim();
      const rawBool = part.slice(separatorIndex + 1).trim();
      const boolValue = parseBoolean(rawBool);

      if (!key || boolValue === null) return null;
      acc[key] = boolValue;
      return acc;
    }, {});
  }

  return null;
}

export function validateAndNormalizeAnswer(
  field: AttendanceFieldRow,
  rawValue: unknown,
): NormalizedAttendanceAnswer {
  const rawRules = field.validation_rules ?? {};
  const rules = {
    ...(rawRules as AttendanceValidationRules),
    ...(typeof rawRules.max === 'number' && rawRules.max <= 0 ? { max: undefined } : {}),
    ...(typeof rawRules.max_length === 'number' && rawRules.max_length <= 0
      ? { max_length: undefined }
      : {}),
    ...(typeof rawRules.max_selections === 'number' && rawRules.max_selections <= 0
      ? { max_selections: undefined }
      : {}),
  };

  if (rawValue === null || rawValue === undefined || rawValue === '') {
    return emptyAnswer();
  }

  const optionValues = new Set((field.options ?? []).map((option) => option.value));

  if (field.field_type === 'number') {
    const parsed = typeof rawValue === 'number' ? rawValue : Number(rawValue);
    if (!Number.isFinite(parsed)) {
      return emptyAnswer(`${field.label}: value must be numeric.`);
    }

    const min = typeof rules.min === 'number' ? rules.min : undefined;
    const max = typeof rules.max === 'number' ? rules.max : undefined;

    if (typeof min === 'number' && parsed < min) {
      return emptyAnswer(`${field.label}: value must be at least ${min}.`);
    }

    if (typeof max === 'number' && parsed > max) {
      return emptyAnswer(`${field.label}: value must be at most ${max}.`);
    }

    return { hasValue: true, answer_text: null, answer_number: parsed };
  }

  if (field.field_type === 'multi_select') {
    const selected = parseList(rawValue);

    if (selected.length === 0) {
      return emptyAnswer();
    }

    if (optionValues.size > 0 && selected.some((value) => !optionValues.has(value))) {
      return emptyAnswer(`${field.label}: contains unsupported option values.`);
    }

    const minSelections =
      typeof rules.min_selections === 'number' ? Math.floor(rules.min_selections) : undefined;
    const maxSelections =
      typeof rules.max_selections === 'number' ? Math.floor(rules.max_selections) : undefined;

    if (typeof minSelections === 'number' && selected.length < minSelections) {
      return emptyAnswer(`${field.label}: requires at least ${minSelections} selection(s).`);
    }

    if (typeof maxSelections === 'number' && selected.length > maxSelections) {
      return emptyAnswer(`${field.label}: allows at most ${maxSelections} selection(s).`);
    }

    return {
      hasValue: true,
      answer_text: JSON.stringify(selected),
      answer_number: null,
    };
  }

  if (field.field_type === 'multi_select_toggle') {
    const parsedMap = parseToggleMap(rawValue);

    if (!parsedMap || Object.keys(parsedMap).length === 0) {
      return emptyAnswer();
    }

    if (optionValues.size > 0 && Object.keys(parsedMap).some((value) => !optionValues.has(value))) {
      return emptyAnswer(`${field.label}: contains unsupported option values.`);
    }

    return {
      hasValue: true,
      answer_text: JSON.stringify(parsedMap),
      answer_number: null,
    };
  }

  if (field.field_type === 'select' || field.field_type === 'radio') {
    const normalized = String(rawValue).trim();
    if (!normalized) {
      return emptyAnswer();
    }

    if (optionValues.size > 0 && !optionValues.has(normalized)) {
      return emptyAnswer(`${field.label}: contains unsupported option value.`);
    }

    return { hasValue: true, answer_text: normalized, answer_number: null };
  }

  if (field.field_type === 'boolean' || field.field_type === 'checkbox') {
    const parsed = parseBoolean(rawValue);
    if (parsed === null) {
      return emptyAnswer(`${field.label}: value must be true/false.`);
    }

    return { hasValue: true, answer_text: parsed ? 'true' : 'false', answer_number: null };
  }

  const normalized = String(rawValue).trim();
  if (!normalized) {
    return emptyAnswer();
  }

  const minLength = typeof rules.min_length === 'number' ? Math.floor(rules.min_length) : undefined;
  const maxLength = typeof rules.max_length === 'number' ? Math.floor(rules.max_length) : undefined;
  const pattern = typeof rules.pattern === 'string' ? rules.pattern : undefined;

  if (typeof minLength === 'number' && normalized.length < minLength) {
    return emptyAnswer(`${field.label}: must be at least ${minLength} characters.`);
  }

  if (typeof maxLength === 'number' && normalized.length > maxLength) {
    return emptyAnswer(`${field.label}: must be at most ${maxLength} characters.`);
  }

  if (pattern) {
    try {
      const regex = new RegExp(pattern);
      if (!regex.test(normalized)) {
        return emptyAnswer(`${field.label}: format is invalid.`);
      }
    } catch {
      return emptyAnswer(`${field.label}: field validation pattern is invalid in configuration.`);
    }
  }

  return { hasValue: true, answer_text: normalized, answer_number: null };
}
