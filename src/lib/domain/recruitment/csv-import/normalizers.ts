import type { RecruitmentApplicationStatus, RecruitmentRole } from '../types';

export function normalizeHeaderKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function isValidCalendarYMD(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

export function normalizeDateToYMD(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (isoMatch) {
    const year = parseInt(isoMatch[1], 10);
    const month = parseInt(isoMatch[2], 10);
    const day = parseInt(isoMatch[3], 10);
    return isValidCalendarYMD(year, month, day)
      ? `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`
      : null;
  }

  const mdyMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/.exec(trimmed);
  if (mdyMatch) {
    const month = parseInt(mdyMatch[1], 10);
    const day = parseInt(mdyMatch[2], 10);
    let year = parseInt(mdyMatch[3], 10);
    if (mdyMatch[3].length === 2) {
      year = year <= 50 ? 2000 + year : 1900 + year;
    }
    if (!isValidCalendarYMD(year, month, day)) {
      return null;
    }
    const mm = String(month).padStart(2, '0');
    const dd = String(day).padStart(2, '0');
    return `${year}-${mm}-${dd}`;
  }

  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().split('T')[0];
  }

  return null;
}

export function normalizeIsoTimestamp(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString();
  }
  return null;
}

export function convertYearsToMonthYear(
  createdDateStr: string | null | undefined,
  yearsVal: string | number | null | undefined,
): string {
  const clean = String(yearsVal ?? '').trim();
  const monthYearPattern = /^\d{4} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)$/;
  if (monthYearPattern.test(clean)) {
    return clean;
  }

  let createdYear = new Date().getUTCFullYear();
  if (createdDateStr) {
    const parsed = new Date(createdDateStr);
    if (!Number.isNaN(parsed.getTime())) {
      createdYear = parsed.getUTCFullYear();
    }
  }

  const numYears = parseFloat(clean.replace(/[^0-9.]/g, '')) || 0;
  const targetYear = Math.max(1950, Math.round(createdYear - numYears));
  return `${targetYear} Jan`;
}

export function normalizeRecruitmentRole(value: string | null | undefined): RecruitmentRole {
  const clean = (value ?? '').trim().toLowerCase();
  if (clean.includes('prayer') || clean.includes('coach')) return 'Prayer Coach';
  if (clean.includes('backroom')) return 'Backroom Support';
  if (clean.includes('imt')) return 'IMT Support';
  if (clean.includes('vmt')) return 'VMT Support';
  return 'Usher';
}

export function normalizeRecruitmentStatus(
  value: string | null | undefined,
): RecruitmentApplicationStatus {
  const clean = (value ?? '').trim().toLowerCase();
  if (clean.includes('deploy')) return 'deployed';
  if (clean.includes('decline') || clean.includes('reject')) return 'declined';
  if (clean.includes('hold')) return 'on_hold';
  if (clean.includes('withdrawn')) return 'withdrawn';
  if (clean.includes('archive')) return 'archived';
  return 'active';
}

export type GlcStatus = 'Completed' | 'Ongoing' | 'None';

export interface ParsedGlcStatus {
  status: GlcStatus;
  isUnrecognized: boolean;
}

const GLC_COMPLETED_EXACT = new Set([
  'yes',
  'y',
  'true',
  'done',
  'finished',
  'complete',
  'completed',
  'graduated',
  'passed',
]);

const GLC_ONGOING_EXACT = new Set([
  'ongoing',
  'on-going',
  'on going',
  'in progress',
  'in-progress',
  'currently taking',
  'taking',
  'enrolled',
  'active',
]);

const GLC_NONE_EXACT = new Set([
  '',
  'none',
  'no',
  'n',
  'false',
  'n/a',
  'na',
  'not yet',
  'not started',
  'not completed',
  'not complete',
  'incomplete',
  '-',
]);

export function parseGlcStatus(rawValue: string | null | undefined): ParsedGlcStatus {
  const normalized = (rawValue ?? '').trim().toLowerCase().replace(/\s+/g, ' ');

  if (GLC_NONE_EXACT.has(normalized)) {
    return { status: 'None', isUnrecognized: false };
  }

  if (
    GLC_COMPLETED_EXACT.has(normalized) ||
    (!normalized.includes('incomplet') &&
      !normalized.startsWith('not ') &&
      (normalized.includes('complet') ||
        normalized.includes('finish') ||
        normalized.includes('graduat')))
  ) {
    return { status: 'Completed', isUnrecognized: false };
  }

  if (
    GLC_ONGOING_EXACT.has(normalized) ||
    normalized.includes('ong') ||
    normalized.includes('on-going') ||
    normalized.includes('on going') ||
    normalized.includes('in progress') ||
    normalized.includes('in-progress') ||
    normalized.includes('taking') ||
    normalized.includes('enroll')
  ) {
    return { status: 'Ongoing', isUnrecognized: false };
  }

  return { status: 'None', isUnrecognized: true };
}

export function normalizeGlcStatus(rawValue: string | null | undefined): GlcStatus {
  return parseGlcStatus(rawValue).status;
}
