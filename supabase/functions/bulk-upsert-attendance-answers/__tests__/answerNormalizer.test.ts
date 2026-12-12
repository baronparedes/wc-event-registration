import { assertEquals } from '@std/assert';

import {
  type AttendanceFieldRow,
  parseBoolean,
  parseList,
  parseToggleMap,
  validateAndNormalizeAnswer,
} from '../answerNormalizer.ts';

function makeField(overrides: Partial<AttendanceFieldRow>): AttendanceFieldRow {
  return {
    id: 'field-1',
    field_key: 'sample',
    label: 'Sample Field',
    field_type: 'text',
    is_required: false,
    options: null,
    validation_rules: null,
    ...overrides,
  };
}

Deno.test('parseBoolean, parseList, and parseToggleMap normalize attendance values', () => {
  assertEquals(parseBoolean('yes'), true);
  assertEquals(parseBoolean('0'), false);
  assertEquals(parseBoolean('unknown'), null);
  assertEquals(parseList('x;y|z'), ['x', 'y', 'z']);
  assertEquals(parseToggleMap('a:true|b:false'), { a: true, b: false });
});

Deno.test(
  'validateAndNormalizeAnswer enforces numeric, regex pattern, and multi_select rules',
  () => {
    const numField = makeField({
      field_type: 'number',
      validation_rules: { min: 0, max: 0 }, // non-positive max is ignored
    });
    assertEquals(validateAndNormalizeAnswer(numField, '42').answer_number, 42);
    assertEquals(
      validateAndNormalizeAnswer(numField, '-1').error,
      'Sample Field: value must be at least 0.',
    );

    const patternField = makeField({
      field_type: 'text',
      validation_rules: { pattern: '^[A-Z]{2}\\d{2}$' },
    });
    assertEquals(validateAndNormalizeAnswer(patternField, 'AB12').answer_text, 'AB12');
    assertEquals(
      validateAndNormalizeAnswer(patternField, 'bad').error,
      'Sample Field: format is invalid.',
    );

    const multiField = makeField({
      field_type: 'multi_select',
      options: [
        { label: 'One', value: 'one' },
        { label: 'Two', value: 'two' },
      ],
    });
    assertEquals(validateAndNormalizeAnswer(multiField, 'one|two').answer_text, '["one","two"]');
    assertEquals(
      validateAndNormalizeAnswer(multiField, 'one|three').error,
      'Sample Field: contains unsupported option values.',
    );
  },
);
