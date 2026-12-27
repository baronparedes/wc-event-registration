import { describe, expect, it, vi } from 'vitest';

import type {
  RecommendStandInPayload,
  RecommendStandInResponse,
  SendUpcomingRecruitmentRemindersResponse,
  SendUpcomingSundayForecastResponse,
} from '../api';
import {
  fetchHubCalendarScheduledRecruitments,
  recommendStandIn,
  sendUpcomingRecruitmentReminders,
  sendUpcomingSundayForecast,
} from '../api';

const {
  mockCallRecommendStandIn,
  mockCallUpcomingRecruitmentReminders,
  mockCallUpcomingSundayForecast,
  mockSupabaseFrom,
} = vi.hoisted(() => ({
  mockCallRecommendStandIn: vi.fn(),
  mockCallUpcomingRecruitmentReminders: vi.fn(),
  mockCallUpcomingSundayForecast: vi.fn(),
  mockSupabaseFrom: vi.fn(),
}));

vi.mock('@/lib/infrastructure', () => ({
  createEdgeFunctionCaller: (functionName: string) => {
    if (functionName === 'cron-upcoming-sunday-forecast') {
      return mockCallUpcomingSundayForecast;
    }
    if (functionName === 'cron-upcoming-recruitment-reminders') {
      return mockCallUpcomingRecruitmentReminders;
    }
    return mockCallRecommendStandIn;
  },
  supabase: {
    from: mockSupabaseFrom,
  },
}));

