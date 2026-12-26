import type { MemberScheduleEntry, SundayKey, TimeSlot } from '@/lib/domain/members';

import type {
  CalendarCell,
  ExcusedMemberMap,
  ExcusedSlotData,
  MilestoneEntry,
  ScheduledRecruitmentEntry,
  WeekCell,
  WeekRange,
} from './types';

export const HUB_CALENDAR_TIMEZONE = 'Asia/Manila';

export function toManilaIsoDateKey(isoTimestamp: string): string | null {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return null;

  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: HUB_CALENDAR_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const year = parts.find((p) => p.type === 'year')?.value;
  const month = parts.find((p) => p.type === 'month')?.value;
  const day = parts.find((p) => p.type === 'day')?.value;

  if (!year || !month || !day) return null;
  return `${year}-${month}-${day}`;
}

export function buildScheduledRecruitmentsMap(
  entries: readonly ScheduledRecruitmentEntry[],
  viewYear: number,
  viewMonthIndex: number,
): Map<string, ScheduledRecruitmentEntry[]> {
  const monthPrefix = `${viewYear}-${String(viewMonthIndex + 1).padStart(2, '0')}-`;

  // Deduplicate by (applicationId, stepNumber, attemptNumber), keeping the newest transaction
  const latestByAttempt = new Map<string, ScheduledRecruitmentEntry>();
  for (const entry of entries) {
    const attemptKey = `${entry.applicationId}:${entry.stepNumber}:${entry.attemptNumber}`;
    const existing = latestByAttempt.get(attemptKey);
    if (!existing) {
      latestByAttempt.set(attemptKey, entry);
      continue;
    }
    const existingTime = new Date(existing.createdAt).getTime();
    const entryTime = new Date(entry.createdAt).getTime();
    if (entryTime >= existingTime) {
      latestByAttempt.set(attemptKey, entry);
    }
  }

  const grouped = new Map<string, ScheduledRecruitmentEntry[]>();
  for (const entry of latestByAttempt.values()) {
    const isoDate = entry.isoDate || toManilaIsoDateKey(entry.scheduledAt);
    if (!isoDate || !isoDate.startsWith(monthPrefix)) continue;

    const bucket = grouped.get(isoDate) ?? [];
    bucket.push({ ...entry, isoDate });
    grouped.set(isoDate, bucket);
  }

  for (const bucket of grouped.values()) {
    bucket.sort((a, b) => {
      const timeDiff = new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime();
      if (timeDiff !== 0) return timeDiff;
      return a.fullName.localeCompare(b.fullName);
    });
  }

  return grouped;
}

export const SUNDAY_KEYS: SundayKey[] = [
  'first_sunday',
  'second_sunday',
  'third_sunday',
  'fourth_sunday',
  'fifth_sunday',
];

export function toMonthDayKey(month: number, day: number): string {
  return `${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`;
}

export function toIsoDateKey(year: number, month: number, day: number): string {
  return `${year}-${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`;
}

/**
 * Normalizes member role strings (including compound roles and shorthand)
 * to standard staffing role categories: 'Usher', 'Backroom Support', 'Prayer Coach', 'IMT Support', 'VMT Support', 'OIC'.
 */
export function normalizeStaffingRole(rawRole?: string | null): string {
  if (!rawRole || !rawRole.trim()) {
    return 'General Volunteer';
  }
  const trimmed = rawRole.trim();
  const firstPart = trimmed.split(/\s*[/,]\s*/)[0].trim();

  if (/^usher/i.test(firstPart)) return 'Usher';
  if (/^(?:backroom|bkrm)/i.test(firstPart)) return 'Backroom Support';
  if (/^prayer\s*coach|^pc\b/i.test(firstPart)) return 'Prayer Coach';
  if (/^imt/i.test(firstPart)) return 'IMT Support';
  if (/^vmt/i.test(firstPart)) return 'VMT Support';
  if (/^oic/i.test(firstPart)) return 'OIC';

  return firstPart || 'General Volunteer';
}

