import type { AdminMemberExcuseRow, AdminMemberExcuseStatus } from './api';

const MANILA_TIME_ZONE = 'Asia/Manila';
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export const RETURNING_SOON_WINDOW_DAYS = 14;

export type MemberExcuseKpiFilter =
  | 'all'
  | 'on_long_leave'
  | 'upcoming_sunday'
  | 'pending_long_leave'
  | 'returning_soon';

export type MemberExcuseTypeFilter = 'all' | 'long_leave' | 'single_sunday';

export type MemberExcuseStatusFilter = 'all' | 'active_upcoming' | AdminMemberExcuseStatus;

export type MemberExcuseRecord = AdminMemberExcuseRow & {
  effectiveStartDate: string;
  effectiveEndDate: string;
  sundayCount: number;
  isCurrentlyOnLongLeave: boolean;
  coversUpcomingSunday: boolean;
  isPendingLongLeave: boolean;
  isReturningSoon: boolean;
  isActiveOrUpcoming: boolean;
};

export type MemberExcusesDashboardKpis = {
  currentlyOnLongLeaveCount: number;
  upcomingSundayExcusesCount: number;
  pendingLongLeavesCount: number;
  returningSoonCount: number;
};

export type MemberExcusesDashboardSummary = {
  todayDate: string;
  nextSundayDate: string;
  returningSoonEndDate: string;
  totalExcusesCount: number;
  kpis: MemberExcusesDashboardKpis;
};

export function getManilaTodayIso(asOf: Date = new Date()): string {
  return asOf.toLocaleDateString('en-CA', { timeZone: MANILA_TIME_ZONE });
}

function parseIsoDateToUtcMs(isoDate: string): number {
  const [yearStr, monthStr, dayStr] = isoDate.slice(0, 10).split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) {
    return NaN;
  }
  return Date.UTC(year, month - 1, day);
}

function formatUtcMsToIso(utcMs: number): string {
  const date = new Date(utcMs);
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDaysToIsoDate(isoDate: string, days: number): string {
  const utcMs = parseIsoDateToUtcMs(isoDate);
  if (Number.isNaN(utcMs)) {
    return isoDate;
  }
  return formatUtcMsToIso(utcMs + days * MS_PER_DAY);
}

export function getNextUpcomingSundayIso(todayIso: string): string {
  const utcMs = parseIsoDateToUtcMs(todayIso);
  if (Number.isNaN(utcMs)) {
    return todayIso;
  }
  const dayOfWeek = new Date(utcMs).getUTCDay();
  const daysUntilSunday = dayOfWeek === 0 ? 0 : 7 - dayOfWeek;
  return formatUtcMsToIso(utcMs + daysUntilSunday * MS_PER_DAY);
}

export function countSundaysInIsoRange(startIso: string, endIso: string): number {
  const startMs = parseIsoDateToUtcMs(startIso);
  const endMs = parseIsoDateToUtcMs(endIso);
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs < startMs) {
    return 0;
  }

  const startDow = new Date(startMs).getUTCDay();
  const daysToFirstSunday = startDow === 0 ? 0 : 7 - startDow;
  const firstSundayMs = startMs + daysToFirstSunday * MS_PER_DAY;

  if (firstSundayMs > endMs) {
    return 0;
  }

  return Math.floor((endMs - firstSundayMs) / (7 * MS_PER_DAY)) + 1;
}

export function formatIsoDateShort(isoDate: string): string {
  const utcMs = parseIsoDateToUtcMs(isoDate);
  if (Number.isNaN(utcMs)) {
    return isoDate;
  }
  return new Date(utcMs).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function enrichMemberExcuseRecord(
  row: AdminMemberExcuseRow,
  dates: { todayDate: string; nextSundayDate: string; returningSoonEndDate: string },
): MemberExcuseRecord {
  const effectiveStartDate = (row.start_date || row.request_date).slice(0, 10);
  const effectiveEndDate = (row.end_date || row.start_date || row.request_date).slice(0, 10);
  const sundayCount = Math.max(1, countSundaysInIsoRange(effectiveStartDate, effectiveEndDate));

  const isApproved = row.status === 'approved';
  const isPending = row.status === 'pending';

  const isCurrentlyOnLongLeave =
    row.is_long_leave &&
    isApproved &&
    effectiveStartDate <= dates.todayDate &&
    effectiveEndDate >= dates.todayDate;

  const coversUpcomingSunday =
    isApproved &&
    effectiveStartDate <= dates.nextSundayDate &&
    effectiveEndDate >= dates.nextSundayDate;

  const isPendingLongLeave = row.is_long_leave && isPending;

  const isReturningSoon =
    row.is_long_leave &&
    isApproved &&
    effectiveEndDate >= dates.todayDate &&
    effectiveEndDate <= dates.returningSoonEndDate;

  const isActiveOrUpcoming = (isApproved || isPending) && effectiveEndDate >= dates.todayDate;

  return {
    ...row,
    effectiveStartDate,
    effectiveEndDate,
    sundayCount,
    isCurrentlyOnLongLeave,
    coversUpcomingSunday,
    isPendingLongLeave,
    isReturningSoon,
    isActiveOrUpcoming,
  };
}
