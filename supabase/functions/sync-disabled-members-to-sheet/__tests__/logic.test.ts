import { assertEquals, assertThrows } from '@std/assert';

import { columnIndexToA1 } from '@/shared/googleSheets.ts';

import {
  type DisabledHubMember,
  buildReverseSyncPlan,
  findRfidColumnIndex,
  hasDeletedRfidSuffix,
  stripDeletedRfidSuffix,
} from '../logic.ts';

Deno.test('columnIndexToA1 converts 0-based indices to Excel/Sheets column letters', () => {
  assertEquals(columnIndexToA1(0), 'A');
  assertEquals(columnIndexToA1(1), 'B');
  assertEquals(columnIndexToA1(25), 'Z');
  assertEquals(columnIndexToA1(26), 'AA');
  assertEquals(columnIndexToA1(27), 'AB');
  assertEquals(columnIndexToA1(701), 'ZZ');
  assertEquals(columnIndexToA1(702), 'AAA');
});

Deno.test('hasDeletedRfidSuffix and stripDeletedRfidSuffix handle casing cleanly', () => {
  assertEquals(hasDeletedRfidSuffix('RFID-001_deleted'), true);
  assertEquals(hasDeletedRfidSuffix('RFID-001_DELETED'), true);
  assertEquals(hasDeletedRfidSuffix('RFID-001'), false);
  assertEquals(stripDeletedRfidSuffix('RFID-001_deleted'), 'RFID-001');
  assertEquals(stripDeletedRfidSuffix('RFID-001_DELETED'), 'RFID-001');
  assertEquals(stripDeletedRfidSuffix('RFID-001'), 'RFID-001');
});

Deno.test('findRfidColumnIndex recognizes supported header aliases', () => {
  assertEquals(findRfidColumnIndex(['Timestamp', 'RFID', 'Surname']), 1);
  assertEquals(findRfidColumnIndex(['Member ID', 'Firstname']), 0);
  assertEquals(findRfidColumnIndex(['Email', 'member_id']), 1);
  assertEquals(findRfidColumnIndex(['Email', 'Firstname']), -1);
});

Deno.test(
  'buildReverseSyncPlan classifies will_update, already_marked, and not_found_in_sheet',
  () => {
    const disabledMembers: DisabledHubMember[] = [
      {
        id: 'user-1',
        member_id: 'RFID-001',
        first_name: 'Juan',
        last_name: 'Dela Cruz',
        nickname: 'Johnny',
        email: 'juan@example.com',
      },
      {
        id: 'user-2',
        member_id: 'RFID-002',
        first_name: 'Maria',
        last_name: 'Santos',
        nickname: 'Mia',
        email: 'maria@example.com',
      },
      {
        id: 'user-3',
        member_id: 'RFID-003',
        first_name: 'Ana',
        last_name: 'Reyes',
        nickname: 'Annie',
        email: 'ana@example.com',
      },
    ];

    const sheetValues = [
      ['Timestamp', 'RFID', 'Firstname', 'Surname'],
      ['2025-01-01', 'RFID-001', 'Juan', 'Dela Cruz'],
      ['2025-01-02', 'RFID-002_deleted', 'Maria', 'Santos'],
      ['2025-01-03', 'RFID-ACTIVE', 'Pedro', 'Active'],
      ['', '', '', ''],
    ];

    const plan = buildReverseSyncPlan({
      sheetTitle: "Members '26",
      sheetValues,
      disabledMembers,
    });

    assertEquals(plan.rfid_column_letter, 'B');
    assertEquals(plan.summary, {
      total_disabled_members: 3,
      total_sheet_rows: 3,
      to_update_count: 1,
      already_marked_count: 1,
      not_found_count: 1,
    });

    assertEquals(plan.updates, [
      {
        range: "'Members ''26'!B2",
        value: 'RFID-001_deleted',
      },
    ]);

    assertEquals(
      plan.rows.map((row) => [row.status, row.current_rfid, row.next_rfid, row.row_number]),
      [
        ['will_update', 'RFID-001', 'RFID-001_deleted', 2],
        ['already_marked', 'RFID-002_deleted', null, 3],
        ['not_found_in_sheet', 'RFID-003', null, null],
      ],
    );
  },
);

Deno.test('buildReverseSyncPlan throws when RFID column header is missing', () => {
  assertThrows(
    () =>
      buildReverseSyncPlan({
        sheetTitle: 'Members',
        sheetValues: [
          ['Firstname', 'Surname'],
          ['Juan', 'Dela Cruz'],
        ],
        disabledMembers: [],
      }),
    Error,
    'missing a required RFID/Member ID column',
  );
});

Deno.test('buildReverseSyncPlan handles empty sheet without throwing', () => {
  const plan = buildReverseSyncPlan({
    sheetTitle: 'Members',
    sheetValues: [],
    disabledMembers: [
      {
        id: 'user-1',
        member_id: 'RFID-001',
        first_name: 'Juan',
        last_name: 'Dela Cruz',
        nickname: 'Johnny',
        email: null,
      },
    ],
  });

  assertEquals(plan.summary.total_disabled_members, 1);
  assertEquals(plan.summary.to_update_count, 0);
  assertEquals(plan.summary.not_found_count, 1);
  assertEquals(plan.updates, []);
});
