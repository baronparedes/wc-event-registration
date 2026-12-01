import { formatMemberFieldLabel, normalizeText, normalizeTriplet } from './normalizers';
import type {
  BuildMemberCsvImportPreviewResult,
  ExistingMemberImportSnapshot,
  MemberCsvFieldChange,
  MemberCsvNewDetail,
  MemberCsvPreparedRowInput,
  MemberCsvPreviewOperation,
  MemberCsvPreviewRow,
  MemberCsvPreviewSummary,
} from './types';

function collectUpdateFieldChanges(
  matchedMember: ExistingMemberImportSnapshot,
  row: MemberCsvPreparedRowInput,
): MemberCsvFieldChange[] {
  const fieldChanges: MemberCsvFieldChange[] = [];

  if (matchedMember.member_id !== row.member_id) {
    fieldChanges.push({
      field: 'member_id',
      label: formatMemberFieldLabel('member_id'),
      old_value: matchedMember.member_id || null,
      new_value: row.member_id,
    });
  }
  if (matchedMember.first_name.trim() !== row.first_name.trim()) {
    fieldChanges.push({
      field: 'first_name',
      label: formatMemberFieldLabel('first_name'),
      old_value: matchedMember.first_name || null,
      new_value: row.first_name,
    });
  }
  if (matchedMember.last_name.trim() !== row.last_name.trim()) {
    fieldChanges.push({
      field: 'last_name',
      label: formatMemberFieldLabel('last_name'),
      old_value: matchedMember.last_name || null,
      new_value: row.last_name,
    });
  }
  if (matchedMember.nickname.trim() !== row.nickname.trim()) {
    fieldChanges.push({
      field: 'nickname',
      label: formatMemberFieldLabel('nickname'),
      old_value: matchedMember.nickname || null,
      new_value: row.nickname,
    });
  }
  if ((matchedMember.role ?? '').trim() !== row.role.trim()) {
    fieldChanges.push({
      field: 'role',
      label: formatMemberFieldLabel('role'),
      old_value: matchedMember.role || null,
      new_value: row.role,
    });
  }
  if ((matchedMember.category ?? '').trim() !== row.category.trim()) {
    fieldChanges.push({
      field: 'category',
      label: formatMemberFieldLabel('category'),
      old_value: matchedMember.category || null,
      new_value: row.category,
    });
  }
  if (row.email !== null) {
    const oldEmail = (matchedMember.email ?? '').trim().toLowerCase();
    const newEmail = row.email.trim().toLowerCase();
    if (oldEmail !== newEmail) {
      fieldChanges.push({
        field: 'email',
        label: formatMemberFieldLabel('email'),
        old_value: matchedMember.email || null,
        new_value: row.email,
      });
    }
  }
  if (row.phone !== null) {
    const oldPhone = (matchedMember.phone ?? '').trim();
    const newPhone = row.phone.trim();
    if (oldPhone !== newPhone) {
      fieldChanges.push({
        field: 'phone',
        label: formatMemberFieldLabel('phone'),
        old_value: matchedMember.phone || null,
        new_value: row.phone,
      });
    }
  }
  if (row.date_of_birth !== null) {
    const oldDob = (matchedMember.date_of_birth ?? '').trim();
    const newDob = row.date_of_birth.trim();
    if (oldDob !== newDob) {
      fieldChanges.push({
        field: 'date_of_birth',
        label: formatMemberFieldLabel('date_of_birth'),
        old_value: matchedMember.date_of_birth || null,
        new_value: row.date_of_birth,
      });
    }
  }

  const existingMeta = (matchedMember.metadata ?? {}) as Record<string, unknown>;
  for (const [key, rawNewVal] of Object.entries(row.metadata)) {
    const rawOldVal = existingMeta[key];
    const oldStr = rawOldVal !== undefined && rawOldVal !== null ? String(rawOldVal).trim() : null;
    const newStr = rawNewVal !== undefined && rawNewVal !== null ? String(rawNewVal).trim() : null;
    if (oldStr !== newStr) {
      fieldChanges.push({
        field: key,
        label: formatMemberFieldLabel(key),
        old_value: oldStr,
        new_value: newStr,
      });
    }
  }

  return fieldChanges;
}

