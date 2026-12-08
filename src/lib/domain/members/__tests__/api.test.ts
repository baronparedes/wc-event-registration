import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  type MemberUpdatePayload,
  addMemberNote,
  deleteMemberNote,
  executeReverseSyncDisabledMembers,
  fetchActiveMembers,
  fetchAdminMemberExcusesKpis,
  fetchAdminMemberExcusesPage,
  fetchMemberEventHistory,
  fetchMemberMetadata,
  fetchMembersAttendanceScores,
  fetchMembersImportSnapshot,
  previewMembersFromGoogleSheet,
  previewReverseSyncDisabledMembers,
  setMemberActiveStatus,
  syncMembersFromGoogleSheet,
  updateMember,
} from '@/lib/domain/members/api';

const {
  mockFrom,
  mockRpc,
  mockEdgeCaller,
  mockCreateEdgeFunctionCaller,
  mockNdjsonCaller,
  mockCreateEdgeFunctionNdjsonStreamCaller,
} = vi.hoisted(() => {
  const edgeCaller = vi.fn();
  const ndjsonCaller = vi.fn();
  return {
    mockFrom: vi.fn(),
    mockRpc: vi.fn(),
    mockEdgeCaller: edgeCaller,
    mockCreateEdgeFunctionCaller: vi.fn(() => edgeCaller),
    mockNdjsonCaller: ndjsonCaller,
    mockCreateEdgeFunctionNdjsonStreamCaller: vi.fn(() => ndjsonCaller),
  };
});

vi.mock('@/lib/infrastructure', () => ({
  supabase: {
    from: mockFrom,
    rpc: mockRpc,
  },
  createEdgeFunctionCaller: mockCreateEdgeFunctionCaller,
  createEdgeFunctionNdjsonStreamCaller: mockCreateEdgeFunctionNdjsonStreamCaller,
}));

