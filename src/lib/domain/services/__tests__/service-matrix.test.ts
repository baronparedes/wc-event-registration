import { describe, expect, it } from 'vitest';

import {
  computeMatrixGrid,
  getDefaultSundayKeyForMonth,
  getLastCommitmentUpdatedAt,
  getMonthSundays,
  getNonSundayAttendances,
  normalizeTimeSlot,
  parseCommittedSlots,
} from '../service-matrix';
import type { ServiceAttendance, UserCommitmentSnapshot } from '../types';

describe('service-matrix domain logic', () => {
  describe('getMonthSundays', () => {
    it('returns the 4 Sundays of September 2026', () => {
      const sundays = getMonthSundays(2026, 8); // September 2026
      expect(sundays).toHaveLength(4);
      expect(sundays[0].dateStr).toBe('2026-09-06');
      expect(sundays[0].label).toBe('1st Sunday');
      expect(sundays[0].key).toBe('first_sunday');
      expect(sundays[1].dateStr).toBe('2026-09-13');
      expect(sundays[1].label).toBe('2nd Sunday');
      expect(sundays[2].dateStr).toBe('2026-09-20');
      expect(sundays[2].label).toBe('3rd Sunday');
      expect(sundays[3].dateStr).toBe('2026-09-27');
      expect(sundays[3].label).toBe('4th Sunday');
    });

    it('returns 5 Sundays for a month with 5 Sundays (e.g. August 2026)', () => {
      const sundays = getMonthSundays(2026, 7); // August 2026 has 5 Sundays (Aug 2, 9, 16, 23, 30)
      expect(sundays).toHaveLength(5);
      expect(sundays[4].key).toBe('fifth_sunday');
      expect(sundays[4].label).toBe('5th Sunday');
      expect(sundays[4].dateStr).toBe('2026-08-30');
    });
  });

  describe('getDefaultSundayKeyForMonth', () => {
    const septemberSundays = getMonthSundays(2026, 8); // Sep 6, 13, 20, 27
    const augustSundays = getMonthSundays(2026, 7); // Aug 2, 9, 16, 23, 30

    it('defaults to 1st Sunday for non-current months', () => {
      expect(getDefaultSundayKeyForMonth(septemberSundays, '2026-09-15', false)).toBe(
        'first_sunday',
      );
    });

    it('selects the upcoming Sunday on weekdays (Mon–Sat) in the current month', () => {
      expect(getDefaultSundayKeyForMonth(septemberSundays, '2026-09-01', true)).toBe(
        'first_sunday',
      );
      expect(getDefaultSundayKeyForMonth(septemberSundays, '2026-09-15', true)).toBe(
        'third_sunday',
      );
      expect(getDefaultSundayKeyForMonth(septemberSundays, '2026-09-21', true)).toBe(
        'fourth_sunday',
      );
    });

    it('selects the matching Sunday when today is a Sunday', () => {
      expect(getDefaultSundayKeyForMonth(septemberSundays, '2026-09-13', true)).toBe(
        'second_sunday',
      );
      expect(getDefaultSundayKeyForMonth(septemberSundays, '2026-09-20', true)).toBe(
        'third_sunday',
      );
    });

    it('falls back to the last Sunday of the month when today is past the last Sunday', () => {
      expect(getDefaultSundayKeyForMonth(septemberSundays, '2026-09-28', true)).toBe(
        'fourth_sunday',
      );
      expect(getDefaultSundayKeyForMonth(augustSundays, '2026-08-31', true)).toBe('fifth_sunday');
    });

    it('defaults to 1st Sunday when sundays array is empty', () => {
      expect(getDefaultSundayKeyForMonth([], '2026-09-15', true)).toBe('first_sunday');
    });
  });

  describe('normalizeTimeSlot', () => {
    it('normalizes various formats', () => {
      expect(normalizeTimeSlot('9AM')).toBe('9AM');
      expect(normalizeTimeSlot('9 AM')).toBe('9AM');
      expect(normalizeTimeSlot('12nn')).toBe('12NN');
      expect(normalizeTimeSlot('12 nn')).toBe('12NN');
      expect(normalizeTimeSlot('3pm')).toBe('3PM');
      expect(normalizeTimeSlot('3 PM')).toBe('3PM');
      expect(normalizeTimeSlot('6PM')).toBe('6PM');
    });
  });

  describe('parseCommittedSlots', () => {
    it('parses metadata correctly', () => {
      const metadata = {
        first_sunday: '9AM, 12NN',
        second_sunday: '3PM',
        third_sunday: '',
        fourth_sunday: '9 AM',
        fifth_sunday: '12 NN, 3 PM',
        random_field: 'something else',
      };

      const parsed = parseCommittedSlots(metadata);
      expect(parsed.first_sunday.has('9AM')).toBe(true);
      expect(parsed.first_sunday.has('12NN')).toBe(true);
      expect(parsed.first_sunday.has('3PM')).toBe(false);
      expect(parsed.second_sunday.has('3PM')).toBe(true);
      expect(parsed.third_sunday.size).toBe(0);
      expect(parsed.fourth_sunday.has('9AM')).toBe(true);
      expect(parsed.fifth_sunday.has('12NN')).toBe(true);
      expect(parsed.fifth_sunday.has('3PM')).toBe(true);
    });

    it('returns empty sets when metadata is undefined or empty', () => {
      const parsed = parseCommittedSlots(undefined);
      expect(parsed.first_sunday.size).toBe(0);
      expect(parsed.second_sunday.size).toBe(0);
      expect(parsed.third_sunday.size).toBe(0);
      expect(parsed.fourth_sunday.size).toBe(0);
      expect(parsed.fifth_sunday.size).toBe(0);
    });
  });

  describe('computeMatrixGrid', () => {
    const sundays = getMonthSundays(2026, 8); // Sep 6, 13, 20, 27

    const attendances: ServiceAttendance[] = [
      {
        id: 'att-1',
        user_id: 'user-1',
        rfid: 'rfid-1',
        service_date: '2026-09-06',
        time_slot: '9AM',
        checked_in_at: '2026-09-06T08:50:00Z',
        is_walk_in: false,
        is_override: false,
        is_manual_entry: false,
        service_seat_id: null,
        service_seats: null,
        metadata: {},
        created_at: '2026-09-06T08:50:00Z',
        updated_at: '2026-09-06T08:50:00Z',
        created_by: null,
        updated_by: null,
      },
      {
        id: 'att-2',
        user_id: 'user-1',
        rfid: 'rfid-1',
        service_date: '2026-09-13',
        time_slot: '9AM', // unscheduled! Committed was 12NN
        checked_in_at: '2026-09-13T08:55:00Z',
        is_walk_in: true,
        is_override: false,
        is_manual_entry: false,
        service_seat_id: null,
        service_seats: null,
        metadata: {},
        created_at: '2026-09-13T08:55:00Z',
        updated_at: '2026-09-13T08:55:00Z',
        created_by: null,
        updated_by: null,
      },
    ];

    const currentMetadata = {
      first_sunday: '9AM',
      second_sunday: '12NN',
      third_sunday: '9AM',
      fourth_sunday: '3PM',
    };

    it('classifies attended_committed when attended and scheduled', () => {
      const grid = computeMatrixGrid(sundays, attendances, currentMetadata, [], [], '2026-09-20');
      const cell = grid.first_sunday['9AM'];
      expect(cell.status).toBe('attended_committed');
      expect(cell.isCommitted).toBe(true);
      expect(cell.attendance?.id).toBe('att-1');
    });

    it('classifies attended_unscheduled when attended but not committed', () => {
      const grid = computeMatrixGrid(sundays, attendances, currentMetadata, [], [], '2026-09-20');
      const cell = grid.second_sunday['9AM'];
      expect(cell.status).toBe('attended_unscheduled');
      expect(cell.isCommitted).toBe(false);
      expect(cell.attendance?.id).toBe('att-2');
    });

    it('classifies missed_committed when committed in the past and not attended', () => {
      const grid = computeMatrixGrid(sundays, attendances, currentMetadata, [], [], '2026-09-20');
      // Second Sunday 12NN was committed, not attended, and is before 2026-09-20
      const cell = grid.second_sunday['12NN'];
      expect(cell.status).toBe('missed_committed');
      expect(cell.isCommitted).toBe(true);
      expect(cell.attendance).toBeUndefined();
    });

    it('classifies upcoming_committed when committed in the future and not attended', () => {
      const grid = computeMatrixGrid(sundays, attendances, currentMetadata, [], [], '2026-09-20');
      // Fourth Sunday 3PM is after 2026-09-20
      const cell = grid.fourth_sunday['3PM'];
      expect(cell.status).toBe('upcoming_committed');
      expect(cell.isCommitted).toBe(true);
    });

    it('classifies off_schedule when not committed and not attended', () => {
      const grid = computeMatrixGrid(sundays, attendances, currentMetadata, [], [], '2026-09-20');
      const cell = grid.first_sunday['3PM'];
      expect(cell.status).toBe('off_schedule');
      expect(cell.isCommitted).toBe(false);
    });

    it('classifies not_applicable when the month has no 5th Sunday', () => {
      const grid = computeMatrixGrid(sundays, attendances, currentMetadata, [], [], '2026-09-20');
      const cell = grid.fifth_sunday['9AM'];
      expect(cell.status).toBe('not_applicable');
    });

    it('classifies excused when not attended, committed, but excused', () => {
      const excusedRecords = [
        {
          requestDate: '2026-09-13',
          services: '12NN',
          reason: 'sick',
          status: 'approved' as const,
        },
      ];
      const grid = computeMatrixGrid(
        sundays,
        attendances,
        currentMetadata,
        [],
        excusedRecords,
        '2026-09-20',
      );
      const cell = grid.second_sunday['12NN'];
      expect(cell.status).toBe('excused');
      expect(cell.isCommitted).toBe(true);
      expect(cell.attendance).toBeUndefined();
      expect(cell.excusedReason).toBe('sick');
      expect(cell.excusedStatus).toBe('approved');
    });

    it('classifies pending_excusal when not attended, committed, but pending excuse approval', () => {
      const excusedRecords = [
        { requestDate: '2026-09-13', services: '12NN', reason: 'sick', status: 'pending' as const },
      ];
      const grid = computeMatrixGrid(
        sundays,
        attendances,
        currentMetadata,
        [],
        excusedRecords,
        '2026-09-20',
      );
      const cell = grid.second_sunday['12NN'];
      expect(cell.status).toBe('pending_excusal');
      expect(cell.isCommitted).toBe(true);
      expect(cell.attendance).toBeUndefined();
      expect(cell.excusedReason).toBe('sick');
      expect(cell.excusedStatus).toBe('pending');
    });

    it('classifies future committed slots as excused or pending_excusal instead of upcoming_committed', () => {
      // Fourth Sunday 3PM is 2026-09-27, after todayStr 2026-09-20
      const excusedRecords = [
        {
          requestDate: '2026-09-27',
          services: '3PM',
          reason: 'Vacation',
          status: 'approved' as const,
        },
      ];
      const grid = computeMatrixGrid(
        sundays,
        attendances,
        currentMetadata,
        [],
        excusedRecords,
        '2026-09-20',
      );
      const cell = grid.fourth_sunday['3PM'];
      expect(cell.status).toBe('excused');
      expect(cell.isCommitted).toBe(true);
      expect(cell.excusedReason).toBe('Vacation');
    });

    it('classifies future committed slots as pending_excusal when excuse is pending', () => {
      const excusedRecords = [
        {
          requestDate: '2026-09-27',
          services: '3PM',
          reason: 'Vacation',
          status: 'pending' as const,
        },
      ];
      const grid = computeMatrixGrid(
        sundays,
        attendances,
        currentMetadata,
        [],
        excusedRecords,
        '2026-09-20',
      );
      const cell = grid.fourth_sunday['3PM'];
      expect(cell.status).toBe('pending_excusal');
      expect(cell.isCommitted).toBe(true);
      expect(cell.excusedReason).toBe('Vacation');
    });

    it('classifies committed slots as loading when isLoadingAttendance is true', () => {
      const grid = computeMatrixGrid(
        sundays,
        [], // no attendances loaded yet
        currentMetadata,
        [],
        [],
        '2026-09-20',
        true, // isLoadingAttendance = true
      );
      // first_sunday 9AM is committed -> should be loading, NOT missed_committed
      expect(grid.first_sunday['9AM'].status).toBe('loading');
      expect(grid.first_sunday['9AM'].isCommitted).toBe(true);
      // first_sunday 12NN is not committed -> should be off_schedule
      expect(grid.first_sunday['12NN'].status).toBe('off_schedule');
      expect(grid.first_sunday['12NN'].isCommitted).toBe(false);
    });

    it('classifies committed slots without attendance as loading when isLoadingExcused is true', () => {
      const grid = computeMatrixGrid(
        sundays,
        [], // attendance query finished and returned no attendance
        currentMetadata,
        [],
        [],
        '2026-09-20',
        false, // isLoadingAttendance = false
        true, // isLoadingExcused = true
      );
      // first_sunday 9AM is committed and unattended, but excused records are still loading
      expect(grid.first_sunday['9AM'].status).toBe('loading');
      expect(grid.first_sunday['9AM'].isCommitted).toBe(true);
    });

    it('classifies committed slots as excused immediately when excusedRecord is present even if isLoadingExcused is true', () => {
      const grid = computeMatrixGrid(
        sundays,
        [],
        currentMetadata,
        [],
        [{ requestDate: '2026-09-06', services: '9AM, 12NN', reason: 'medical' }],
        '2026-09-20',
        false, // isLoadingAttendance = false
        true, // isLoadingExcused = true (e.g. background refetch)
      );
      // first_sunday 9AM is excused -> must be 'excused' immediately, no delay
      expect(grid.first_sunday['9AM'].status).toBe('excused');
      expect(grid.first_sunday['9AM'].excusedReason).toBe('medical');
    });

    it('classifies committed slots as service_exception when date is in exceptionDates', () => {
      const exceptionDates = [
        { exception_date: '2026-09-13', reason: 'Ministry-wide Anniversary Gathering' },
      ];
      const grid = computeMatrixGrid(
        sundays,
        attendances, // no check-in for second_sunday 12NN
        currentMetadata, // second_sunday 12NN is committed
        [],
        [],
        '2026-09-20',
        false,
        false,
        exceptionDates,
      );
      const cell = grid.second_sunday['12NN'];
      expect(cell.status).toBe('service_exception');
      expect(cell.isCommitted).toBe(true);
      expect(cell.exceptionReason).toBe('Ministry-wide Anniversary Gathering');
    });

    it('prioritizes actual attendance over service_exception if a check-in exists', () => {
      const exceptionDates = [{ exception_date: '2026-09-06', reason: 'Special Holiday' }];
      const grid = computeMatrixGrid(
        sundays,
        attendances, // first_sunday 9AM was attended (att-1)
        currentMetadata,
        [],
        [],
        '2026-09-20',
        false,
        false,
        exceptionDates,
      );
      const cell = grid.first_sunday['9AM'];
      expect(cell.status).toBe('attended_committed');
      expect(cell.attendance?.id).toBe('att-1');
      expect(cell.exceptionReason).toBe('Special Holiday');
    });
  });

  describe('getNonSundayAttendances', () => {
    it('filters out attendances that fall on non-Sundays', () => {
      const sundays = getMonthSundays(2026, 8); // Sep 6, 13, 20, 27
      const attendances: ServiceAttendance[] = [
        {
          id: 'att-sunday',
          user_id: 'user-1',
          rfid: 'rfid-1',
          service_date: '2026-09-06',
          time_slot: '9AM',
          checked_in_at: '2026-09-06T08:50:00Z',
          is_walk_in: false,
          is_override: false,
          is_manual_entry: false,
          service_seat_id: null,
          service_seats: null,
          metadata: {},
          created_at: '2026-09-06T08:50:00Z',
          updated_at: '2026-09-06T08:50:00Z',
          created_by: null,
          updated_by: null,
        },
        {
          id: 'att-friday',
          user_id: 'user-1',
          rfid: 'rfid-1',
          service_date: '2026-09-18', // Friday
          time_slot: '7PM',
          checked_in_at: '2026-09-18T18:50:00Z',
          is_walk_in: false,
          is_override: false,
          is_manual_entry: false,
          service_seat_id: null,
          service_seats: null,
          metadata: {},
          created_at: '2026-09-18T18:50:00Z',
          updated_at: '2026-09-18T18:50:00Z',
          created_by: null,
          updated_by: null,
        },
      ];

      const nonSunday = getNonSundayAttendances(attendances, sundays);
      expect(nonSunday).toHaveLength(1);
      expect(nonSunday[0].id).toBe('att-friday');
    });
  });

  describe('getLastCommitmentUpdatedAt', () => {
    it('returns null when snapshots array is null, undefined, or empty', () => {
      expect(getLastCommitmentUpdatedAt(null)).toBeNull();
      expect(getLastCommitmentUpdatedAt(undefined)).toBeNull();
      expect(getLastCommitmentUpdatedAt([])).toBeNull();
    });

    it('returns null when only the baseline snapshot (effective_date = 2000-01-01) is present', () => {
      const snapshots: UserCommitmentSnapshot[] = [
        {
          id: 's-baseline',
          user_id: 'u1',
          effective_date: '2000-01-01',
          metadata: { first_sunday: '9AM' },
          created_at: '2026-09-01T10:00:00Z',
        },
      ];
      expect(getLastCommitmentUpdatedAt(snapshots)).toBeNull();
    });

    it('returns created_at for a single valid update snapshot', () => {
      const snapshots: UserCommitmentSnapshot[] = [
        {
          id: 's-baseline',
          user_id: 'u1',
          effective_date: '2000-01-01',
          metadata: {},
          created_at: '2026-09-01T10:00:00Z',
        },
        {
          id: 's-1',
          user_id: 'u1',
          effective_date: '2026-09-06',
          metadata: { first_sunday: '9AM' },
          created_at: '2026-09-01T10:00:00Z',
        },
      ];
      expect(getLastCommitmentUpdatedAt(snapshots)).toBe('2026-09-01T10:00:00Z');
    });

    it('returns the latest created_at across multiple update snapshots', () => {
      const snapshots: UserCommitmentSnapshot[] = [
        {
          id: 's-1',
          user_id: 'u1',
          effective_date: '2026-09-06',
          metadata: { first_sunday: '9AM' },
          created_at: '2026-09-01T10:00:00Z',
        },
        {
          id: 's-2',
          user_id: 'u1',
          effective_date: '2026-10-18',
          metadata: { first_sunday: '12NN' },
          created_at: '2026-10-14T15:30:00Z',
        },
        {
          id: 's-3',
          user_id: 'u1',
          effective_date: '2026-10-04',
          metadata: { first_sunday: '3PM' },
          created_at: '2026-09-28T08:00:00Z',
        },
      ];
      expect(getLastCommitmentUpdatedAt(snapshots)).toBe('2026-10-14T15:30:00Z');
    });
  });
});