/**
 * Parses a services string (e.g. "9AM, 12NN", "9am", "All") into a set of TimeSlot enum values.
 * Empty text or "All" implies all service slots.
 */
export function parseServiceSlots(servicesText?: string | null): Set<TimeSlot> {
  const slots = new Set<TimeSlot>();
  if (!servicesText || !servicesText.trim()) {
    slots.add('9AM');
    slots.add('12NN');
    slots.add('3PM');
    return slots;
  }

  const normalized = servicesText.toUpperCase();
  if (normalized.includes('ALL')) {
    slots.add('9AM');
    slots.add('12NN');
    slots.add('3PM');
    return slots;
  }

  const tokens = normalized.split(/[,;/]+/).map((t) => t.trim().replace(/\s+/g, ''));
  for (const token of tokens) {
    if (token === '9AM' || token === '9:00AM' || token.startsWith('9AM')) {
      slots.add('9AM');
    }
    if (
      token === '12NN' ||
      token === '12:00NN' ||
      token === '12PM' ||
      token === '12:00PM' ||
      token.startsWith('12NN')
    ) {
      slots.add('12NN');
    }
    if (token === '3PM' || token === '3:00PM' || token.startsWith('3PM')) {
      slots.add('3PM');
    }
  }

  return slots;
}

export function getMonthWeekRanges(year: number, monthIndex: number): WeekRange[] {
  const firstDay = new Date(year, monthIndex, 1);
  const lastDay = new Date(year, monthIndex + 1, 0);

  const startDayOfWeek = firstDay.getDay();
  const diffToMonday = startDayOfWeek === 0 ? 6 : startDayOfWeek - 1;
  const firstMonday = new Date(year, monthIndex, 1 - diffToMonday);

  const lastDayOfWeek = lastDay.getDay();
  const diffToSunday = lastDayOfWeek === 0 ? 0 : 7 - lastDayOfWeek;
  const lastSunday = new Date(
    lastDay.getFullYear(),
    lastDay.getMonth(),
    lastDay.getDate() + diffToSunday,
  );

  const weeks: WeekRange[] = [];
  let currMonday = new Date(firstMonday);
  let weekIndex = 1;

  while (currMonday <= lastSunday) {
    const days: Date[] = [];
    for (let i = 0; i < 7; i++) {
      days.push(
        new Date(currMonday.getFullYear(), currMonday.getMonth(), currMonday.getDate() + i),
      );
    }
    weeks.push({
      weekNumber: weekIndex,
      startDate: new Date(currMonday),
      endDate: new Date(days[6]),
      days,
    });
    currMonday = new Date(
      currMonday.getFullYear(),
      currMonday.getMonth(),
      currMonday.getDate() + 7,
    );
    weekIndex++;
  }

  return weeks;
}

export function buildCalendarCells(year: number, monthIndex: number): CalendarCell[] {
  const cells: CalendarCell[] = [];
  const firstDay = new Date(year, monthIndex, 1);
  const lastDay = new Date(year, monthIndex + 1, 0);

  const daysInMonth = lastDay.getDate();
  const startDayOfWeek = firstDay.getDay();

  // Padding start
  for (let i = 0; i < startDayOfWeek; i++) {
    cells.push({
      dayNumber: null,
      monthDayKey: null,
      isCurrentMonth: false,
      isSunday: false,
      sundayKey: null,
    });
  }

  // Current month
  let sundayCount = 0;
  for (let i = 1; i <= daysInMonth; i++) {
    const isSunday = (startDayOfWeek + i - 1) % 7 === 0;
    let sundayKey: SundayKey | null = null;
    if (isSunday) {
      sundayKey = SUNDAY_KEYS[sundayCount];
      sundayCount++;
    }

    cells.push({
      dayNumber: i,
      monthDayKey: toMonthDayKey(monthIndex + 1, i),
      isoDate: toIsoDateKey(year, monthIndex + 1, i),
      isCurrentMonth: true,
      isSunday,
      sundayKey,
    });
  }

  // Padding end
  const remainingCells = 42 - cells.length;
  for (let i = 0; i < remainingCells; i++) {
    cells.push({
      dayNumber: null,
      monthDayKey: null,
      isCurrentMonth: false,
      isSunday: false,
      sundayKey: null,
    });
  }

  return cells;
}

