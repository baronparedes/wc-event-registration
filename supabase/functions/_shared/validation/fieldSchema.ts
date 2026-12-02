import { z } from 'zod';

import type { EventFieldWithValidation, FieldValidationError } from './types.ts';
import { isFieldVisible } from './visibility.ts';

const WEEKDAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

function extractWeekday(value: string): number | null {
  const [yearString, monthString, dayString] = value.slice(0, 10).split('-');
  const year = Number(yearString);
  const month = Number(monthString);
  const day = Number(dayString);

  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return null;
  }

  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

function buildTextFieldSchema(
  type: 'text' | 'textarea' | 'email' | 'phone',
  label: string,
  rules: Record<string, unknown>,
): z.ZodTypeAny {
  let textSchema = z.string();

  const minLength = rules.min_length as number | undefined;
  if (minLength !== undefined) {
    textSchema = textSchema.min(minLength, `${label} must be at least ${minLength} characters.`);
  }

  const maxLength = rules.max_length as number | undefined;
  if (maxLength !== undefined) {
    textSchema = textSchema.max(maxLength, `${label} must be at most ${maxLength} characters.`);
  }

  if (rules.pattern && typeof rules.pattern === 'string') {
    try {
      const regex = new RegExp(rules.pattern);
      textSchema = textSchema.regex(regex, `${label} format is invalid.`);
    } catch {
      // Ignore invalid regex patterns
    }
  }

  if (type === 'email') {
    textSchema = textSchema.email(`${label} must be a valid email address.`);
  }

  if (type === 'phone') {
    return textSchema.refine((val) => /\d/.test(val), `${label} must be a valid phone number.`);
  }

  return textSchema;
}

function buildDateFieldSchema(
  type: 'date' | 'datetime',
  label: string,
  rules: Record<string, unknown>,
): z.ZodTypeAny {
  const isDateOnly = type === 'date';
  const dateRegex = isDateOnly ? /^\d{4}-\d{2}-\d{2}$/ : /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
  const allowedWeekdays = Array.isArray(rules.allowed_weekdays)
    ? rules.allowed_weekdays
        .filter((entry): entry is number => typeof entry === 'number' && entry >= 0 && entry <= 6)
        .filter((entry, index, values) => values.indexOf(entry) === index)
        .sort((a, b) => a - b)
    : [];

  let schema: z.ZodTypeAny = z
    .string()
    .regex(dateRegex, `${label} must use a valid ${isDateOnly ? 'date' : 'date and time'} format.`);

  const minDate = rules.min_date as string | undefined;
  if (minDate) {
    schema = schema.refine((val) => val >= minDate, `${label} must be on or after ${minDate}.`);
  }

  const maxDate = rules.max_date as string | undefined;
  if (maxDate) {
    schema = schema.refine((val) => val <= maxDate, `${label} must be on or before ${maxDate}.`);
  }

  if (allowedWeekdays.length > 0) {
    const allowedLabels = allowedWeekdays.map((weekday) => WEEKDAY_NAMES[weekday]).join(', ');

    schema = schema.refine((val) => {
      const weekday = extractWeekday(val);
      return weekday !== null && allowedWeekdays.includes(weekday);
    }, `${label} must fall on: ${allowedLabels}.`);
  }

  return schema;
}

/**
 * Builds a Zod schema for a field based on its type and validation rules.
 */
