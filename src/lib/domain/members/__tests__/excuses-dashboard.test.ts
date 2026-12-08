import { describe, expect, it } from 'vitest';

import type { AdminMemberExcuseRow } from '../api';
import {
  addDaysToIsoDate,
  countSundaysInIsoRange,
  enrichMemberExcuseRecord,
  formatIsoDateShort,
  getManilaTodayIso,
  getNextUpcomingSundayIso,
} from '../excuses-dashboard';

function makeExcuseRow(overrides: Partial<AdminMemberExcuseRow> = {}): AdminMemberExcuseRow {
  return {
    id: 'excuse-1',
    user_id: 'user-1',
    member_id: 'RFID-001',
    request_date: '2026-12-13',
    start_date: '2026-12-13',
    end_date: '2026-12-13',
    is_long_leave: false,
    services: ['9AM'],
    reason: 'Family event',
    status: 'approved',
    approval_request_id: null,
    created_at: '2026-12-01T08:00:00Z',
    updated_at: '2026-12-01T08:00:00Z',
    user: {
      id: 'user-1',
      member_id: 'RFID-001',
      full_name: 'Test Member One',
      avatar_object_key: 'avatars/user-1.jpg',
      role: 'Prayer Coach',
      category: 'Adult',
      is_active: true,
      email: 'test1@example.com',
    },
    ...overrides,
  };
}

describe('excuses-dashboard domain helpers', () => {
  const dates = {
    todayDate: '2026-12-08',
    nextSundayDate: '2026-12-13',
    returningSoonEndDate: '2026-12-22',
  };

  describe('date helpers', () => {
    it('formats Asia/Manila today ISO date accurately across UTC boundaries', () => {
      // 2026-12-08 17:00 UTC is 2026-12-09 01:00 Asia/Manila
      expect(getManilaTodayIso(new Date('2026-12-08T17:00:00Z'))).toBe('2026-12-09');
    });

    it('adds days and formats short dates safely', () => {
      expect(addDaysToIsoDate('2026-12-08', 14)).toBe('2026-12-22');
      expect(formatIsoDateShort('2026-12-13')).toBe('Dec 13, 2026');
    });

    it('computes the next upcoming Sunday when today is a weekday or Sunday', () => {
      expect(getNextUpcomingSundayIso('2026-12-08')).toBe('2026-12-13');
      expect(getNextUpcomingSundayIso('2026-12-13')).toBe('2026-12-13');
      expect(getNextUpcomingSundayIso('2026-12-14')).toBe('2026-12-20');
    });

    it('counts Sundays inclusively in an ISO date range', () => {
      expect(countSundaysInIsoRange('2026-12-13', '2026-12-13')).toBe(1);
      expect(countSundaysInIsoRange('2026-11-22', '2026-12-13')).toBe(4);
      expect(countSundaysInIsoRange('2026-12-14', '2026-12-19')).toBe(0);
    });
  });

  describe('enrichMemberExcuseRecord', () => {
    it('flags active returning-soon long leaves accurately', () => {
      const record = enrichMemberExcuseRecord(
        makeExcuseRow({
          is_long_leave: true,
          request_date: '2026-11-22',
          start_date: '2026-11-22',
          end_date: '2026-12-20',
          status: 'approved',
        }),
        dates,
      );

      expect(record.sundayCount).toBe(5);
      expect(record.isCurrentlyOnLongLeave).toBe(true);
      expect(record.coversUpcomingSunday).toBe(true);
      expect(record.isReturningSoon).toBe(true);
      expect(record.isPendingLongLeave).toBe(false);
      expect(record.isActiveOrUpcoming).toBe(true);
    });

    it('flags pending long leaves and single-Sunday excuses accurately', () => {
      const pendingLeave = enrichMemberExcuseRecord(
        makeExcuseRow({
          is_long_leave: true,
          request_date: '2026-12-20',
          start_date: '2026-12-20',
          end_date: '2027-01-17',
          status: 'pending',
        }),
        dates,
      );

      expect(pendingLeave.isPendingLongLeave).toBe(true);
      expect(pendingLeave.isCurrentlyOnLongLeave).toBe(false);
      expect(pendingLeave.coversUpcomingSunday).toBe(false);
      expect(pendingLeave.isReturningSoon).toBe(false);

      const singleUpcoming = enrichMemberExcuseRecord(
        makeExcuseRow({
          is_long_leave: false,
          request_date: '2026-12-13',
          start_date: null,
          end_date: null,
          status: 'approved',
        }),
        dates,
      );

      expect(singleUpcoming.effectiveStartDate).toBe('2026-12-13');
      expect(singleUpcoming.effectiveEndDate).toBe('2026-12-13');
      expect(singleUpcoming.sundayCount).toBe(1);
      expect(singleUpcoming.coversUpcomingSunday).toBe(true);
      expect(singleUpcoming.isCurrentlyOnLongLeave).toBe(false);
    });
  });
});
