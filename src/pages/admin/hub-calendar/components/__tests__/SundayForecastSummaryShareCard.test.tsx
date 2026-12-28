import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { LEGAL_CONFIG } from '@/config/constants';
import type { SlotStaffingForecast } from '@/pages/admin/hub-calendar/utils';

import { SundayForecastSummaryShareCard } from '../SundayForecastSummaryShareCard';

function createMockForecast(overrides?: Partial<SlotStaffingForecast>): SlotStaffingForecast {
  return {
    slot: 'ALL',
    totalTarget: 20,
    totalCommitted: 18,
    totalExcused: 2,
    totalExpectedTurnup: 15,
    totalNeeded: 5,
    overallFulfillmentPercentage: 75,
    roleBreakdown: [
      {
        role: 'Usher',
        target: 10,
        committed: 8,
        excused: 1,
        expectedTurnup: 6,
        needed: 4,
        surplus: 0,
        fulfillmentPercentage: 60,
      },
      {
        role: 'Prayer Coach',
        target: 10,
        committed: 10,
        excused: 1,
        expectedTurnup: 9,
        needed: 1,
        surplus: 0,
        fulfillmentPercentage: 90,
      },
    ],
    slotBreakdowns: [
      {
        slot: '9AM',
        totalTarget: 10,
        totalCommitted: 8,
        totalExcused: 1,
        totalExpectedTurnup: 6,
        totalNeeded: 4,
        overallFulfillmentPercentage: 60,
        roleBreakdown: [
          {
            role: 'Usher',
            target: 10,
            committed: 8,
            excused: 1,
            expectedTurnup: 6,
            needed: 4,
            surplus: 0,
            fulfillmentPercentage: 60,
          },
        ],
      },
      {
        slot: '12NN',
        totalTarget: 5,
        totalCommitted: 5,
        totalExcused: 0,
        totalExpectedTurnup: 5,
        totalNeeded: 0,
        overallFulfillmentPercentage: 100,
        roleBreakdown: [
          {
            role: 'Prayer Coach',
            target: 5,
            committed: 5,
            excused: 0,
            expectedTurnup: 5,
            needed: 0,
            surplus: 0,
            fulfillmentPercentage: 100,
          },
        ],
      },
      {
        slot: '3PM',
        totalTarget: 5,
        totalCommitted: 5,
        totalExcused: 1,
        totalExpectedTurnup: 4,
        totalNeeded: 1,
        overallFulfillmentPercentage: 80,
        roleBreakdown: [
          {
            role: 'Prayer Coach',
            target: 5,
            committed: 5,
            excused: 1,
            expectedTurnup: 4,
            needed: 1,
            surplus: 0,
            fulfillmentPercentage: 80,
          },
        ],
      },
    ],
    ...overrides,
  };
}

describe('SundayForecastSummaryShareCard', () => {
  it('renders header, summary metrics, per-service breakdown, and footer', () => {
    render(
      <SundayForecastSummaryShareCard
        formattedDate="Sunday, October 4, 2026"
        isoDateKey="2026-10-04"
        forecast={createMockForecast()}
      />,
    );

    expect(screen.getByRole('heading', { name: 'Attendance Forecast' })).toBeInTheDocument();
    expect(screen.getByText('Sunday, October 4, 2026')).toBeInTheDocument();
    expect(screen.getByText('5 Still Needed')).toBeInTheDocument();

    expect(screen.getAllByText('20')).toHaveLength(2); // totalTarget (20) + totalScheduled (18 committed + 2 excused)
    expect(screen.getByText('2 excused')).toBeInTheDocument();
    expect(screen.getByText('~15')).toBeInTheDocument();
    expect(screen.getByText('75%')).toBeInTheDocument();

    expect(screen.getByText('9:00 AM Service')).toBeInTheDocument();
    expect(screen.getByText('12:00 NN Service')).toBeInTheDocument();
    expect(screen.getByText('3:00 PM Service')).toBeInTheDocument();

    expect(screen.getByText('4 Short')).toBeInTheDocument();
    expect(screen.getByText('Target Met')).toBeInTheDocument();
    expect(screen.getByText('1 Short')).toBeInTheDocument();

    expect(screen.getAllByRole('table')).toHaveLength(3);
    expect(screen.getByText('Need 4')).toBeInTheDocument();
    expect(screen.getByText('Filled')).toBeInTheDocument();
    expect(screen.getByText('Need 1')).toBeInTheDocument();
    expect(screen.getByText('60% filled')).toBeInTheDocument();
    expect(screen.getByText('100% filled')).toBeInTheDocument();
    expect(screen.getByText('80% filled')).toBeInTheDocument();

    expect(screen.getByText(`Generated via ${LEGAL_CONFIG.appName}`)).toBeInTheDocument();
    expect(screen.getByText('2026-10-04 • Attendance Forecast')).toBeInTheDocument();
  });

  it('renders Target Met with surplus when expected turnup exceeds target', () => {
    render(
      <SundayForecastSummaryShareCard
        formattedDate="Sunday, October 4, 2026"
        isoDateKey="2026-10-04"
        forecast={createMockForecast({
          totalTarget: 10,
          totalCommitted: 14,
          totalExcused: 0,
          totalExpectedTurnup: 12,
          totalNeeded: 0,
          overallFulfillmentPercentage: 100,
          slotBreakdowns: [],
        })}
      />,
    );

    expect(screen.getByText('Target Met (+2)')).toBeInTheDocument();
    expect(screen.getByText('No excused')).toBeInTheDocument();
  });

  it('renders No Target badges when overall, slot, and role targets are zero', () => {
    render(
      <SundayForecastSummaryShareCard
        formattedDate="Sunday, October 4, 2026"
        isoDateKey="2026-10-04"
        forecast={createMockForecast({
          totalTarget: 0,
          totalCommitted: 0,
          totalExcused: 0,
          totalExpectedTurnup: 0,
          totalNeeded: 0,
          overallFulfillmentPercentage: 100,
          slotBreakdowns: [
            {
              slot: 'ALL',
              totalTarget: 0,
              totalCommitted: 0,
              totalExcused: 0,
              totalExpectedTurnup: 0,
              totalNeeded: 0,
              overallFulfillmentPercentage: 100,
              roleBreakdown: [
                {
                  role: 'Usher',
                  target: 0,
                  committed: 0,
                  excused: 0,
                  expectedTurnup: 0,
                  needed: 0,
                  surplus: 0,
                  fulfillmentPercentage: 100,
                },
              ],
            },
          ],
        })}
      />,
    );

    expect(screen.getByText('No Target Set')).toBeInTheDocument();
    expect(screen.getByText('All Services')).toBeInTheDocument();
    expect(screen.getAllByText('No Target')).toHaveLength(2);
  });
});