describe('hub-calendar api', () => {
  const payload: RecommendStandInPayload = {
    targetDate: '2026-11-01',
    timeSlot: '9AM',
    role: 'Usher',
    candidates: [
      {
        token: 'USR_001',
        turnupRate: 90,
        attendanceScore: 8.5,
        tier: 'solid',
      },
    ],
  };

  const mockResponse: RecommendStandInResponse = {
    recommendations: [
      {
        candidateToken: 'USR_001',
        rank: 1,
        reasoning: 'High reliability and slot alignment.',
      },
    ],
    invitations: {
      sms: 'Hi, can you serve?',
      viber: 'Hi, can you serve on Sunday?',
      email: {
        subject: 'Usher Needed',
        body: 'Please let us know if you can serve.',
      },
    },
  };

  it('returns response data on successful edge function call', async () => {
    mockCallRecommendStandIn.mockResolvedValueOnce({
      success: true,
      data: mockResponse,
    });

    const result = await recommendStandIn(payload);
    expect(result).toEqual(mockResponse);
    expect(mockCallRecommendStandIn).toHaveBeenCalledWith(payload);
  });

  it('throws an error if the edge function returns null or undefined', async () => {
    mockCallRecommendStandIn.mockResolvedValueOnce(null);

    await expect(recommendStandIn(payload)).rejects.toThrow(
      'Failed to generate stand-in recommendation',
    );
  });

  it('throws an error if success is false', async () => {
    mockCallRecommendStandIn.mockResolvedValueOnce({
      success: false,
      data: null,
    });

    await expect(recommendStandIn(payload)).rejects.toThrow(
      'Failed to generate stand-in recommendation',
    );
  });

  it('throws an error if data is missing', async () => {
    mockCallRecommendStandIn.mockResolvedValueOnce({
      success: true,
      data: null,
    });

    await expect(recommendStandIn(payload)).rejects.toThrow(
      'Failed to generate stand-in recommendation',
    );
  });

  describe('sendUpcomingSundayForecast', () => {
    const mockForecastResponse: SendUpcomingSundayForecastResponse = {
      success: true,
      forecast: {
        sundayDate: '2026-12-20',
        ordinalLabel: '3rd Sunday',
        overallTurnupRate: 86,
        totalScheduled: 24,
        totalExcused: 2,
        totalActivePool: 22,
        totalExpected: 19,
      },
      brief: {
        summary: 'Strong staffing across all services.',
        keyHighlights: ['9AM fully staffed'],
        usedAi: true,
      },
      recipientRoles: ['OIC'],
      broadcastId: 'bcast-123',
      pushDeliveries: 3,
      emailDeliveries: 2,
    };

    it('sends forecast with default empty payload and returns response on success', async () => {
      mockCallUpcomingSundayForecast.mockResolvedValueOnce(mockForecastResponse);

      const result = await sendUpcomingSundayForecast();

      expect(mockCallUpcomingSundayForecast).toHaveBeenCalledWith({});
      expect(result).toEqual(mockForecastResponse);
    });

    it('forwards explicit payload options to the edge function', async () => {
      mockCallUpcomingSundayForecast.mockResolvedValueOnce(mockForecastResponse);

      const result = await sendUpcomingSundayForecast({
        sunday_date: '2026-12-20',
        notify: true,
      });

      expect(mockCallUpcomingSundayForecast).toHaveBeenCalledWith({
        sunday_date: '2026-12-20',
        notify: true,
      });
      expect(result).toEqual(mockForecastResponse);
    });

    it('throws the edge function error message when success is false', async () => {
      mockCallUpcomingSundayForecast.mockResolvedValueOnce({
        success: false,
        error: 'No OIC recipients configured',
      });

      await expect(sendUpcomingSundayForecast({ sunday_date: '2026-12-20' })).rejects.toThrow(
        'No OIC recipients configured',
      );
    });

    it('throws a fallback error when response is null or lacks an error message', async () => {
      mockCallUpcomingSundayForecast.mockResolvedValueOnce(null);

      await expect(sendUpcomingSundayForecast()).rejects.toThrow(
        'Failed to send upcoming Sunday forecast notification',
      );

      mockCallUpcomingSundayForecast.mockResolvedValueOnce({ success: false });

      await expect(sendUpcomingSundayForecast()).rejects.toThrow(
        'Failed to send upcoming Sunday forecast notification',
      );
    });
  });

  describe('sendUpcomingRecruitmentReminders', () => {
    const mockRemindersResponse: SendUpcomingRecruitmentRemindersResponse = {
      success: true,
      skipped: false,
      sundayDate: '2027-01-03',
      sundayLabel: 'Sunday, January 3, 2027',
      totalActivities: 2,
      unassignedCount: 0,
      recipientRoles: ['vmt', 'admin'],
      applicantEmails: 2,
      coachEmails: 1,
      digestEmails: 2,
      emailDeliveries: 5,
      pushDeliveries: 2,
      digestBroadcastId: 'notif-rec-1',
    };

    it('sends recruitment reminders with default and explicit payloads', async () => {
      mockCallUpcomingRecruitmentReminders.mockResolvedValueOnce(mockRemindersResponse);
      const defaultRes = await sendUpcomingRecruitmentReminders();
      expect(mockCallUpcomingRecruitmentReminders).toHaveBeenCalledWith({});
      expect(defaultRes).toEqual(mockRemindersResponse);

      mockCallUpcomingRecruitmentReminders.mockResolvedValueOnce(mockRemindersResponse);
      const explicitRes = await sendUpcomingRecruitmentReminders({
        sunday_date: '2027-01-03',
        force: true,
      });
      expect(mockCallUpcomingRecruitmentReminders).toHaveBeenCalledWith({
        sunday_date: '2027-01-03',
        force: true,
      });
      expect(explicitRes).toEqual(mockRemindersResponse);
    });

    it('throws edge function error or fallback when recruitment reminders fail', async () => {
      mockCallUpcomingRecruitmentReminders.mockResolvedValueOnce({
        success: false,
        error: 'Rate limit exceeded',
      });
      await expect(sendUpcomingRecruitmentReminders()).rejects.toThrow('Rate limit exceeded');

      mockCallUpcomingRecruitmentReminders.mockResolvedValueOnce(null);
      await expect(sendUpcomingRecruitmentReminders()).rejects.toThrow(
        'Failed to send upcoming recruitment activity reminders',
      );
    });
  });

  describe('fetchHubCalendarScheduledRecruitments', () => {
    function createChain(result: { data: unknown; error: { message: string } | null }) {
      const chain = {
        select: vi.fn(),
        in: vi.fn(),
        not: vi.fn(),
        gte: vi.fn(),
        lt: vi.fn(),
        order: vi.fn().mockResolvedValue(result),
      };
      chain.select.mockReturnValue(chain);
      chain.in.mockReturnValue(chain);
      chain.not.mockReturnValue(chain);
      chain.gte.mockReturnValue(chain);
      chain.lt.mockReturnValue(chain);
      return chain;
    }

    it('fetches, maps, and filters scheduled recruitments to the target Asia/Manila month', async () => {
      const chain = createChain({
        data: [
          {
            id: 'tx-1',
            application_id: 'app-1',
            step_number: 2,
            step_key: 'interview',
            attempt_number: 1,
            status: 'scheduled',
            scheduled_at: '2026-12-01T01:00:00+08:00',
            assigned_reviewer_name: 'Test Reviewer',
            created_at: '2026-11-28T08:00:00+08:00',
            recruitment_applications: {
              id: 'app-1',
              full_name: 'Test Applicant One',
              nickname: 'Test One',
              avatar_object_key: 'avatars/1.jpg',
              desired_role: 'Usher',
              confirmed_role: null,
              status: 'active',
            },
          },
          {
            id: 'tx-2',
            application_id: 'app-2',
            step_number: 3,
            step_key: 'orientation',
            attempt_number: 1,
            status: 'completed',
            scheduled_at: '2026-12-15T10:00:00+08:00',
            assigned_reviewer_name: null,
            created_at: '2026-12-01T08:00:00+08:00',
            recruitment_applications: [
              {
                id: 'app-2',
                full_name: 'Test Applicant Two',
                nickname: 'Test Two',
                avatar_object_key: null,
                desired_role: 'Prayer Coach',
                confirmed_role: 'Backroom Support',
                status: 'deployed',
              },
            ],
          },
          {
            // Outside December 2026 in Asia/Manila (Nov 30 23:30 +08:00)
            id: 'tx-prev-month',
            application_id: 'app-3',
            step_number: 2,
            step_key: 'interview',
            attempt_number: 1,
            status: 'scheduled',
            scheduled_at: '2026-11-30T23:30:00+08:00',
            assigned_reviewer_name: null,
            created_at: '2026-11-20T08:00:00+08:00',
            recruitment_applications: {
              id: 'app-3',
              full_name: 'Test Previous Month',
              nickname: 'Test Prev',
              avatar_object_key: null,
              desired_role: 'Usher',
              confirmed_role: null,
              status: 'active',
            },
          },
          {
            // Missing scheduled_at or non-visible status or missing application should be skipped
            id: 'tx-skip-1',
            application_id: 'app-4',
            step_number: 2,
            step_key: 'interview',
            attempt_number: 1,
            status: 'pending',
            scheduled_at: '2026-12-10T09:00:00+08:00',
            assigned_reviewer_name: null,
            created_at: '2026-12-01T08:00:00+08:00',
            recruitment_applications: null,
          },
          {
            id: 'tx-skip-2',
            application_id: 'app-5',
            step_number: 2,
            step_key: 'interview',
            attempt_number: 1,
            status: 'scheduled',
            scheduled_at: '2026-12-11T09:00:00+08:00',
            assigned_reviewer_name: null,
            created_at: '2026-12-01T08:00:00+08:00',
            recruitment_applications: null,
          },
        ],
        error: null,
      });

      mockSupabaseFrom.mockReturnValueOnce(chain);

      const entries = await fetchHubCalendarScheduledRecruitments(2026, 11);

      expect(mockSupabaseFrom).toHaveBeenCalledWith('recruitment_pipeline_transactions');
      expect(entries).toHaveLength(2);
      expect(entries[0]).toMatchObject({
        transactionId: 'tx-1',
        applicationId: 'app-1',
        isoDate: '2026-12-01',
        fullName: 'Test Applicant One',
        status: 'scheduled',
      });
      expect(entries[1]).toMatchObject({
        transactionId: 'tx-2',
        applicationId: 'app-2',
        isoDate: '2026-12-15',
        fullName: 'Test Applicant Two',
        confirmedRole: 'Backroom Support',
        status: 'completed',
      });
    });

    it('returns an empty array when Supabase returns null data', async () => {
      const chain = createChain({ data: null, error: null });
      mockSupabaseFrom.mockReturnValueOnce(chain);

      const entries = await fetchHubCalendarScheduledRecruitments(2026, 11);
      expect(entries).toEqual([]);
    });

    it('throws when Supabase returns an error', async () => {
      const chain = createChain({ data: null, error: { message: 'RLS denied' } });
      mockSupabaseFrom.mockReturnValueOnce(chain);

      await expect(fetchHubCalendarScheduledRecruitments(2026, 11)).rejects.toThrow(
        'Failed to fetch scheduled recruitments: RLS denied',
      );
    });
  });
});
