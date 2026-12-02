import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { ExcuseSundayForecastResponse } from '@/lib/domain/services';

import { SundayExcuseForecastPanel } from '../SundayExcuseForecastPanel';

const sampleForecast: ExcuseSundayForecastResponse = {
  success: true,
  memberCommitments: {
    first_sunday: ['9AM', '12NN', '3PM'],
    second_sunday: [],
    third_sunday: [],
    fourth_sunday: [],
    fifth_sunday: [],
  },
  hasAnyCommitments: true,
  requestDate: '2026-12-06',
  ordinalLabel: '1st Sunday',
  roleLabel: 'Usher',
  isRoleFiltered: true,
  slots: [
    {
      slot: '9AM',
      target: 17,
      scheduled: 18,
      excused: 2,
      activePool: 16,
      expectedTurnup: 15,
      deficit: 2,
      surplus: 0,
      isMemberScheduled: true,
      isMemberAlreadyExcused: false,
      projectedExpectedTurnupIfExcused: 14,
      projectedDeficitIfExcused: 3,
      projectedSurplusIfExcused: 0,
    },
    {
      slot: '12NN',
      target: 15,
      scheduled: 20,
      excused: 1,
      activePool: 19,
      expectedTurnup: 17,
      deficit: 0,
      surplus: 2,
      isMemberScheduled: true,
      isMemberAlreadyExcused: false,
      projectedExpectedTurnupIfExcused: 16,
      projectedDeficitIfExcused: 0,
      projectedSurplusIfExcused: 1,
    },
    {
      slot: '3PM',
      target: 19,
      scheduled: 19,
      excused: 1,
      activePool: 18,
      expectedTurnup: 16,
      deficit: 3,
      surplus: 0,
      isMemberScheduled: true,
      isMemberAlreadyExcused: true,
      projectedExpectedTurnupIfExcused: 16,
      projectedDeficitIfExcused: 3,
      projectedSurplusIfExcused: 0,
    },
  ],
};

describe('SundayExcuseForecastPanel', () => {
  it('renders nothing when no requestDate is selected', () => {
    const { container } = render(
      <SundayExcuseForecastPanel
        requestDate=""
        selectedServices={[]}
        forecast={undefined}
        isLoading={false}
        isError={false}
      />,
    );

    expect(container.firstChild).toBeNull();
  });

  it('renders loading skeleton while fetching forecast', () => {
    render(
      <SundayExcuseForecastPanel
        requestDate="2026-12-06"
        selectedServices={[]}
        forecast={undefined}
        isLoading={true}
        isError={false}
      />,
    );

    expect(screen.getByText(/Loading Sunday staffing forecast/i)).toBeInTheDocument();
  });

  it('renders non-blocking fallback notice when forecast fails to load', () => {
    render(
      <SundayExcuseForecastPanel
        requestDate="2026-12-06"
        selectedServices={['9AM']}
        forecast={undefined}
        isLoading={false}
        isError={true}
      />,
    );

    expect(screen.getByText(/Staffing forecast is temporarily unavailable/i)).toBeInTheDocument();
  });

  it('renders role-scoped forecast, projected impact, and low-coverage warning for selected short slot', () => {
    render(
      <SundayExcuseForecastPanel
        requestDate="2026-12-06"
        selectedServices={['9AM']}
        forecast={sampleForecast}
        isLoading={false}
        isError={false}
      />,
    );

    expect(screen.getByText('Usher Staffing Forecast')).toBeInTheDocument();
    expect(screen.getByText('Your Role')).toBeInTheDocument();
    expect(screen.getByText('Short by 2')).toBeInTheDocument();
    expect(screen.getByText('Target Met (+2)')).toBeInTheDocument();
    expect(screen.getByText('Already Excused')).toBeInTheDocument();

    // Projected impact on 9AM
    expect(screen.getByText(/If excused:/i)).toBeInTheDocument();
    expect(screen.getByText('~15 → ~14')).toBeInTheDocument();
    expect(screen.getByText('(3 short)')).toBeInTheDocument();

    // Gentle low-coverage warning banner
    expect(
      screen.getByText(/Heads up: Low coverage on your selected slot\(s\)/i),
    ).toBeInTheDocument();
  });

  it('does not show warning banner when selected slot still meets target', () => {
    render(
      <SundayExcuseForecastPanel
        requestDate="2026-12-06"
        selectedServices={['12NN']}
        forecast={sampleForecast}
        isLoading={false}
        isError={false}
      />,
    );

    expect(screen.getByText('~17 → ~16')).toBeInTheDocument();
    expect(screen.getByText('(still meets target)')).toBeInTheDocument();
    expect(
      screen.queryByText(/Heads up: Low coverage on your selected slot\(s\)/i),
    ).not.toBeInTheDocument();
  });
});