function buildFieldSchema(field: EventFieldWithValidation, label: string): z.ZodTypeAny {
  const rules = (field.validation_rules || {}) as Record<string, unknown>;
  const type = field.field_type;

  let schema: z.ZodTypeAny;

  if (type === 'text' || type === 'textarea' || type === 'email' || type === 'phone') {
    schema = buildTextFieldSchema(type, label, rules);
  } else if (type === 'number') {
    let numberSchema = z.coerce.number();

    const min = rules.min as number | undefined;
    if (min !== undefined) {
      numberSchema = numberSchema.min(min, `${label} must be at least ${min}.`);
    }

    const max = rules.max as number | undefined;
    if (max !== undefined) {
      numberSchema = numberSchema.max(max, `${label} must be at most ${max}.`);
    }

    schema = numberSchema;
  } else if (type === 'rating') {
    const rawMax = rules.max as number | undefined;
    const max =
      typeof rawMax === 'number' && Number.isFinite(rawMax) ? Math.min(Math.max(1, rawMax), 10) : 5;
    const rawMin = rules.min as number | undefined;
    const min = typeof rawMin === 'number' && Number.isFinite(rawMin) ? Math.max(1, rawMin) : 1;

    schema = z.coerce
      .number()
      .int(`${label} must be a whole number.`)
      .min(min, `${label} must be at least ${min}.`)
      .max(max, `${label} must be at most ${max}.`);
  } else if (type === 'select' || type === 'radio') {
    const allowedValues = field.options.map((opt) => opt.value);
    schema = z
      .string()
      .refine((val) => allowedValues.includes(val), `${label} contains an unsupported option.`);
  } else if (type === 'boolean') {
    schema = z.union([
      z.boolean(),
      z.literal('true'),
      z.literal('false'),
      z.literal(0),
      z.literal(1),
    ]);
  } else if (type === 'multi_select') {
    const allowedValues = field.options.map((opt) => opt.value);
    schema = z
      .union([z.array(z.string()), z.string().transform((val) => [val])])
      .refine((arr) => arr.every((item) => allowedValues.includes(item)), {
        message: `${label} contains an unsupported option.`,
      });

    const minSelections = rules.min_selections as number | undefined;
    if (minSelections !== undefined) {
      schema = schema.refine((arr) => arr.length >= minSelections, {
        message: `${label} requires at least ${minSelections} selection(s).`,
      });
    }

    const maxSelections = rules.max_selections as number | undefined;
    if (maxSelections !== undefined) {
      schema = schema.refine((arr) => arr.length <= maxSelections, {
        message: `${label} allows at most ${maxSelections} selection(s).`,
      });
    }
  } else if (type === 'multi_select_toggle') {
    const allowedValues = field.options.map((opt) => opt.value);
    schema = z
      .record(z.boolean())
      .refine((obj) => Object.keys(obj).every((k) => allowedValues.includes(k)), {
        message: `${label} contains an unsupported option.`,
      });

    const minSelections = rules.min_selections as number | undefined;
    if (minSelections !== undefined) {
      schema = schema.refine((obj) => Object.keys(obj).length >= minSelections, {
        message: `${label} requires at least ${minSelections} selection(s).`,
      });
    }

    const maxSelections = rules.max_selections as number | undefined;
    if (maxSelections !== undefined) {
      schema = schema.refine((obj) => Object.keys(obj).length <= maxSelections, {
        message: `${label} allows at most ${maxSelections} selection(s).`,
      });
    }
  } else if (type === 'date' || type === 'datetime') {
    schema = buildDateFieldSchema(type, label, rules);
  } else if (type === 'required_approval') {
    schema = z.string().optional();
  } else {
    schema = z.unknown();
  }

  // Apply required check
  if (field.is_required) {
    schema = schema.refine(
      (v) => v !== null && v !== undefined && v !== '',
      `${label} is required.`,
    );
  }

  return schema;
}

/**
 * Validates a single field value against its schema and validation rules using Zod.
 * Returns validation error if invalid, null if valid.
 */
export function validateFieldValue(
  fieldKey: string,
  value: unknown,
  field: EventFieldWithValidation,
  allFields?: EventFieldWithValidation[],
  responses?: Record<string, unknown>,
): FieldValidationError | null {
  const label = field.label || fieldKey;

  if (allFields && responses && !isFieldVisible(field, allFields, responses)) {
    return null;
  }

  // Optional empty values are valid (skip validation entirely)
  if (!field.is_required && (value === null || value === undefined || value === '')) {
    return null;
  }

  const schema = buildFieldSchema(field, label);
  const result = schema.safeParse(value);

  if (!result.success) {
    const issue = result.error.issues[0];
    return {
      fieldKey,
      message: issue.message || `${label} is invalid.`,
    };
  }

  return null;
}
