import { assertEquals } from '@std/assert';

import { type ExistingMember, resolveRows } from '../logic.ts';
import type { InputRow } from '../schemas.ts';

function inputRow(overrides: Partial<InputRow> = {}): InputRow {
  return {
    row_number: 1,
    member_id: 'member-001',
    first_name: 'Test',
    last_name: 'Member',
    nickname: 'T',
    email: 'test@example.com',
    phone: null,
    date_of_birth: null,
    role: 'Attendee',
    category: 'Participant',
    metadata: {},
    ...overrides,
  };
}

function existingMember(overrides: Partial<ExistingMember> = {}): ExistingMember {
  return {
    id: 'existing-1',
    member_id: 'member-001',
    first_name: 'Test',
    last_name: 'Member',
    nickname: 'T',
    email: 'test@example.com',
    ...overrides,
  };
}

Deno.test('bulk-upsert-members resolution updates by member ID', () => {
  const result = resolveRows([inputRow()], [existingMember()]);

  assertEquals(result.errors, []);
  assertEquals(result.resolvedRows[0].operation, 'update');
  assertEquals(result.resolvedRows[0].target_id, 'existing-1');
});

Deno.test('bulk-upsert-members resolution updates by name triplet', () => {
  const result = resolveRows(
    [inputRow({ member_id: 'member-new' })],
    [existingMember({ member_id: 'member-old' })],
  );

  assertEquals(result.errors, []);
  assertEquals(result.resolvedRows[0].operation, 'update');
  assertEquals(result.resolvedRows[0].target_id, 'existing-1');
});

Deno.test('bulk-upsert-members resolution inserts unmatched rows', () => {
  const result = resolveRows(
    [
      inputRow({
        member_id: 'member-new',
        first_name: 'New',
        last_name: 'Person',
        nickname: 'N',
        email: null,
      }),
    ],
    [existingMember()],
  );

  assertEquals(result.errors, []);
  assertEquals(result.resolvedRows[0].operation, 'insert');
  assertEquals(result.resolvedRows[0].target_id, undefined);
});

Deno.test('bulk-upsert-members resolution rejects duplicate batch values', () => {
  const result = resolveRows([inputRow({ row_number: 1 }), inputRow({ row_number: 2 })], []);

  assertEquals(result.resolvedRows, []);
  assertEquals(
    result.errors.some((error) => error.includes('Member ID appears multiple times')),
    true,
  );
  assertEquals(
    result.errors.some((error) =>
      error.includes('Firstname + Surname + Nickname appears multiple times'),
    ),
    true,
  );
  assertEquals(
    result.errors.some((error) => error.includes('Email appears multiple times')),
    true,
  );
});

Deno.test('bulk-upsert-members resolution rejects conflicting existing matches', () => {
  const result = resolveRows(
    [inputRow({ member_id: 'member-002' })],
    [
      existingMember({ id: 'existing-1', member_id: 'member-001' }),
      existingMember({
        id: 'existing-2',
        member_id: 'member-002',
        first_name: 'Other',
        last_name: 'Person',
        nickname: 'O',
        email: 'other@example.com',
      }),
    ],
  );

  assertEquals(result.resolvedRows, []);
  assertEquals(
    result.errors.some((error) => error.includes('RFID matches one member')),
    true,
  );
});

Deno.test('bulk-upsert-members resolution rejects ambiguous existing names', () => {
  const sharedTriplet = {
    first_name: 'Test',
    last_name: 'Member',
    nickname: 'T',
  };
  const result = resolveRows(
    [inputRow({ member_id: 'member-new' })],
    [
      existingMember({ id: 'existing-1', ...sharedTriplet, member_id: 'member-001' }),
      existingMember({ id: 'existing-2', ...sharedTriplet, member_id: 'member-002' }),
    ],
  );

  assertEquals(result.resolvedRows, []);
  assertEquals(
    result.errors.some((error) =>
      error.includes('Multiple existing members match this name triplet'),
    ),
    true,
  );
});

Deno.test('bulk-upsert-members resolution rejects email owned by another member', () => {
  const result = resolveRows(
    [
      inputRow({
        member_id: 'member-new',
        first_name: 'New',
        last_name: 'Person',
        nickname: 'N',
        email: 'test@example.com',
      }),
    ],
    [existingMember()],
  );

  assertEquals(result.resolvedRows, []);
  assertEquals(
    result.errors.some((error) => error.includes('Email already belongs to another member record')),
    true,
  );
});
