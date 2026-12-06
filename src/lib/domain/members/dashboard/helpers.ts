import { MATRIX_SLOT_LABELS, SERVICE_SUNDAY_LABELS } from '@/lib/domain/services/service-matrix';

export const VMT_METADATA_KEYS = {
  id: ['ccf_vmt_id', 'ccf-vmt-id', 'CCF VMT ID'],
  date: ['ccf_vmt_date', 'ccf-vmt-date', 'CCF VMT Date'],
} as const;

export type MemberCcfVmtInfo = {
  isRegistered: boolean;
  ccfVmtId: string | null;
  ccfVmtDate: string | null;
};

export function getMemberCcfVmtInfo(
  metadata: Record<string, unknown> | null | undefined,
): MemberCcfVmtInfo {
  const ccfVmtId = getMetadataStringValue(metadata, VMT_METADATA_KEYS.id) ?? null;
  const ccfVmtDate = getMetadataStringValue(metadata, VMT_METADATA_KEYS.date) ?? null;

  return {
    isRegistered: Boolean(ccfVmtId),
    ccfVmtId,
    ccfVmtDate,
  };
}

export const PROMOTED_DGROUP_KEYS = {
  leader: ['dgroup_leader', 'dgroupleader', 'd_group_leader', 'DGroup Leader'],
  status: ['dgroup_status', 'dgroupstatus', 'd_group_status', 'DGroup Status'],
  memberSince: [
    'dgroup_member_since',
    'dgroupmember since',
    'd_group_member_since',
    'DGroup Member Since',
  ],
  isLeader: [
    'is_dgroup_leader',
    'isdgroupleader',
    'is_d_group_leader',
    'Is DGroup Leader',
    'dgroup_leader_status',
  ],
} as const;

export const SUNDAYS_CONFIG = [
  {
    key: 'first_sunday',
    label: SERVICE_SUNDAY_LABELS.first_sunday.label,
    shortLabel: SERVICE_SUNDAY_LABELS.first_sunday.shortLabel,
  },
  {
    key: 'second_sunday',
    label: SERVICE_SUNDAY_LABELS.second_sunday.label,
    shortLabel: SERVICE_SUNDAY_LABELS.second_sunday.shortLabel,
  },
  {
    key: 'third_sunday',
    label: SERVICE_SUNDAY_LABELS.third_sunday.label,
    shortLabel: SERVICE_SUNDAY_LABELS.third_sunday.shortLabel,
  },
  {
    key: 'fourth_sunday',
    label: SERVICE_SUNDAY_LABELS.fourth_sunday.label,
    shortLabel: SERVICE_SUNDAY_LABELS.fourth_sunday.shortLabel,
  },
  {
    key: 'fifth_sunday',
    label: SERVICE_SUNDAY_LABELS.fifth_sunday.label,
    shortLabel: SERVICE_SUNDAY_LABELS.fifth_sunday.shortLabel,
  },
] as const;

export const TIME_SLOTS_CONFIG = [
  { key: '9AM', label: MATRIX_SLOT_LABELS['9AM'] },
  { key: '12NN', label: MATRIX_SLOT_LABELS['12NN'] },
  { key: '3PM', label: MATRIX_SLOT_LABELS['3PM'] },
] as const;

export const MANILA_DATE_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Manila',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function getMetadataStringValue(
  metadata: Record<string, unknown> | null | undefined,
  candidateKeys: readonly string[],
): string | undefined {
  if (!metadata) return undefined;

  for (const candidate of candidateKeys) {
    const directVal = metadata[candidate];
    if (typeof directVal === 'string' && directVal.trim() !== '') {
      return directVal.trim();
    }
  }

  const normalizedCandidates = candidateKeys.map((k) => k.toLowerCase().replace(/[\s_-]+/g, ''));
  for (const [key, value] of Object.entries(metadata)) {
    if (typeof value === 'string' && value.trim() !== '') {
      const normalizedKey = key.toLowerCase().replace(/[\s_-]+/g, '');
      if (normalizedCandidates.includes(normalizedKey)) {
        return value.trim();
      }
    }
  }

  return undefined;
}