export function buildMobileWeekCells(
  weekRange: WeekRange,
  viewYear: number,
  viewMonthIndex: number,
  scheduleMap: Map<string, MemberScheduleEntry[]>,
  milestoneMap: Map<string, MilestoneEntry[]>,
  recruitmentMap?: Map<string, ScheduledRecruitmentEntry[]>,
): WeekCell[] {
  return weekRange.days
    .filter((date) => date.getFullYear() === viewYear && date.getMonth() === viewMonthIndex)
    .map((date) => {
      const isSunday = date.getDay() === 0;
      const monthDayKey = toMonthDayKey(date.getMonth() + 1, date.getDate());
      const isoDate = toIsoDateKey(date.getFullYear(), date.getMonth() + 1, date.getDate());

      let sundayKey: SundayKey | null = null;
      if (isSunday) {
        const sundayIndex = Math.floor((date.getDate() - 1) / 7);
        sundayKey = SUNDAY_KEYS[sundayIndex] ?? null;
      }

      const scheduleEntries = scheduleMap.get(monthDayKey) ?? [];
      const milestoneEntries = milestoneMap.get(monthDayKey) ?? [];
      const recruitmentEntries = recruitmentMap?.get(isoDate) ?? [];

      return {
        date,
        monthDayKey,
        isoDate,
        scheduleEntries,
        milestoneEntries,
        ...(recruitmentMap ? { recruitmentEntries } : {}),
        isSunday,
        sundayKey,
      };
    });
}

/**
 * Retrieves the excused status and reason for a member on a given date key.
 * Supports matching against both users.id (UUID) and users.member_id (e.g. "WC-001"),
 * with case-insensitive and whitespace-tolerant matching.
 *
 * If `serviceSlot` is provided, verifies if the member is excused for that specific slot and returns that slot's reason.
 * If `serviceSlot` is omitted, returns true if the member is excused for ANY slot on that date, and the first available reason.
 */
export function getMemberExcusedDetails(
  excusedMap: ExcusedMemberMap | undefined,
  dateKey: string | null | undefined,
  member: { id?: string | null; member_id?: string | null },
  serviceSlot?: TimeSlot,
): {
  isExcused: boolean;
  reason?: string;
  status?: 'approved' | 'pending';
  isLongLeave?: boolean;
} {
  if (!excusedMap || !dateKey) return { isExcused: false };
  const memberMap = excusedMap.get(dateKey);
  if (!memberMap) return { isExcused: false };

  let entry: Set<TimeSlot> | ExcusedSlotData | undefined;
  if (member.id) {
    entry = memberMap.get(member.id.toLowerCase());
  }
  if (!entry && member.member_id) {
    entry = memberMap.get(member.member_id.trim().toLowerCase());
  }

  if (!entry) return { isExcused: false };

  const slots = entry instanceof Set ? entry : entry.slots;
  const reasons = entry instanceof Set ? undefined : entry.reasons;
  const status = entry instanceof Set ? undefined : entry.status;
  const isLongLeave = entry instanceof Set ? undefined : entry.isLongLeave;

  if (!slots || slots.size === 0) return { isExcused: false };

  if (serviceSlot) {
    const isExcused = slots.has(serviceSlot);
    return {
      isExcused,
      reason: isExcused ? (reasons?.get(serviceSlot) ?? '') : undefined,
      status: isExcused ? status : undefined,
      isLongLeave: isExcused ? isLongLeave : undefined,
    };
  }

  const firstReason = reasons ? Array.from(reasons.values())[0] : undefined;
  return {
    isExcused: true,
    reason: firstReason,
    status,
    isLongLeave,
  };
}

