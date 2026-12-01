import { type SheetCellUpdate, columnIndexToA1, quoteA1SheetTitle } from '@/shared/googleSheets.ts';

export const DELETED_RFID_SUFFIX = '_deleted';

const MEMBER_ID_ALIASES = new Set(['rfid', 'memberid', 'member_id']);

export interface DisabledHubMember {
  id: string;
  member_id: string;
  first_name: string | null;
  last_name: string | null;
  nickname: string | null;
  email: string | null;
}

export type ReverseSyncRowStatus = 'will_update' | 'already_marked' | 'not_found_in_sheet';

export interface ReverseSyncMemberRow {
  status: ReverseSyncRowStatus;
  member_uuid: string;
  row_number: number | null;
  cell_range: string | null;
  current_rfid: string;
  next_rfid: string | null;
  first_name: string;
  last_name: string;
  nickname: string;
  email: string | null;
}

export interface ReverseSyncSummary {
  total_disabled_members: number;
  total_sheet_rows: number;
  to_update_count: number;
  already_marked_count: number;
  not_found_count: number;
}

export interface ReverseSyncPlan {
  sheet_title: string;
  rfid_column_letter: string;
  summary: ReverseSyncSummary;
  rows: ReverseSyncMemberRow[];
  updates: SheetCellUpdate[];
}

function normalizeLookupHeaderKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

function normalizeText(value: string | null | undefined): string {
  return (value ?? '').trim();
}

export function hasDeletedRfidSuffix(rfid: string): boolean {
  return rfid.trim().toLowerCase().endsWith(DELETED_RFID_SUFFIX);
}

export function stripDeletedRfidSuffix(rfid: string): string {
  const trimmed = rfid.trim();
  if (!hasDeletedRfidSuffix(trimmed)) {
    return trimmed;
  }
  return trimmed.slice(0, trimmed.length - DELETED_RFID_SUFFIX.length);
}

export function findRfidColumnIndex(headers: string[]): number {
  for (let colIndex = 0; colIndex < headers.length; colIndex += 1) {
    const key = normalizeLookupHeaderKey(headers[colIndex] ?? '');
    if (MEMBER_ID_ALIASES.has(key)) {
      return colIndex;
    }
  }
  return -1;
}

