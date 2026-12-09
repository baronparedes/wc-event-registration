import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  bulkUpsertAttendanceAnswers,
  checkInAttendee,
  checkInAttendeeRaw,
  deleteAttendanceSavedView,
  fetchEventAttendees,
  fetchUnregisteredMembersReport,
  searchAttendees,
  updateAttendanceSettings,
  upsertAttendanceSavedView,
} from '../api';

const { mockCaller, mockCreateEdgeFunctionCaller } = vi.hoisted(() => {
  const caller = vi.fn();
  return {
    mockCaller: caller,
    mockCreateEdgeFunctionCaller: vi.fn(() => caller),
  };
});

vi.mock('@/lib/infrastructure', async () => {
  const actual =
    await vi.importActual<typeof import('@/lib/infrastructure')>('@/lib/infrastructure');
  return {
    ...actual,
    createEdgeFunctionCaller: mockCreateEdgeFunctionCaller,
  };
});

describe('attendance domain edge API functions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('bulkUpsertAttendanceAnswers', () => {
    it('invokes bulk-upsert-attendance-answers and returns response', async () => {
      mockCaller.mockResolvedValueOnce({ success: true, imported_count: 3 });

      const result = await bulkUpsertAttendanceAnswers({
        event_id: 'evt-1',
        rows: [],
      });

      expect(mockCreateEdgeFunctionCaller).toHaveBeenCalledWith('bulk-upsert-attendance-answers');
      expect(result).toEqual({ success: true, imported_count: 3 });
    });
  });

  describe('checkInAttendeeRaw & checkInAttendee', () => {
    const payload = {
      event_id: 'evt-1',
      attendee_kind: 'registered' as const,
      registration_id: 'reg-1',
    };

    it('returns raw response from checkInAttendeeRaw', async () => {
      const response = { success: false, error: 'Already checked in' };
      mockCaller.mockResolvedValueOnce(response);

      const result = await checkInAttendeeRaw(payload);

      expect(mockCreateEdgeFunctionCaller).toHaveBeenCalledWith('check-in-attendee');
      expect(result).toEqual(response);
    });

    it('returns check-in result on success', async () => {
      const checkInResult = {
        status: 'checked_in',
        official_check_in_time: '2026-12-09T00:00:00Z',
      };
      mockCaller.mockResolvedValueOnce({ success: true, result: checkInResult });

      const result = await checkInAttendee(payload);

      expect(result).toEqual(checkInResult);
    });

    it('throws custom error message when check-in fails', async () => {
      mockCaller.mockResolvedValueOnce({ success: false, error: 'Window closed' });

      await expect(checkInAttendee(payload)).rejects.toThrow('Window closed');
    });

    it('throws fallback message when check-in fails without error text', async () => {
      mockCaller.mockResolvedValueOnce({ success: false, error: '' });

      await expect(checkInAttendee(payload)).rejects.toThrow('Failed to check in attendee.');
    });
  });

  describe('deleteAttendanceSavedView', () => {
    it('resolves when deletion succeeds', async () => {
      mockCaller.mockResolvedValueOnce({ success: true });

      await expect(deleteAttendanceSavedView('view-1')).resolves.toBeUndefined();
      expect(mockCreateEdgeFunctionCaller).toHaveBeenCalledWith('delete-attendance-saved-view');
      expect(mockCaller).toHaveBeenCalledWith({ id: 'view-1' });
    });

    it('throws custom or fallback error when deletion fails', async () => {
      mockCaller.mockResolvedValueOnce({ success: false, error: 'View locked' });
      await expect(deleteAttendanceSavedView('view-1')).rejects.toThrow('View locked');

      mockCaller.mockResolvedValueOnce({ success: false, error: '' });
      await expect(deleteAttendanceSavedView('view-1')).rejects.toThrow('Failed to delete view.');
    });
  });

  describe('updateAttendanceSettings', () => {
    const payload = {
      event_id: 'evt-1',
      attendance_enabled: true,
      timeslot_enabled: true,
      enforce_check_in_event_window: false,
      timeslots: [],
    };

    it('normalizes timeslots on success', async () => {
      mockCaller.mockResolvedValueOnce({
        success: true,
        settings: {
          ...payload,
          updated_at: '2026-12-09T00:00:00Z',
        },
      });

      const result = await updateAttendanceSettings(payload);

      expect(mockCreateEdgeFunctionCaller).toHaveBeenCalledWith('update-attendance-settings');
      expect(result.event_id).toBe('evt-1');
      expect(Array.isArray(result.timeslots)).toBe(true);
    });

    it('throws custom or fallback error on failure', async () => {
      mockCaller.mockResolvedValueOnce({ success: false, error: 'Forbidden' });
      await expect(updateAttendanceSettings(payload)).rejects.toThrow('Forbidden');

      mockCaller.mockResolvedValueOnce({ success: false, error: '' });
      await expect(updateAttendanceSettings(payload)).rejects.toThrow(
        'Failed to update attendance settings.',
      );
    });
  });

  describe('upsertAttendanceSavedView', () => {
    const payload = {
      event_id: 'evt-1',
      name: 'Checked In',
      view_config: {},
    };

    it('returns saved view on success', async () => {
      mockCaller.mockResolvedValueOnce({
        success: true,
        id: 'view-1',
        event_id: 'evt-1',
        name: 'Checked In',
      });

      const result = await upsertAttendanceSavedView(payload);

      expect(mockCreateEdgeFunctionCaller).toHaveBeenCalledWith('upsert-attendance-saved-view');
      expect(result.id).toBe('view-1');
    });

    it('throws custom or fallback error on failure', async () => {
      mockCaller.mockResolvedValueOnce({ success: false, error: 'Duplicate name' });
      await expect(upsertAttendanceSavedView(payload)).rejects.toThrow('Duplicate name');

      mockCaller.mockResolvedValueOnce({ success: false, error: '' });
      await expect(upsertAttendanceSavedView(payload)).rejects.toThrow('Failed to save view.');
    });
  });

  describe('fetchUnregisteredMembersReport', () => {
    const input = { event_id: 'evt-1', page_size: 20, offset: 0 };

    it('returns report payload on success', async () => {
      const response = {
        success: true,
        items: [],
        total_count: 0,
        has_more: false,
        next_cursor: null,
      };
      mockCaller.mockResolvedValueOnce(response);

      const result = await fetchUnregisteredMembersReport(input);

      expect(mockCreateEdgeFunctionCaller).toHaveBeenCalledWith('list-unregistered-members');
      expect(result).toEqual(response);
    });

    it('throws custom or fallback error on failure', async () => {
      mockCaller.mockResolvedValueOnce({ success: false, error: 'DB timeout' });
      await expect(fetchUnregisteredMembersReport(input)).rejects.toThrow('DB timeout');

      mockCaller.mockResolvedValueOnce({ success: false, error: '' });
      await expect(fetchUnregisteredMembersReport(input)).rejects.toThrow(
        'Failed to load unregistered members report.',
      );
    });
  });

  describe('fetchEventAttendees', () => {
    it('returns attendee results on success', async () => {
      mockCaller.mockResolvedValueOnce({
        success: true,
        results: [{ registration_id: 'reg-1', full_name: 'Test Attendee' }],
      });

      const result = await fetchEventAttendees('evt-1');

      expect(mockCreateEdgeFunctionCaller).toHaveBeenCalledWith('list-attendees-v2');
      expect(mockCaller).toHaveBeenCalledWith({ event_id: 'evt-1' });
      expect(result).toHaveLength(1);
    });

    it('throws custom or fallback error on failure', async () => {
      mockCaller.mockResolvedValueOnce({ success: false, error: 'Attendance disabled' });
      await expect(fetchEventAttendees('evt-1')).rejects.toThrow('Attendance disabled');

      mockCaller.mockResolvedValueOnce({ success: false, error: '' });
      await expect(fetchEventAttendees('evt-1')).rejects.toThrow('Failed to load attendee list.');
    });
  });

  describe('searchAttendees', () => {
    const input = { event_id: 'evt-1', search_token: 'jane' };

    it('returns search results on success', async () => {
      mockCaller.mockResolvedValueOnce({
        success: true,
        results: [{ registration_id: 'reg-1', full_name: 'Test Attendee' }],
      });

      const result = await searchAttendees(input);

      expect(mockCreateEdgeFunctionCaller).toHaveBeenCalledWith('search-attendees');
      expect(mockCaller).toHaveBeenCalledWith(input);
      expect(result).toHaveLength(1);
    });

    it('throws custom or fallback error on failure', async () => {
      mockCaller.mockResolvedValueOnce({ success: false, error: 'Search failed' });
      await expect(searchAttendees(input)).rejects.toThrow('Search failed');

      mockCaller.mockResolvedValueOnce({ success: false, error: '' });
      await expect(searchAttendees(input)).rejects.toThrow('Failed to search attendees.');
    });
  });
});