/**
 * Checks if a member is excused for a given date key.
 * Supports matching against both users.id (UUID) and users.member_id (e.g. "WC-001"),
 * with case-insensitive and whitespace-tolerant matching.
 *
 * If `serviceSlot` is provided, verifies if the member is excused for that specific slot.
 * If `serviceSlot` is omitted, returns true if the member is excused for ANY slot on that date (for calendar day views).
 */
export function isMemberExcused(
  excusedMap: ExcusedMemberMap | undefined,
  dateKey: string | null | undefined,
  member: { id?: string | null; member_id?: string | null },
  serviceSlot?: TimeSlot,
): boolean {
  return getMemberExcusedDetails(excusedMap, dateKey, member, serviceSlot).isExcused;
}

export type RawExcusedRecord = {
  userId?: string | null;
  memberId?: string | null;
  requestDate?: string | null;
  services?: string | null;
  reason?: string | null;
  status?: 'approved' | 'pending' | null;
  isLongLeave?: boolean | null;
};

export function buildExcusedMap(
  records: readonly RawExcusedRecord[],
  viewYear: number,
  viewMonthIndex: number,
): ExcusedMemberMap {
  const map: ExcusedMemberMap = new Map();
  for (const record of records) {
    if (!record.requestDate) continue;
    const cleanDate = record.requestDate.trim().split('T')[0];
    const parts = cleanDate.split('-');
    if (parts.length >= 3) {
      const recordYear = parseInt(parts[0], 10);
      const recordMonth = parseInt(parts[1], 10);
      const recordDay = parseInt(parts[2], 10);

      if (recordYear !== viewYear || recordMonth !== viewMonthIndex + 1 || isNaN(recordDay)) {
        continue;
      }

      const isoKey = toIsoDateKey(recordYear, recordMonth, recordDay);
      if (!map.has(isoKey)) {
        map.set(isoKey, new Map());
      }
      const memberMap = map.get(isoKey)!;
      const slots = parseServiceSlots(record.services);
      const recordStatus: 'approved' | 'pending' =
        record.status === 'pending' ? 'pending' : 'approved';
      const isLongLeave = Boolean(record.isLongLeave);

      const addSlots = (id: string) => {
        const key = id.trim().toLowerCase();
        const existing = memberMap.get(key);
        let slotSet: Set<TimeSlot>;
        let reasonMap: Map<TimeSlot, string>;

        if (!existing) {
          slotSet = new Set<TimeSlot>();
          reasonMap = new Map<TimeSlot, string>();
          memberMap.set(key, {
            slots: slotSet,
            reasons: reasonMap,
            status: recordStatus,
            isLongLeave,
          });
        } else if (existing instanceof Set) {
          slotSet = existing;
          reasonMap = new Map<TimeSlot, string>();
          memberMap.set(key, {
            slots: slotSet,
            reasons: reasonMap,
            status: recordStatus,
            isLongLeave,
          });
        } else {
          slotSet = existing.slots;
          reasonMap = existing.reasons ?? new Map<TimeSlot, string>();
          existing.reasons = reasonMap;
          if (recordStatus === 'approved') {
            existing.status = 'approved';
          } else if (!existing.status) {
            existing.status = recordStatus;
          }
          if (isLongLeave) {
            existing.isLongLeave = true;
          }
        }

        for (const slot of slots) {
          slotSet.add(slot);
          if (record.reason) {
            reasonMap.set(slot, record.reason);
          }
        }
      };

      if (record.userId) {
        addSlots(record.userId);
      }
      if (record.memberId) {
        addSlots(record.memberId);
      }
    }
  }
  return map;
}