describe('Members Domain API', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('fetchMembersImportSnapshot', () => {
    it('returns array of member snapshot rows on success', async () => {
      const mockOrder = vi.fn().mockResolvedValueOnce({
        data: [
          {
            id: 'u-1',
            member_id: 'RFID-001',
            first_name: 'Test John',
            last_name: 'Test Doe',
            nickname: 'Test JD',
            is_active: true,
            email: 'john@example.com',
            phone: '0911',
            date_of_birth: '1990-01-01',
            role: 'Member',
            category: 'Adults',
            metadata: {},
          },
        ],
        error: null,
      });
      const mockSelect = vi.fn().mockReturnValue({ order: mockOrder });
      mockFrom.mockReturnValue({ select: mockSelect });

      const result = await fetchMembersImportSnapshot();

      expect(mockFrom).toHaveBeenCalledWith('users');
      expect(mockSelect).toHaveBeenCalledWith(
        'id, member_id, first_name, last_name, nickname, is_active, email, phone, date_of_birth, role, category, metadata',
      );
      expect(mockOrder).toHaveBeenCalledWith('created_at', { ascending: true });
      expect(result).toHaveLength(1);
      expect(result[0].member_id).toBe('RFID-001');
    });

    it('returns empty array if data is null', async () => {
      const mockOrder = vi.fn().mockResolvedValueOnce({
        data: null,
        error: null,
      });
      mockFrom.mockReturnValue({
        select: vi.fn().mockReturnValue({ order: mockOrder }),
      });

      const result = await fetchMembersImportSnapshot();
      expect(result).toEqual([]);
    });

    it('throws error when supabase query fails', async () => {
      const mockOrder = vi.fn().mockResolvedValueOnce({
        data: null,
        error: new Error('Permission denied'),
      });
      mockFrom.mockReturnValue({
        select: vi.fn().mockReturnValue({ order: mockOrder }),
      });

      await expect(fetchMembersImportSnapshot()).rejects.toThrow('Permission denied');
    });
  });

  describe('fetchMemberEventHistory', () => {
    it('calls get_member_event_history rpc and returns data', async () => {
      mockRpc.mockResolvedValueOnce({
        data: [{ event_id: 'e-1', event_name: 'Sunday Service' }],
        error: null,
      });

      const result = await fetchMemberEventHistory('u-123');
      expect(mockRpc).toHaveBeenCalledWith('get_member_event_history', {
        p_user_id: 'u-123',
      });
      expect(result).toEqual([{ event_id: 'e-1', event_name: 'Sunday Service' }]);
    });

    it('throws error when rpc fails', async () => {
      mockRpc.mockResolvedValueOnce({
        data: null,
        error: new Error('RPC error'),
      });

      await expect(fetchMemberEventHistory('u-123')).rejects.toThrow('RPC error');
    });
  });

  describe('fetchMemberMetadata', () => {
    it('returns metadata object when member exists', async () => {
      const mockMaybeSingle = vi.fn().mockResolvedValueOnce({
        data: { metadata: { notes: 'Sample note' } },
        error: null,
      });
      const mockEq = vi.fn().mockReturnValue({ maybeSingle: mockMaybeSingle });
      const mockSelect = vi.fn().mockReturnValue({ eq: mockEq });
      mockFrom.mockReturnValue({ select: mockSelect });

      const result = await fetchMemberMetadata('u-123');
      expect(mockFrom).toHaveBeenCalledWith('users');
      expect(mockSelect).toHaveBeenCalledWith('metadata');
      expect(mockEq).toHaveBeenCalledWith('id', 'u-123');
      expect(result).toEqual({ metadata: { notes: 'Sample note' } });
    });

    it('returns null when user has no metadata / not found', async () => {
      const mockMaybeSingle = vi.fn().mockResolvedValueOnce({
        data: null,
        error: null,
      });
      mockFrom.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({ maybeSingle: mockMaybeSingle }),
        }),
      });

      const result = await fetchMemberMetadata('u-none');
      expect(result).toBeNull();
    });

    it('throws error when query fails', async () => {
      const mockMaybeSingle = vi.fn().mockResolvedValueOnce({
        data: null,
        error: new Error('Database error'),
      });
      mockFrom.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({ maybeSingle: mockMaybeSingle }),
        }),
      });

      await expect(fetchMemberMetadata('u-err')).rejects.toThrow('Database error');
    });
  });

  describe('updateMember', () => {
    const samplePayload: MemberUpdatePayload = {
      full_name: 'Test John Doe',
      first_name: 'Test John',
      last_name: 'Test Doe',
      nickname: 'Test JD',
      email: 'john@example.com',
      phone: '0911',
      date_of_birth: '1990-01-01',
      role: 'Member',
      category: 'Adults',
      metadata: {},
    };

    it('updates member record successfully', async () => {
      const mockEq = vi.fn().mockResolvedValueOnce({ error: null });
      const mockUpdate = vi.fn().mockReturnValue({ eq: mockEq });
      mockFrom.mockReturnValue({ update: mockUpdate });

      await updateMember('u-123', samplePayload);
      expect(mockFrom).toHaveBeenCalledWith('users');
      expect(mockUpdate).toHaveBeenCalledWith(samplePayload);
      expect(mockEq).toHaveBeenCalledWith('id', 'u-123');
    });

    it('throws error if update fails', async () => {
      const mockEq = vi.fn().mockResolvedValueOnce({ error: new Error('Update failed') });
      mockFrom.mockReturnValue({
        update: vi.fn().mockReturnValue({ eq: mockEq }),
      });

      await expect(updateMember('u-123', samplePayload)).rejects.toThrow('Update failed');
    });
  });

  describe('setMemberActiveStatus', () => {
    it('updates active status and returns user id', async () => {
      const mockMaybeSingle = vi.fn().mockResolvedValueOnce({
        data: { id: 'u-123' },
        error: null,
      });
      const mockSelect = vi.fn().mockReturnValue({ maybeSingle: mockMaybeSingle });
      const mockEqActive = vi.fn().mockReturnValue({ select: mockSelect });
      const mockEqId = vi.fn().mockReturnValue({ eq: mockEqActive });
      const mockUpdate = vi.fn().mockReturnValue({ eq: mockEqId });
      mockFrom.mockReturnValue({ update: mockUpdate });

      const result = await setMemberActiveStatus('u-123', true);
      expect(result).toEqual({ id: 'u-123' });
      expect(mockUpdate).toHaveBeenCalledWith({ is_active: true });
      expect(mockEqId).toHaveBeenCalledWith('id', 'u-123');
      expect(mockEqActive).toHaveBeenCalledWith('is_active', false);
    });

    it('returns null if record was not changed / not found', async () => {
      const mockMaybeSingle = vi.fn().mockResolvedValueOnce({
        data: null,
        error: null,
      });
      mockFrom.mockReturnValue({
        update: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              select: vi.fn().mockReturnValue({ maybeSingle: mockMaybeSingle }),
            }),
          }),
        }),
      });

      const result = await setMemberActiveStatus('u-123', false);
      expect(result).toBeNull();
    });

    it('throws error when status update fails', async () => {
      const mockMaybeSingle = vi.fn().mockResolvedValueOnce({
        data: null,
        error: new Error('Update failed'),
      });
      mockFrom.mockReturnValue({
        update: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              select: vi.fn().mockReturnValue({ maybeSingle: mockMaybeSingle }),
            }),
          }),
        }),
      });

      await expect(setMemberActiveStatus('u-123', true)).rejects.toThrow('Update failed');
    });
  });

  describe('addMemberNote & deleteMemberNote', () => {
    it('calls add_member_note rpc', async () => {
      mockRpc.mockResolvedValueOnce({ error: null });

      await addMemberNote('u-1', 'Test Note text', 'auth-1', 'Test Author');
      expect(mockRpc).toHaveBeenCalledWith('add_member_note', {
        p_user_id: 'u-1',
        p_text: 'Test Note text',
        p_author_id: 'auth-1',
        p_author_name: 'Test Author',
      });
    });

    it('throws error when add_member_note fails', async () => {
      mockRpc.mockResolvedValueOnce({ error: new Error('Note creation failed') });

      await expect(addMemberNote('u-1', 'Text', 'auth-1', 'Test Author')).rejects.toThrow(
        'Note creation failed',
      );
    });

    it('calls delete_member_note rpc', async () => {
      mockRpc.mockResolvedValueOnce({ error: null });

      await deleteMemberNote('u-1', 'note-123');
      expect(mockRpc).toHaveBeenCalledWith('delete_member_note', {
        p_user_id: 'u-1',
        p_note_id: 'note-123',
      });
    });

    it('throws error when delete_member_note fails', async () => {
      mockRpc.mockResolvedValueOnce({ error: new Error('Note deletion failed') });

      await expect(deleteMemberNote('u-1', 'note-123')).rejects.toThrow('Note deletion failed');
    });
  });

  describe('fetchMembersAttendanceScores', () => {
    it('aggregates attendance scores by user_id from get_commitment_dashboard_stats', async () => {
      mockRpc.mockResolvedValueOnce({
        data: [
          { user_id: 'user-1', attendance_score: 8.5, total_count: 2 },
          { user_id: 'user-2', attendance_score: -1.0, total_count: 2 },
        ],
        error: null,
      });

      const result = await fetchMembersAttendanceScores(12);

      expect(mockRpc).toHaveBeenCalledWith(
        'get_commitment_dashboard_stats',
        expect.objectContaining({
          p_page: 1,
          p_page_size: 500,
        }),
      );

      expect(result.get('user-1')?.attendanceScore).toBe(8.5);
      expect(result.get('user-2')?.attendanceScore).toBe(-1.0);
      expect(result.has('user-3')).toBe(false);
    });

    it('calculates turnupRate by deducting excused dates from committed denominator', async () => {
      mockRpc.mockResolvedValueOnce({
        data: [
          {
            user_id: 'user-excused',
            attendance_score: 4.5,
            committed: 12,
            attended: 8,
            excused: 1,
            total_count: 1,
          },
        ],
        error: null,
      });

      const result = await fetchMembersAttendanceScores(12);
      const stats = result.get('user-excused');
      expect(stats).toBeDefined();
      expect(stats?.turnupRate).toBeCloseTo(8 / 11, 4);
      expect(stats?.committed).toBe(12);
      expect(stats?.attended).toBe(8);
    });

    it('handles turnupRate when effectiveCommitted is 0 but attended > 0 and attended === 0', async () => {
      mockRpc.mockResolvedValueOnce({
        data: [
          {
            user_id: 'user-zero-com-attended',
            attendance_score: 0,
            committed: 0,
            attended: 2,
            excused: 0,
            total_count: 2,
          },
          {
            user_id: 'user-zero-com-unattended',
            attendance_score: 0,
            committed: 0,
            attended: 0,
            excused: 0,
            total_count: 2,
          },
          {
            user_id: '', // Empty user_id branch
            attendance_score: 0,
            total_count: 2,
          },
        ],
        error: null,
      });

      const result = await fetchMembersAttendanceScores({ weeks: 8 });
      expect(result.get('user-zero-com-attended')?.turnupRate).toBe(1);
      expect(result.get('user-zero-com-unattended')?.turnupRate).toBe(0.8);
      expect(result.has('')).toBe(false);
    });

    it('defaults to 12 weeks when options object has no weeks property', async () => {
      mockRpc.mockResolvedValueOnce({
        data: [],
        error: null,
      });

      const result = await fetchMembersAttendanceScores({});
      expect(result.size).toBe(0);
      expect(mockRpc).toHaveBeenCalledWith(
        'get_commitment_dashboard_stats',
        expect.objectContaining({ p_page: 1 }),
      );
    });

    it('handles multi-page results properly', async () => {
      mockRpc
        .mockResolvedValueOnce({
          data: [{ user_id: 'user-1', attendance_score: 5, total_count: 501 }],
          error: null,
        })
        .mockResolvedValueOnce({
          data: [{ user_id: 'user-2', attendance_score: 10, total_count: 501 }],
          error: null,
        });

      const result = await fetchMembersAttendanceScores(12);

      expect(mockRpc).toHaveBeenCalledTimes(2);
      expect(result.get('user-1')?.attendanceScore).toBe(5);
      expect(result.get('user-2')?.attendanceScore).toBe(10);
    });

    it('throws error when remaining page fails in multi-page fetch', async () => {
      mockRpc
        .mockResolvedValueOnce({
          data: [{ user_id: 'user-1', attendance_score: 5, total_count: 501 }],
          error: null,
        })
        .mockResolvedValueOnce({
          data: null,
          error: { message: 'Network timeout on page 2' },
        });

      await expect(fetchMembersAttendanceScores(12)).rejects.toThrow(
        'Failed to fetch attendance scores page: Network timeout on page 2',
      );
    });

    it('throws error when initial rpc fails', async () => {
      mockRpc.mockResolvedValueOnce({
        data: null,
        error: { message: 'Database connection failed' },
      });

      await expect(fetchMembersAttendanceScores(12)).rejects.toThrow(
        'Failed to fetch attendance scores: Database connection failed',
      );
    });

    it('uses custom dateRange when provided in options', async () => {
      mockRpc.mockResolvedValueOnce({
        data: [{ user_id: 'user-1', attendance_score: 9.0, total_count: 1 }],
        error: null,
      });

      await fetchMembersAttendanceScores({
        dateRange: { startDate: '2026-07-01', endDate: '2026-09-30' },
      });

      expect(mockRpc).toHaveBeenCalledWith(
        'get_commitment_dashboard_stats',
        expect.objectContaining({
          p_start_date: '2026-07-01',
          p_end_date: '2026-09-30',
        }),
      );
    });
  });

  describe('fetchActiveMembers', () => {
    it('selects active members including last_activity ordered by full_name and member_id', async () => {
      const mockSecondOrder = vi.fn().mockResolvedValueOnce({
        data: [
          {
            id: 'u-1',
            member_id: 'RFID-001',
            full_name: 'Test Active Member',
            is_active: true,
            last_activity: '2026-07-05T02:00:00Z',
          },
        ],
        error: null,
      });
      const mockFirstOrder = vi.fn().mockReturnValue({ order: mockSecondOrder });
      const mockEq = vi.fn().mockReturnValue({ order: mockFirstOrder });
      const mockSelect = vi.fn().mockReturnValue({ eq: mockEq });
      mockFrom.mockReturnValue({ select: mockSelect });

      const result = await fetchActiveMembers();

      expect(mockFrom).toHaveBeenCalledWith('users');
      expect(mockSelect).toHaveBeenCalledWith(expect.stringContaining('last_activity'));
      expect(mockEq).toHaveBeenCalledWith('is_active', true);
      expect(mockFirstOrder).toHaveBeenCalledWith('full_name', { ascending: true });
      expect(mockSecondOrder).toHaveBeenCalledWith('member_id', { ascending: true });
      expect(result).toHaveLength(1);
      expect(result[0].last_activity).toBe('2026-07-05T02:00:00Z');
    });

    it('throws error when supabase query fails', async () => {
      const mockSecondOrder = vi.fn().mockResolvedValueOnce({
        data: null,
        error: new Error('Query failed'),
      });
      const mockFirstOrder = vi.fn().mockReturnValue({ order: mockSecondOrder });
      const mockEq = vi.fn().mockReturnValue({ order: mockFirstOrder });
      mockFrom.mockReturnValue({ select: vi.fn().mockReturnValue({ eq: mockEq }) });

      await expect(fetchActiveMembers()).rejects.toThrow('Query failed');
    });
  });

  describe('syncMembersFromGoogleSheet', () => {
    it('forwards progress events and resolves final sync result', async () => {
      mockNdjsonCaller.mockImplementationOnce(async (_payload, onEvent) => {
        onEvent({
          type: 'progress',
          stage: 'fetching_sheet',
          message: 'Fetching...',
          percent: 10,
        });
        onEvent({
          type: 'complete',
          result: {
            inserted_count: 3,
            updated_count: 4,
            skipped_count: 1,
            total_sheet_rows: 8,
            errors: ['Row 2: missing RFID'],
            skipped_rows: [{ row_number: 2, member_id: '', reasons: ['missing RFID'] }],
            timestamp: '2026-11-23T05:00:00.000Z',
          },
        });
      });

      const onProgress = vi.fn();
      const result = await syncMembersFromGoogleSheet(onProgress);

      expect(mockCreateEdgeFunctionNdjsonStreamCaller).toHaveBeenCalledWith(
        'cron-sync-members-sheet',
      );
      expect(onProgress).toHaveBeenCalledWith(
        expect.objectContaining({ stage: 'fetching_sheet', percent: 10 }),
      );
      expect(result.inserted_count).toBe(3);
      expect(result.updated_count).toBe(4);
    });

    it('throws on stream error event or missing complete event', async () => {
      mockNdjsonCaller.mockImplementationOnce(async (_payload, onEvent) => {
        onEvent({ type: 'error', message: 'Sync failed mid-stream' });
      });
      await expect(syncMembersFromGoogleSheet(vi.fn())).rejects.toThrow('Sync failed mid-stream');

      mockNdjsonCaller.mockImplementationOnce(async () => undefined);
      await expect(syncMembersFromGoogleSheet(vi.fn())).rejects.toThrow(
        'Sync stream ended before a final result was received.',
      );
    });
  });

  describe('previewMembersFromGoogleSheet', () => {
    it('forwards progress events and resolves dry-run preview result', async () => {
      mockNdjsonCaller.mockImplementationOnce(async (_payload, onEvent) => {
        onEvent({
          type: 'progress',
          stage: 'parsing_rows',
          message: 'Parsing...',
          percent: 40,
        });
        onEvent({
          type: 'complete',
          result: {
            dry_run: true,
            total_sheet_rows: 5,
            skipped_count: 0,
            summary: {
              total_rows: 5,
              insert_count: 2,
              update_count: 2,
              update_member_id_count: 0,
              unchanged_count: 1,
              error_count: 0,
            },
            preview_rows: [],
            errors: [],
            skipped_rows: [],
            timestamp: '2026-11-23T05:00:00.000Z',
          },
        });
      });

      const onProgress = vi.fn();
      const result = await previewMembersFromGoogleSheet(onProgress);

      expect(onProgress).toHaveBeenCalledWith(
        expect.objectContaining({ stage: 'parsing_rows', percent: 40 }),
      );
      expect(result.dry_run).toBe(true);
      expect(result.summary.insert_count).toBe(2);
    });

    it('throws on stream error event or missing preview result', async () => {
      mockNdjsonCaller.mockImplementationOnce(async (_payload, onEvent) => {
        onEvent({ type: 'error', message: 'Preview failed' });
      });
      await expect(previewMembersFromGoogleSheet(vi.fn())).rejects.toThrow('Preview failed');

      mockNdjsonCaller.mockImplementationOnce(async () => undefined);
      await expect(previewMembersFromGoogleSheet(vi.fn())).rejects.toThrow(
        'Preview stream ended before a result was received.',
      );
    });
  });

  describe('previewReverseSyncDisabledMembers & executeReverseSyncDisabledMembers', () => {
    it('calls sync-disabled-members-to-sheet with dry_run: true for preview', async () => {
      const mockPreview = {
        success: true,
        dry_run: true as const,
        sheet_title: 'Masterlist',
        rfid_column_letter: 'B',
        summary: {
          total_disabled_members: 2,
          total_sheet_rows: 50,
          to_update_count: 1,
          already_marked_count: 1,
          not_found_count: 0,
        },
        rows: [],
        timestamp: '2026-12-01T08:00:00.000Z',
      };
      mockEdgeCaller.mockResolvedValueOnce(mockPreview);

      const result = await previewReverseSyncDisabledMembers();

      expect(mockCreateEdgeFunctionCaller).toHaveBeenCalledWith('sync-disabled-members-to-sheet');
      expect(mockEdgeCaller).toHaveBeenCalledWith({ dry_run: true });
      expect(result).toEqual(mockPreview);
    });

    it('calls sync-disabled-members-to-sheet with dry_run: false for execution', async () => {
      const mockExecution = {
        success: true,
        dry_run: false as const,
        sheet_title: 'Masterlist',
        rfid_column_letter: 'B',
        updated_count: 1,
        already_marked_count: 1,
        not_found_count: 0,
        total_disabled_members: 2,
        updated_rows: [],
        timestamp: '2026-12-01T08:05:00.000Z',
      };
      mockEdgeCaller.mockResolvedValueOnce(mockExecution);

      const result = await executeReverseSyncDisabledMembers();

      expect(mockCreateEdgeFunctionCaller).toHaveBeenCalledWith('sync-disabled-members-to-sheet');
      expect(mockEdgeCaller).toHaveBeenCalledWith({ dry_run: false });
      expect(result).toEqual(mockExecution);
    });
  });

  describe('fetchAdminMemberExcusesKpis', () => {
    it('calls get_admin_member_excuses_kpis RPC and normalizes numeric fields', async () => {
      mockRpc.mockResolvedValueOnce({
        data: [
          {
            today_date: '2026-12-08',
            next_sunday_date: '2026-12-13',
            returning_soon_end_date: '2026-12-22',
            currently_on_long_leave_count: 2,
            upcoming_sunday_excuses_count: 5,
            pending_long_leaves_count: 1,
            returning_soon_count: 1,
            total_excuses_count: 18,
          },
        ],
        error: null,
      });

      const result = await fetchAdminMemberExcusesKpis();

      expect(mockRpc).toHaveBeenCalledWith('get_admin_member_excuses_kpis');
      expect(result).toEqual({
        today_date: '2026-12-08',
        next_sunday_date: '2026-12-13',
        returning_soon_end_date: '2026-12-22',
        currently_on_long_leave_count: 2,
        upcoming_sunday_excuses_count: 5,
        pending_long_leaves_count: 1,
        returning_soon_count: 1,
        total_excuses_count: 18,
      });
    });

    it('throws when get_admin_member_excuses_kpis returns an error or empty data', async () => {
      mockRpc.mockResolvedValueOnce({ data: null, error: { message: 'Access denied' } });
      await expect(fetchAdminMemberExcusesKpis()).rejects.toThrow(
        'Failed to fetch member excuses KPIs: Access denied',
      );

      mockRpc.mockResolvedValueOnce({ data: [], error: null });
      await expect(fetchAdminMemberExcusesKpis()).rejects.toThrow(
        'Failed to fetch member excuses KPIs: empty response',
      );
    });
  });

  describe('fetchAdminMemberExcusesPage', () => {
    it('calls get_admin_member_excuses_page RPC and maps joined user data', async () => {
      mockRpc.mockResolvedValueOnce({
        data: [
          {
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
            created_at: '2026-12-01T00:00:00Z',
            updated_at: '2026-12-01T00:00:00Z',
            user_member_id: 'RFID-001',
            user_full_name: 'Test Member One',
            user_avatar_object_key: 'avatars/user-1.jpg',
            user_role: 'Prayer Coach',
            user_category: 'Adult',
            user_is_active: true,
            user_email: 'test1@example.com',
            total_count: 30,
          },
          {
            id: 'excuse-2',
            user_id: 'user-2',
            member_id: 'RFID-002',
            request_date: '2026-12-20',
            start_date: null,
            end_date: null,
            is_long_leave: true,
            services: null,
            reason: null,
            status: 'pending',
            approval_request_id: 'app-2',
            created_at: '2026-12-02T00:00:00Z',
            updated_at: '2026-12-02T00:00:00Z',
            user_member_id: null,
            user_full_name: null,
            user_avatar_object_key: null,
            user_role: null,
            user_category: null,
            user_is_active: null,
            user_email: null,
            total_count: 30,
          },
        ],
        error: null,
      });

      const result = await fetchAdminMemberExcusesPage({
        offset: 0,
        pageSize: 25,
        kpiFilter: 'upcoming_sunday',
        typeFilter: 'all',
        statusFilter: 'approved',
        searchTerm: '  test  ',
      });

      expect(mockRpc).toHaveBeenCalledWith('get_admin_member_excuses_page', {
        p_kpi_filter: 'upcoming_sunday',
        p_type_filter: 'all',
        p_status_filter: 'approved',
        p_search: 'test',
        p_limit: 25,
        p_offset: 0,
      });
      expect(result.count).toBe(30);
      expect(result.rows).toHaveLength(2);
      expect(result.rows[0].user).toEqual({
        id: 'user-1',
        member_id: 'RFID-001',
        full_name: 'Test Member One',
        avatar_object_key: 'avatars/user-1.jpg',
        role: 'Prayer Coach',
        category: 'Adult',
        is_active: true,
        email: 'test1@example.com',
      });
      expect(result.rows[1].user).toBeNull();
      expect(result.rows[1].services).toEqual([]);
    });

    it('throws when get_admin_member_excuses_page returns an error', async () => {
      mockRpc.mockResolvedValueOnce({ data: null, error: { message: 'Query failed' } });

      await expect(
        fetchAdminMemberExcusesPage({
          offset: 0,
          pageSize: 25,
          kpiFilter: 'all',
          typeFilter: 'all',
          statusFilter: 'all',
          searchTerm: '',
        }),
      ).rejects.toThrow('Failed to fetch member excuses page: Query failed');
    });
  });
});
