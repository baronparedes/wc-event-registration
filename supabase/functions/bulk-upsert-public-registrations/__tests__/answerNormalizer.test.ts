import { assertEquals } from '@std/assert';

import {
  type EventFieldRow,
  normalizeAnswer,
  parseBoolean,
  parseList,
  parseToggleMap,
} from '../answerNormalizer.ts';

function makeField(overrides: Partial<EventFieldRow>): EventFieldRow {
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

Deno.test('parseBoolean parses truthy and falsy string variants', () => {
  assertEquals(parseBoolean(true), true);
  assertEquals(parseBoolean('YES'), true);
  assertEquals(parseBoolean('1'), true);
  assertEquals(parseBoolean(false), false);
  assertEquals(parseBoolean('no'), false);
  assertEquals(parseBoolean('0'), false);
  assertEquals(parseBoolean('maybe'), null);
});

Deno.test('parseList and parseToggleMap handle delimited strings and objects', () => {
  assertEquals(parseList('a | b ; c'), ['a', 'b', 'c']);
  assertEquals(parseToggleMap('slot_a:yes|slot_b:no'), { slot_a: true, slot_b: false });
  assertEquals(parseToggleMap({ slot_a: '1', slot_b: false }), { slot_a: true, slot_b: false });
  assertEquals(parseToggleMap('invalid_pair'), null);
});

Deno.test('normalizeAnswer validates required, number bounds, and multi_select rules', () => {
  const requiredField = makeField({ is_required: true });
  assertEquals(normalizeAnswer(requiredField, '').error, 'Sample Field is required.');

  const numField = makeField({
    field_type: 'number',
    validation_rules: { min: 1, max: 10 },
  });
  assertEquals(normalizeAnswer(numField, '5').answerNumber, 5);
  assertEquals(normalizeAnswer(numField, '0').error, 'Sample Field: value must be at least 1.');
  assertEquals(normalizeAnswer(numField, '11').error, 'Sample Field: value must be at most 10.');

  const multiField = makeField({
    field_type: 'multi_select',
    options: [
      { label: 'A', value: 'a' },
      { label: 'B', value: 'b' },
    ],
    validation_rules: { min_selections: 2 },
  });
  assertEquals(
    normalizeAnswer(multiField, 'a').error,
    'Sample Field: requires at least 2 selection(s).',
  );
  assertEquals(normalizeAnswer(multiField, 'a|b').answerJson, ['a', 'b']);
});
