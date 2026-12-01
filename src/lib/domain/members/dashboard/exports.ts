import { MANILA_DATE_FORMATTER } from './helpers';
import type { InactiveVolunteerRow, VmtMigrationMissingMemberRow } from './types';

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = value == null ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildInactiveVolunteersCsvExport(
  members: InactiveVolunteerRow[],
  asOf: Date = new Date(),
): { csvText: string; filename: string } {
  const headers = [
    'Member ID',
    'Full Name',
    'Role',
    'Email',
    'Phone',
    'Status',
    'Last Attended',
    'Sundays Inactive',
  ];

  const rows = members.map((member) => {
    const lastAttendedDate = member.lastActivity
      ? MANILA_DATE_FORMATTER.format(new Date(member.lastActivity))
      : 'Never attended';

    return [
      member.memberId,
      member.fullName,
      member.role,
      member.email ?? '',
      member.phone ?? '',
      member.neverAttended ? 'Never attended' : 'Inactive',
      lastAttendedDate,
      String(member.sundaysInactive),
    ];
  });

  const csvText = [headers, ...rows]
    .map((row) => row.map((cell) => escapeCsvCell(cell)).join(','))
    .join('\n');

  const dateStamp = MANILA_DATE_FORMATTER.format(asOf);
  return {
    csvText,
    filename: `inactive-volunteers-${dateStamp}.csv`,
  };
}

export function buildMissingVmtMembersCsvExport(
  members: VmtMigrationMissingMemberRow[],
  asOf: Date = new Date(),
): { csvText: string; filename: string } {
  const headers = [
    'Member ID',
    'Full Name',
    'Role',
    'Email',
    'Phone',
    'Missing Status',
    'CCF VMT ID',
    'CCF VMT Date',
  ];

  const rows = members.map((member) => {
    let missingStatus = 'Missing VMT Date';
    if (!member.hasCcfVmtId && !member.hasCcfVmtDate) {
      missingStatus = 'Missing ID & Date';
    } else if (!member.hasCcfVmtId) {
      missingStatus = 'Missing VMT ID';
    }

    return [
      member.memberId,
      member.fullName,
      member.role,
      member.email ?? '',
      member.phone ?? '',
      missingStatus,
      member.ccfVmtId ?? '',
      member.ccfVmtDate ?? '',
    ];
  });

  const csvText = [headers, ...rows]
    .map((row) => row.map((cell) => escapeCsvCell(cell)).join(','))
    .join('\n');

  const dateStamp = MANILA_DATE_FORMATTER.format(asOf);
  return {
    csvText,
    filename: `missing-ccf-vmt-${dateStamp}.csv`,
  };
}