export function buildReverseSyncPlan(params: {
  sheetTitle: string;
  sheetValues: string[][];
  disabledMembers: DisabledHubMember[];
}): ReverseSyncPlan {
  const { sheetTitle, sheetValues, disabledMembers } = params;

  const normalizedMembers = disabledMembers
    .map((member) => ({
      ...member,
      member_id: normalizeText(member.member_id),
      first_name: normalizeText(member.first_name),
      last_name: normalizeText(member.last_name),
      nickname: normalizeText(member.nickname),
      email: normalizeText(member.email) || null,
    }))
    .filter((member) => member.member_id.length > 0);

  if (sheetValues.length === 0) {
    const notFoundRows: ReverseSyncMemberRow[] = normalizedMembers
      .map((member) => ({
        status: 'not_found_in_sheet' as const,
        member_uuid: member.id,
        row_number: null,
        cell_range: null,
        current_rfid: member.member_id,
        next_rfid: null,
        first_name: member.first_name,
        last_name: member.last_name,
        nickname: member.nickname,
        email: member.email,
      }))
      .sort((a, b) =>
        `${a.last_name} ${a.first_name} ${a.current_rfid}`.localeCompare(
          `${b.last_name} ${b.first_name} ${b.current_rfid}`,
        ),
      );

    return {
      sheet_title: sheetTitle,
      rfid_column_letter: '',
      summary: {
        total_disabled_members: normalizedMembers.length,
        total_sheet_rows: 0,
        to_update_count: 0,
        already_marked_count: 0,
        not_found_count: notFoundRows.length,
      },
      rows: notFoundRows,
      updates: [],
    };
  }

  const headers = sheetValues[0] ?? [];
  const rfidColIndex = findRfidColumnIndex(headers);
  if (rfidColIndex === -1) {
    throw new Error('Google Sheet is missing a required RFID/Member ID column.');
  }

  const rfidColLetter = columnIndexToA1(rfidColIndex);
  const quotedTitle = quoteA1SheetTitle(sheetTitle);

  const memberByRfidKey = new Map<string, (typeof normalizedMembers)[number]>();
  for (const member of normalizedMembers) {
    const exactKey = member.member_id.toLowerCase();
    if (!memberByRfidKey.has(exactKey)) {
      memberByRfidKey.set(exactKey, member);
    }
    const baseKey = stripDeletedRfidSuffix(member.member_id).toLowerCase();
    if (baseKey && !memberByRfidKey.has(baseKey)) {
      memberByRfidKey.set(baseKey, member);
    }
  }

  const willUpdateRows: ReverseSyncMemberRow[] = [];
  const alreadyMarkedRows: ReverseSyncMemberRow[] = [];
  const updates: SheetCellUpdate[] = [];
  const matchedMemberIds = new Set<string>();
  let totalSheetRows = 0;

  for (let rowIndex = 1; rowIndex < sheetValues.length; rowIndex += 1) {
    const cells = sheetValues[rowIndex] ?? [];
    const hasAnyValue = cells.some((cell) => normalizeText(cell).length > 0);
    if (!hasAnyValue) {
      continue;
    }

    totalSheetRows += 1;
    const rawRfid = normalizeText(cells[rfidColIndex]);
    if (!rawRfid) {
      continue;
    }

    const rowNumber = rowIndex + 1;
    const cellRange = `${quotedTitle}!${rfidColLetter}${rowNumber}`;

    if (hasDeletedRfidSuffix(rawRfid)) {
      const baseKey = stripDeletedRfidSuffix(rawRfid).toLowerCase();
      const matched = memberByRfidKey.get(rawRfid.toLowerCase()) ?? memberByRfidKey.get(baseKey);
      if (matched) {
        matchedMemberIds.add(matched.id);
        alreadyMarkedRows.push({
          status: 'already_marked',
          member_uuid: matched.id,
          row_number: rowNumber,
          cell_range: cellRange,
          current_rfid: rawRfid,
          next_rfid: null,
          first_name: matched.first_name,
          last_name: matched.last_name,
          nickname: matched.nickname,
          email: matched.email,
        });
      }
      continue;
    }

    const matched = memberByRfidKey.get(rawRfid.toLowerCase());
    if (!matched) {
      continue;
    }

    matchedMemberIds.add(matched.id);
    const nextRfid = `${rawRfid}${DELETED_RFID_SUFFIX}`;
    willUpdateRows.push({
      status: 'will_update',
      member_uuid: matched.id,
      row_number: rowNumber,
      cell_range: cellRange,
      current_rfid: rawRfid,
      next_rfid: nextRfid,
      first_name: matched.first_name,
      last_name: matched.last_name,
      nickname: matched.nickname,
      email: matched.email,
    });
    updates.push({
      range: cellRange,
      value: nextRfid,
    });
  }

  const notFoundRows: ReverseSyncMemberRow[] = normalizedMembers
    .filter((member) => !matchedMemberIds.has(member.id))
    .map((member) => ({
      status: 'not_found_in_sheet' as const,
      member_uuid: member.id,
      row_number: null,
      cell_range: null,
      current_rfid: member.member_id,
      next_rfid: null,
      first_name: member.first_name,
      last_name: member.last_name,
      nickname: member.nickname,
      email: member.email,
    }))
    .sort((a, b) =>
      `${a.last_name} ${a.first_name} ${a.current_rfid}`.localeCompare(
        `${b.last_name} ${b.first_name} ${b.current_rfid}`,
      ),
    );

  return {
    sheet_title: sheetTitle,
    rfid_column_letter: rfidColLetter,
    summary: {
      total_disabled_members: normalizedMembers.length,
      total_sheet_rows: totalSheetRows,
      to_update_count: willUpdateRows.length,
      already_marked_count: alreadyMarkedRows.length,
      not_found_count: notFoundRows.length,
    },
    rows: [...willUpdateRows, ...alreadyMarkedRows, ...notFoundRows],
    updates,
  };
}
