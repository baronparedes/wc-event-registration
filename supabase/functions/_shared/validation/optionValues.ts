import type { StoredAnswerWithOptionValue } from './types.ts';

export function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseJsonIfString(value: unknown): unknown {
  if (typeof value !== 'string') {
    return value;
  }

  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

function normalizeOptionValues(values: string[]): string[] {
  const seen = new Set<string>();

  return values.reduce<string[]>((acc, value) => {
    const trimmed = value.trim();
    if (!trimmed || seen.has(trimmed)) {
      return acc;
    }

    seen.add(trimmed);
    acc.push(trimmed);
    return acc;
  }, []);
}

export function extractSelectedOptionValues(fieldType: string, value: unknown): string[] {
  if (fieldType === 'select' || fieldType === 'radio') {
    return typeof value === 'string' ? normalizeOptionValues([value]) : [];
  }

  if (fieldType === 'multi_select') {
    if (Array.isArray(value)) {
      return normalizeOptionValues(value.map((entry) => String(entry)));
    }

    if (typeof value === 'string') {
      return normalizeOptionValues([value]);
    }

    return [];
  }

  if (fieldType === 'multi_select_toggle' && isObjectRecord(value)) {
    // Checked options consume slots regardless of Yes/No value.
    return normalizeOptionValues(Object.keys(value));
  }

  return [];
}

export function extractSelectedOptionValuesFromStoredAnswer(
  fieldType: string,
  answer: StoredAnswerWithOptionValue,
): string[] {
  if (fieldType === 'select' || fieldType === 'radio') {
    return typeof answer.answer_text === 'string'
      ? normalizeOptionValues([answer.answer_text])
      : [];
  }

  if (fieldType === 'multi_select') {
    const normalizedJson = parseJsonIfString(answer.answer_json);
    if (Array.isArray(normalizedJson)) {
      return normalizeOptionValues(normalizedJson.map((entry) => String(entry)));
    }

    const parsedText = parseJsonIfString(answer.answer_text);
    if (Array.isArray(parsedText)) {
      return normalizeOptionValues(parsedText.map((entry) => String(entry)));
    }

    if (typeof answer.answer_text === 'string') {
      return normalizeOptionValues([answer.answer_text]);
    }

    return [];
  }

  if (fieldType === 'multi_select_toggle') {
    const normalizedJson = parseJsonIfString(answer.answer_json);
    if (isObjectRecord(normalizedJson)) {
      return normalizeOptionValues(Object.keys(normalizedJson));
    }

    if (
      Array.isArray(normalizedJson) &&
      normalizedJson.length > 0 &&
      isObjectRecord(normalizedJson[0])
    ) {
      return normalizeOptionValues(Object.keys(normalizedJson[0]));
    }

    const parsedText = parseJsonIfString(answer.answer_text);
    if (isObjectRecord(parsedText)) {
      return normalizeOptionValues(Object.keys(parsedText));
    }

    return [];
  }

  return [];
}
