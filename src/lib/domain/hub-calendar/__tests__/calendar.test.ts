import { describe, expect, it } from 'vitest';

import type { TimeSlot } from '@/lib/domain/members';

import {
  buildCalendarCells,
  buildExcusedMap,
  buildMobileWeekCells,
  buildScheduledRecruitmentsMap,
  getMemberExcusedDetails,
  getMonthWeekRanges,
  isMemberExcused,
  parseServiceSlots,
  toIsoDateKey,
  toManilaIsoDateKey,
  toMonthDayKey,
} from '../calendar';
import type {
  ExcusedMemberMap,
  ExcusedSlotData,
  MilestoneEntry,
  ScheduledRecruitmentEntry,
} from '../types';

describe('hub-calendar calendar utils', () => {
  it('formats month and day keys with padding', () => {
    expect(toMonthDayKey(1, 5)).toBe('01-05');
    expect(toMonthDayKey(12, 25)).toBe('12-25');
  });

  describe('toIsoDateKey', () => {
    it('formats full ISO date keys with padding for single digit month and day', () => {
      expect(toIsoDateKey(2026, 9, 5)).toBe('2026-09-05');
    });

    it('formats full ISO date keys without padding for double digit month and day', () => {
      expect(toIsoDateKey(2026, 12, 25)).toBe('2026-12-25');
    });

    it('handles zero or negative year correctly', () => {
      expect(toIsoDateKey(0, 1, 1)).toBe('0-01-01');
      expect(toIsoDateKey(-2026, 5, 10)).toBe('-2026-05-10');
    });
  });

  describe('parseServiceSlots', () => {
    it('returns all slots for null, undefined, or empty string', () => {
      expect(Array.from(parseServiceSlots(null))).toEqual(['9AM', '12NN', '3PM']);
      expect(Array.from(parseServiceSlots(''))).toEqual(['9AM', '12NN', '3PM']);
      expect(Array.from(parseServiceSlots('   '))).toEqual(['9AM', '12NN', '3PM']);
    });

    it('returns all slots if "all" is present in text', () => {
      expect(Array.from(parseServiceSlots('All Services'))).toEqual(['9AM', '12NN', '3PM']);
      expect(Array.from(parseServiceSlots('ALL'))).toEqual(['9AM', '12NN', '3PM']);
    });

    it('parses comma-separated service slots case-insensitively', () => {
      const slots = parseServiceSlots('9am, 12nn');
      expect(slots.has('9AM')).toBe(true);
      expect(slots.has('12NN')).toBe(true);
      expect(slots.has('3PM')).toBe(false);
    });

    it('parses single slot or formatted strings like 9:00AM', () => {
      const slots = parseServiceSlots('9:00 AM');
      expect(slots.has('9AM')).toBe(true);
      expect(slots.has('12NN')).toBe(false);
    });

    it('parses 3PM slot', () => {
      const slots = parseServiceSlots('3pm');
      expect(slots.has('3PM')).toBe(true);
      expect(slots.has('9AM')).toBe(false);
    });
  });

  it('ensures every week starts on a Monday and ends on a Sunday with 7 days', () => {
    for (let month = 0; month < 12; month++) {
      const weeks = getMonthWeekRanges(2026, month);
      expect(weeks.length).toBeGreaterThanOrEqual(4);
      expect(weeks.length).toBeLessThanOrEqual(6);

      weeks.forEach((w, index) => {
        expect(w.weekNumber).toBe(index + 1);
        expect(w.days).toHaveLength(7);
        expect(w.days[0].getDay()).toBe(1); // Monday
        expect(w.days[6].getDay()).toBe(0); // Sunday
        expect(w.endDate.getDay()).toBe(0);
      });
    }
  });

  it('builds calendar cells for a month with 42 cells, correct Sunday keys, and isoDate', () => {
    const cells = buildCalendarCells(2026, 8); // Sep 2026
    expect(cells).toHaveLength(42);

    const currentMonthCells = cells.filter((c) => c.isCurrentMonth);
    expect(currentMonthCells).toHaveLength(30);
    expect(currentMonthCells[0].isoDate).toBe('2026-09-01');

    const sundays = currentMonthCells.filter((c) => c.isSunday);
    expect(sundays).toHaveLength(4);
    expect(sundays[0].sundayKey).toBe('first_sunday');
    expect(sundays[0].isoDate).toBe('2026-09-06');
    expect(sundays[1].sundayKey).toBe('second_sunday');
    expect(sundays[2].sundayKey).toBe('third_sunday');
    expect(sundays[3].sundayKey).toBe('fourth_sunday');
  });

  it('builds mobile week cells filtering only days within target month with isoDate', () => {
    const weeks = getMonthWeekRanges(2026, 8); // Sep 2026
    const week1 = weeks[0]; // Aug 31 to Sep 6

    const scheduleMap = new Map();
    const milestoneMap = new Map<string, MilestoneEntry[]>();

    const mobileCells = buildMobileWeekCells(week1, 2026, 8, scheduleMap, milestoneMap);
    // Aug 31 should be filtered out because it's not month index 8
    expect(mobileCells).toHaveLength(6);
    expect(mobileCells[0].monthDayKey).toBe('09-01');
    expect(mobileCells[0].isoDate).toBe('2026-09-01');
    expect(mobileCells[5].isSunday).toBe(true);
    expect(mobileCells[5].sundayKey).toBe('first_sunday');
    expect(mobileCells[5].isoDate).toBe('2026-09-06');
  });

  describe('isMemberExcused', () => {
    const excusedMap: ExcusedMemberMap = new Map([
      [
        '2026-09-20',
        new Map([
          ['mem-001', new Set(['9AM'])],
          ['550e8400-e29b-41d4-a716-446655440000', new Set(['9AM', '12NN'])],
          ['mem-all', new Set(['9AM', '12NN', '3PM'])],
        ]),
      ],
    ]);

    it('matches by member_id string in day view (without serviceSlot)', () => {
      expect(
        isMemberExcused(excusedMap, '2026-09-20', {
          id: 'other-id',
          member_id: 'MEM-001',
        }),
      ).toBe(true);
    });

    it('matches by member_id case-insensitively and with whitespace', () => {
      expect(
        isMemberExcused(excusedMap, '2026-09-20', {
          id: 'other-id',
          member_id: '  mem-001  ',
        }),
      ).toBe(true);
    });

    it('matches by user UUID (id)', () => {
      expect(
        isMemberExcused(excusedMap, '2026-09-20', {
          id: '550e8400-e29b-41d4-a716-446655440000',
          member_id: 'DIFFERENT-CODE',
        }),
      ).toBe(true);
    });

    it('evaluates specific serviceSlot correctly in slot view', () => {
      // mem-001 is only excused for 9AM
      expect(
        isMemberExcused(excusedMap, '2026-09-20', { id: 'other-id', member_id: 'MEM-001' }, '9AM'),
      ).toBe(true);

      expect(
        isMemberExcused(excusedMap, '2026-09-20', { id: 'other-id', member_id: 'MEM-001' }, '12NN'),
      ).toBe(false);

      expect(
        isMemberExcused(excusedMap, '2026-09-20', { id: 'other-id', member_id: 'MEM-001' }, '3PM'),
      ).toBe(false);

      // UUID user is excused for 9AM and 12NN, but not 3PM
      expect(
        isMemberExcused(
          excusedMap,
          '2026-09-20',
          { id: '550e8400-e29b-41d4-a716-446655440000', member_id: 'OTHER' },
          '12NN',
        ),
      ).toBe(true);

      expect(
        isMemberExcused(
          excusedMap,
          '2026-09-20',
          { id: '550e8400-e29b-41d4-a716-446655440000', member_id: 'OTHER' },
          '3PM',
        ),
      ).toBe(false);

      // mem-all is excused for all slots
      expect(
        isMemberExcused(excusedMap, '2026-09-20', { id: 'other-id', member_id: 'MEM-ALL' }, '3PM'),
      ).toBe(true);
    });

    it('returns false when member is not excused on that date', () => {
      expect(
        isMemberExcused(excusedMap, '2026-09-20', {
          id: 'unexcused-id',
          member_id: 'UNEXCUSED-MEM',
        }),
      ).toBe(false);
    });

    it('returns false for different dates or missing map', () => {
      expect(
        isMemberExcused(excusedMap, '2026-09-27', {
          id: '550e8400-e29b-41d4-a716-446655440000',
          member_id: 'MEM-001',
        }),
      ).toBe(false);

      expect(
        isMemberExcused(undefined, '2026-09-20', {
          id: '550e8400-e29b-41d4-a716-446655440000',
          member_id: 'MEM-001',
        }),
      ).toBe(false);
    });
  });

  describe('getMemberExcusedDetails', () => {
    const detailedExcusedMap: ExcusedMemberMap = new Map([
      [
        '2026-09-20',
        new Map<string, Set<TimeSlot> | ExcusedSlotData>([
          [
            'mem-with-reason',
            {
              slots: new Set<TimeSlot>(['9AM', '12NN']),
              reasons: new Map<TimeSlot, string>([
                ['9AM', 'Family reunion'],
                ['12NN', 'Family reunion lunch'],
              ]),
            },
          ],
          ['mem-legacy-set', new Set<TimeSlot>(['9AM'])],
        ]),
      ],
    ]);

    it('returns isExcused: true and the slot-specific reason', () => {
      const result9AM = getMemberExcusedDetails(
        detailedExcusedMap,
        '2026-09-20',
        { member_id: 'MEM-WITH-REASON' },
        '9AM',
      );
      expect(result9AM).toEqual({
        isExcused: true,
        reason: 'Family reunion',
      });

      const result12NN = getMemberExcusedDetails(
        detailedExcusedMap,
        '2026-09-20',
        { member_id: 'MEM-WITH-REASON' },
        '12NN',
      );
      expect(result12NN).toEqual({
        isExcused: true,
        reason: 'Family reunion lunch',
      });
    });

    it('returns isExcused: false when queried for an unexcused slot', () => {
      const result = getMemberExcusedDetails(
        detailedExcusedMap,
        '2026-09-20',
        { member_id: 'MEM-WITH-REASON' },
        '3PM',
      );
      expect(result).toEqual({
        isExcused: false,
        reason: undefined,
      });
    });

    it('handles legacy Set<TimeSlot> gracefully with undefined reason', () => {
      const result = getMemberExcusedDetails(
        detailedExcusedMap,
        '2026-09-20',
        { member_id: 'MEM-LEGACY-SET' },
        '9AM',
      );
      expect(result).toEqual({
        isExcused: true,
        reason: '',
      });
    });

    it('returns status and isLongLeave when available', () => {
      const mapWithLongLeave: ExcusedMemberMap = new Map([
        [
          '2026-09-20',
          new Map<string, Set<TimeSlot> | ExcusedSlotData>([
            [
              'mem-pending-leave',
              {
                slots: new Set<TimeSlot>(['9AM', '12NN']),
                reasons: new Map<TimeSlot, string>([['9AM', 'Sabbatical leave']]),
                status: 'pending',
                isLongLeave: true,
              },
            ],
          ]),
        ],
      ]);

      const result = getMemberExcusedDetails(
        mapWithLongLeave,
        '2026-09-20',
        { member_id: 'MEM-PENDING-LEAVE' },
        '9AM',
      );
      expect(result).toEqual({
        isExcused: true,
        reason: 'Sabbatical leave',
        status: 'pending',
        isLongLeave: true,
      });
    });

    it('returns isExcused: false for unknown member or missing map', () => {
      expect(
        getMemberExcusedDetails(detailedExcusedMap, '2026-09-20', { member_id: 'UNKNOWN' }, '9AM'),
      ).toEqual({ isExcused: false });

      expect(
        getMemberExcusedDetails(undefined, '2026-09-20', { member_id: 'MEM-WITH-REASON' }, '9AM'),
      ).toEqual({ isExcused: false });
    });
  });

  describe('buildExcusedMap', () => {
    it('correctly maps records with status and isLongLeave', () => {
      const records = [
        {
          memberId: 'MEM-001',
          requestDate: '2026-09-20',
          services: '9AM, 12NN',
          reason: 'Medical treatment',
          status: 'pending' as const,
          isLongLeave: true,
        },
      ];

      const map = buildExcusedMap(records, 2026, 8); // Sep 2026
      const details = getMemberExcusedDetails(map, '2026-09-20', { member_id: 'mem-001' }, '9AM');

      expect(details).toEqual({
        isExcused: true,
        reason: 'Medical treatment',
        status: 'pending',
        isLongLeave: true,
      });
    });
  });

  describe('toManilaIsoDateKey', () => {
    it('converts UTC timestamps near midnight into Asia/Manila calendar dates', () => {
      // 2026-09-05T16:30:00Z is 2026-09-06T00:30:00+08:00 in Asia/Manila
      expect(toManilaIsoDateKey('2026-09-05T16:30:00.000Z')).toBe('2026-09-06');
      expect(toManilaIsoDateKey('2026-09-06T09:00:00+08:00')).toBe('2026-09-06');
      expect(toManilaIsoDateKey('not-a-date')).toBeNull();
    });
  });

  describe('buildScheduledRecruitmentsMap', () => {
    const baseEntry: ScheduledRecruitmentEntry = {
      transactionId: 'tx-1',
      applicationId: 'app-1',
      stepNumber: 2,
      stepKey: 'interview',
      attemptNumber: 1,
      status: 'scheduled',
      scheduledAt: '2026-09-06T11:00:00+08:00',
      isoDate: '2026-09-06',
      assignedReviewerName: 'Reviewer A',
      fullName: 'Test Applicant One',
      nickname: 'Test One',
      avatarObjectKey: null,
      desiredRole: 'Usher',
      confirmedRole: null,
      applicationStatus: 'active',
      createdAt: '2026-09-01T08:00:00+08:00',
    };

    it('deduplicates rescheduled attempts keeping the newest transaction and sorts chronologically', () => {
      const entries: ScheduledRecruitmentEntry[] = [
        baseEntry,
        {
          ...baseEntry,
          transactionId: 'tx-1-rescheduled',
          scheduledAt: '2026-09-13T10:00:00+08:00',
          isoDate: '2026-09-13',
          createdAt: '2026-09-02T08:00:00+08:00',
        },
        {
          ...baseEntry,
          transactionId: 'tx-2',
          applicationId: 'app-2',
          stepNumber: 3,
          stepKey: 'orientation',
          status: 'completed',
          scheduledAt: '2026-09-13T09:00:00+08:00',
          isoDate: '2026-09-13',
          fullName: 'Test Applicant Two',
          createdAt: '2026-09-01T09:00:00+08:00',
        },
        {
          ...baseEntry,
          transactionId: 'tx-other-month',
          applicationId: 'app-3',
          scheduledAt: '2026-10-04T09:00:00+08:00',
          isoDate: '2026-10-04',
        },
      ];

      const map = buildScheduledRecruitmentsMap(entries, 2026, 8); // Sep 2026
      expect(map.has('2026-09-06')).toBe(false);
      expect(map.has('2026-10-04')).toBe(false);

      const sep13 = map.get('2026-09-13');
      expect(sep13).toHaveLength(2);
      expect(sep13?.[0].transactionId).toBe('tx-2');
      expect(sep13?.[0].status).toBe('completed');
      expect(sep13?.[1].transactionId).toBe('tx-1-rescheduled');
    });

    it('attaches recruitmentEntries in buildMobileWeekCells when recruitmentMap is provided', () => {
      const weeks = getMonthWeekRanges(2026, 8);
      const recruitmentMap = buildScheduledRecruitmentsMap([baseEntry], 2026, 8);
      const mobileCells = buildMobileWeekCells(
        weeks[0],
        2026,
        8,
        new Map(),
        new Map(),
        recruitmentMap,
      );

      const sep6 = mobileCells.find((cell) => cell.isoDate === '2026-09-06');
      expect(sep6?.recruitmentEntries).toHaveLength(1);
      expect(sep6?.recruitmentEntries?.[0].fullName).toBe('Test Applicant One');
    });
  });
});
