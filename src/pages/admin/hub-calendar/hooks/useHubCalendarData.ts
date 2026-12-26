import { useMemo } from 'react';

import {
  type MemberScheduleEntry,
  type TimeSlot,
  useGetExcusedMembers,
} from '@/hooks/domain/members';
import {
  type ExcusedMemberMap,
  type MilestoneEntry,
  type ScheduledRecruitmentEntry,
  buildCalendarCells,
  buildExcusedMap,
  buildMilestoneEntries,
  buildMobileWeekCells,
  buildScheduledRecruitmentsMap,
  getMonthDayKeyFromMember,
  getMonthWeekRanges,
  toIsoDateKey,
  toMonthDayKey,
} from '@/lib/domain/hub-calendar';
import { type AdminMember } from '@/lib/domain/members';

const EMPTY_RECRUITMENTS: ScheduledRecruitmentEntry[] = [];

export function useHubCalendarData(
  scheduleEntries: MemberScheduleEntry[],
  members: AdminMember[],
  viewYear: number,
  viewMonthIndex: number,
  selectedDayNumber: number,
  scheduledRecruitments: ScheduledRecruitmentEntry[] = EMPTY_RECRUITMENTS,
) {
  const { data: excusedMembersArray = [] } = useGetExcusedMembers(viewYear, viewMonthIndex);

  const excusedMap: ExcusedMemberMap = useMemo(() => {
    return buildExcusedMap(excusedMembersArray, viewYear, viewMonthIndex);
  }, [excusedMembersArray, viewYear, viewMonthIndex]);

  const calendarCells = useMemo(() => {
    return buildCalendarCells(viewYear, viewMonthIndex);
  }, [viewYear, viewMonthIndex]);

  const daysInMonth = new Date(viewYear, viewMonthIndex + 1, 0).getDate();

  const scheduleMap = useMemo(() => {
    const map = new Map<string, MemberScheduleEntry[]>();
    for (const cell of calendarCells) {
      if (cell.isCurrentMonth && cell.isSunday && cell.sundayKey) {
        const matchingEntries = scheduleEntries.filter(
          (entry) => entry.sundayKey === cell.sundayKey,
        );
        map.set(cell.monthDayKey!, matchingEntries);
      }
    }
    return map;
  }, [scheduleEntries, calendarCells]);

  const milestoneEntries = useMemo(() => buildMilestoneEntries(members), [members]);

  const milestoneMap = useMemo(() => {
    const grouped = new Map<string, MilestoneEntry[]>();
    for (const entry of milestoneEntries) {
      const key = getMonthDayKeyFromMember(entry.member, entry.type);
      if (!key) continue;

      const existing = grouped.get(key) ?? [];
      existing.push(entry);
      grouped.set(key, existing);
    }
    return grouped;
  }, [milestoneEntries]);

  const currentMonthMilestoneEntries = useMemo(() => {
    return milestoneEntries.filter((entry) => {
      const key = getMonthDayKeyFromMember(entry.member, entry.type);
      if (!key) return false;
      const [month] = key.split('-').map(Number);
      return month === viewMonthIndex + 1;
    });
  }, [milestoneEntries, viewMonthIndex]);

  const birthdayCount = useMemo(
    () => currentMonthMilestoneEntries.filter((e) => e.type === 'birthday').length,
    [currentMonthMilestoneEntries],
  );

  const anniversaryCount = useMemo(
    () => currentMonthMilestoneEntries.filter((e) => e.type === 'wedding_anniversary').length,
    [currentMonthMilestoneEntries],
  );

  const selectedClampedDay = Math.min(selectedDayNumber, daysInMonth);
  const selectedMonthDayKey = toMonthDayKey(viewMonthIndex + 1, selectedClampedDay);
  const selectedIsoDateKey = toIsoDateKey(viewYear, viewMonthIndex + 1, selectedClampedDay);

  const recruitmentMap = useMemo(
    () => buildScheduledRecruitmentsMap(scheduledRecruitments, viewYear, viewMonthIndex),
    [scheduledRecruitments, viewYear, viewMonthIndex],
  );

  const recruitmentCount = useMemo(() => {
    let total = 0;
    for (const dayEntries of recruitmentMap.values()) {
      total += dayEntries.length;
    }
    return total;
  }, [recruitmentMap]);

  const selectedEntries = useMemo(
    () => scheduleMap.get(selectedMonthDayKey) ?? [],
    [scheduleMap, selectedMonthDayKey],
  );
  const selectedMilestones = useMemo(
    () => milestoneMap.get(selectedMonthDayKey) ?? [],
    [milestoneMap, selectedMonthDayKey],
  );
  const selectedRecruitments = useMemo(
    () => recruitmentMap.get(selectedIsoDateKey) ?? [],
    [recruitmentMap, selectedIsoDateKey],
  );

  const isCurrentSelectedSunday = calendarCells.some(
    (c) => c.dayNumber === selectedDayNumber && c.isSunday,
  );

  const entriesByTimeSlot = useMemo(() => {
    const grouped: Record<TimeSlot, MemberScheduleEntry[]> = {
      '9AM': [],
      '12NN': [],
      '3PM': [],
    };
    for (const entry of selectedEntries) {
      for (const slot of entry.timeSlots) {
        grouped[slot].push(entry);
      }
    }
    return grouped;
  }, [selectedEntries]);

  const monthWeeks = useMemo(
    () => getMonthWeekRanges(viewYear, viewMonthIndex),
    [viewYear, viewMonthIndex],
  );

  const currentWeekNumber = useMemo(() => {
    const matchingWeek = monthWeeks.find((w) =>
      w.days.some(
        (d) =>
          d.getFullYear() === viewYear &&
          d.getMonth() === viewMonthIndex &&
          d.getDate() === selectedDayNumber,
      ),
    );
    return matchingWeek ? matchingWeek.weekNumber : 1;
  }, [monthWeeks, viewYear, viewMonthIndex, selectedDayNumber]);

  const weekOptions = useMemo(() => {
    return monthWeeks.map((week) => ({
      weekNumber: week.weekNumber,
      isAvailable: true,
    }));
  }, [monthWeeks]);

  const activeWeek = monthWeeks.find((w) => w.weekNumber === currentWeekNumber) ?? monthWeeks[0];

  const mobileWeekCells = useMemo(() => {
    if (!activeWeek) return [];
    return buildMobileWeekCells(
      activeWeek,
      viewYear,
      viewMonthIndex,
      scheduleMap,
      milestoneMap,
      recruitmentMap,
    );
  }, [activeWeek, viewYear, viewMonthIndex, scheduleMap, milestoneMap, recruitmentMap]);

  return {
    calendarCells,
    scheduleMap,
    excusedMap,
    milestoneEntries,
    milestoneMap,
    recruitmentMap,
    recruitmentCount,
    currentMonthMilestoneEntries,
    birthdayCount,
    anniversaryCount,
    selectedEntries,
    selectedMilestones,
    selectedRecruitments,
    isCurrentSelectedSunday,
    entriesByTimeSlot,
    monthWeeks,
    currentWeekNumber,
    weekOptions,
    mobileWeekCells,
  };
}