export function calculateAge(dobString: string | null | undefined, asOf: Date): number | null {
  if (!dobString) return null;
  const trimmed = dobString.trim();
  if (!trimmed) return null;

  const parts = trimmed.split(/[-/T ]/);
  if (parts.length < 3) return null;
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10) - 1;
  const day = parseInt(parts[2], 10);

  if (isNaN(year) || isNaN(month) || isNaN(day)) return null;

  const birthDate = new Date(year, month, day);
  if (isNaN(birthDate.getTime())) return null;

  let age = asOf.getFullYear() - birthDate.getFullYear();
  const m = asOf.getMonth() - birthDate.getMonth();
  if (m < 0 || (m === 0 && asOf.getDate() < birthDate.getDate())) {
    age--;
  }

  return age >= 0 && age <= 125 ? age : null;
}

export function parseSundayTimeSlots(value: unknown): Array<'9AM' | '12NN' | '3PM'> {
  if (typeof value !== 'string') return [];

  const rawTokens = value
    .split(/[,/]+/)
    .map((token) => token.trim().toUpperCase().replace(/\s+/g, ''));

  const parsed = new Set<'9AM' | '12NN' | '3PM'>();
  for (const token of rawTokens) {
    if (token === '9AM' || token === '9:00AM') parsed.add('9AM');
    if (token === '12NN' || token === '12PM' || token === '12:00NN' || token === '12:00PM') {
      parsed.add('12NN');
    }
    if (token === '3PM' || token === '3:00PM') parsed.add('3PM');
  }

  return Array.from(parsed);
}

export function extractPrimaryRole(rawRole?: unknown): string {
  if (typeof rawRole !== 'string' || !rawRole.trim()) {
    return 'General Volunteer';
  }
  const trimmed = rawRole.trim();
  const parts = trimmed.split(/\s*[/,]\s*/).filter(Boolean);
  return parts[0]?.trim() || 'General Volunteer';
}

function toManilaUtcDayIndex(date: Date): { dayIndex: number; dayOfWeek: number } | null {
  if (Number.isNaN(date.getTime())) return null;
  const formatted = MANILA_DATE_FORMATTER.format(date);
  const [yearStr, monthStr, dayStr] = formatted.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  if (Number.isNaN(year) || Number.isNaN(month) || Number.isNaN(day)) return null;
  const utcMs = Date.UTC(year, month - 1, day);
  return {
    dayIndex: Math.floor(utcMs / 86_400_000),
    dayOfWeek: new Date(utcMs).getUTCDay(),
  };
}

export function countSundaysSince(
  referenceIso: string | null | undefined,
  asOf: Date = new Date(),
): number | null {
  if (!referenceIso) return null;
  const refDate = new Date(referenceIso);
  const refDay = toManilaUtcDayIndex(refDate);
  const asOfDay = toManilaUtcDayIndex(asOf);
  if (!refDay || !asOfDay) return null;
  if (asOfDay.dayIndex <= refDay.dayIndex) return 0;

  // Days until the first Sunday strictly after refDay (0 = Sun -> +7, 6 = Sat -> +1)
  const firstSundayIndex = refDay.dayIndex + (7 - refDay.dayOfWeek);
  if (firstSundayIndex > asOfDay.dayIndex) return 0;

  return Math.floor((asOfDay.dayIndex - firstSundayIndex) / 7) + 1;
}

export function normalizeDGroupStatus(val: string | null): string | null {
  if (!val) return null;
  const trimmed = val.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  if (lower === 'leader' || lower === 'dgroup leader') return 'Leader';
  if (lower === 'member' || lower === 'dgroup member') return 'Member';
  if (lower === 'active') return 'Active';
  if (lower === 'inactive') return 'Inactive';
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}
