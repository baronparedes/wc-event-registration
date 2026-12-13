import { describe, expect, it, vi } from 'vitest';

import type {
  RecommendStandInPayload,
  RecommendStandInResponse,
  SendUpcomingSundayForecastResponse,
} from '../api';
import { recommendStandIn, sendUpcomingSundayForecast } from '../api';

const { mockCallRecommendStandIn, mockCallUpcomingSundayForecast } = vi.hoisted(() => ({
  mockCallRecommendStandIn: vi.fn(),
  mockCallUpcomingSundayForecast: vi.fn(),
}));

vi.mock('@/lib/infrastructure', () => ({
  createEdgeFunctionCaller: (functionName: string) =>
    functionName === 'cron-upcoming-sunday-forecast'
      ? mockCallUpcomingSundayForecast
      : mockCallRecommendStandIn,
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
});