function collectNewMemberDetails(row: MemberCsvPreparedRowInput): MemberCsvNewDetail[] {
  const details: MemberCsvNewDetail[] = [
    { field: 'member_id', label: formatMemberFieldLabel('member_id'), value: row.member_id },
    { field: 'first_name', label: formatMemberFieldLabel('first_name'), value: row.first_name },
    { field: 'last_name', label: formatMemberFieldLabel('last_name'), value: row.last_name },
    { field: 'nickname', label: formatMemberFieldLabel('nickname'), value: row.nickname },
    { field: 'role', label: formatMemberFieldLabel('role'), value: row.role },
    { field: 'category', label: formatMemberFieldLabel('category'), value: row.category },
  ];

  if (row.email) {
    details.push({ field: 'email', label: formatMemberFieldLabel('email'), value: row.email });
  }
  if (row.phone) {
    details.push({ field: 'phone', label: formatMemberFieldLabel('phone'), value: row.phone });
  }
  if (row.date_of_birth) {
    details.push({
      field: 'date_of_birth',
      label: formatMemberFieldLabel('date_of_birth'),
      value: row.date_of_birth,
    });
  }
  for (const [key, value] of Object.entries(row.metadata)) {
    if (value !== undefined && value !== null && String(value).trim().length > 0) {
      details.push({ field: key, label: formatMemberFieldLabel(key), value: String(value) });
    }
  }

  return details;
}

export function buildMemberCsvImportPreview(
  rows: MemberCsvPreparedRowInput[],
  existingMembers: ExistingMemberImportSnapshot[],
): BuildMemberCsvImportPreviewResult {
  const idMap = new Map(existingMembers.map((member) => [normalizeText(member.member_id), member]));
  const tripletMap = new Map<string, ExistingMemberImportSnapshot[]>();

  for (const member of existingMembers) {
    const key = normalizeTriplet(member.first_name, member.last_name, member.nickname);
    const list = tripletMap.get(key) ?? [];
    list.push(member);
    tripletMap.set(key, list);
  }

  const memberIdCounts = new Map<string, number>();
  const tripletCounts = new Map<string, number>();
  for (const row of rows) {
    memberIdCounts.set(row.member_id, (memberIdCounts.get(row.member_id) ?? 0) + 1);
    const key = normalizeTriplet(row.first_name, row.last_name, row.nickname);
    tripletCounts.set(key, (tripletCounts.get(key) ?? 0) + 1);
  }

  const targetedMemberIds = new Set<string>();
  const previewRows: MemberCsvPreviewRow[] = [];

  for (const row of rows) {
    const rowErrors: string[] = [];

    if ((memberIdCounts.get(row.member_id) ?? 0) > 1) {
      rowErrors.push('Member ID appears multiple times in this CSV batch.');
    }

    const rowTripletKey = normalizeTriplet(row.first_name, row.last_name, row.nickname);
    if ((tripletCounts.get(rowTripletKey) ?? 0) > 1) {
      rowErrors.push('Firstname + Surname + Nickname appears multiple times in this CSV batch.');
    }

    const memberIdMatch = idMap.get(row.member_id) ?? null;
    const tripletMatches = tripletMap.get(rowTripletKey) ?? [];

    if (tripletMatches.length > 1) {
      rowErrors.push('Multiple existing members match this name triplet.');
    }

    if (memberIdMatch && tripletMatches.length === 1 && tripletMatches[0].id !== memberIdMatch.id) {
      rowErrors.push(
        'RFID matches one member while Firstname+Surname+Nickname matches a different member.',
      );
    }

    let operation: MemberCsvPreviewOperation = 'insert';
    let targetUserId: string | undefined;
    let targetMemberId: string | undefined;

    if (rowErrors.length > 0) {
      operation = 'error';
    } else if (memberIdMatch) {
      operation = 'update';
      targetUserId = memberIdMatch.id;
      targetMemberId = memberIdMatch.member_id;
    } else if (tripletMatches.length === 1) {
      operation = 'update_member_id';
      targetUserId = tripletMatches[0].id;
      targetMemberId = tripletMatches[0].member_id;
    }

    if (targetUserId) {
      if (targetedMemberIds.has(targetUserId)) {
        operation = 'error';
        rowErrors.push('Another row already targets this same member.');
      }
      targetedMemberIds.add(targetUserId);
    }

    const matchedMember = memberIdMatch ?? (tripletMatches.length === 1 ? tripletMatches[0] : null);
    const fieldChanges =
      (operation === 'update' || operation === 'update_member_id') && matchedMember
        ? collectUpdateFieldChanges(matchedMember, row)
        : [];
    const newMemberDetails = operation === 'insert' ? collectNewMemberDetails(row) : [];

    previewRows.push({
      row_number: row.row_number,
      member_id: row.member_id,
      first_name: row.first_name,
      last_name: row.last_name,
      nickname: row.nickname,
      role: row.role,
      category: row.category,
      operation,
      target_user_id: targetUserId,
      target_member_id: targetMemberId,
      errors: rowErrors,
      field_changes: fieldChanges,
      new_member_details: newMemberDetails,
    });
  }

  const summary: MemberCsvPreviewSummary = {
    total_rows: previewRows.length,
    insert_count: previewRows.filter((row) => row.operation === 'insert').length,
    update_count: previewRows.filter((row) => row.operation === 'update').length,
    update_member_id_count: previewRows.filter((row) => row.operation === 'update_member_id')
      .length,
    error_count: previewRows.filter((row) => row.operation === 'error').length,
  };

  return { rows: previewRows, summary };
}
