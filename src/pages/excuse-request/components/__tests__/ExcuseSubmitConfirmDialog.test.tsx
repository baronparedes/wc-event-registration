import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { ExcuseSundayForecastResponse } from '@/lib/domain/services';

import { ExcuseSubmitConfirmDialog } from '../ExcuseSubmitConfirmDialog';

const mockForecast: ExcuseSundayForecastResponse = {
  success: true,
  memberCommitments: {
    first_sunday: ['9AM', '12NN'],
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
  ],
};

describe('ExcuseSubmitConfirmDialog', () => {
  it('renders excuse details, forecast impact, and low coverage warning for short-staffed slot', () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    const onCancel = vi.fn();

    render(
      <ExcuseSubmitConfirmDialog
        isOpen={true}
        pendingData={{
          request_date: '2026-12-06',
          services: ['9AM'],
          reason: 'Family out-of-town trip',
        }}
        forecast={mockForecast}
        isSubmitting={false}
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    );

    expect(screen.getByText('Confirm Excuse Request')).toBeInTheDocument();
    expect(screen.getByText('Family out-of-town trip')).toBeInTheDocument();
    expect(screen.getByText('3 Short')).toBeInTheDocument();
    expect(screen.getByText('Low coverage notice')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Confirm & Submit Excuse' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Go Back' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('omits low coverage warning when selected slot still meets target', () => {
    render(
      <ExcuseSubmitConfirmDialog
        isOpen={true}
        pendingData={{
          request_date: '2026-12-06',
          services: ['12NN'],
          reason: 'Medical checkup',
        }}
        forecast={mockForecast}
        isSubmitting={false}
        onConfirm={vi.fn().mockResolvedValue(undefined)}
        onCancel={vi.fn()}
      />,
    );

    expect(screen.getByText('Target Met')).toBeInTheDocument();
    expect(screen.queryByText('Low coverage notice')).not.toBeInTheDocument();
  });
});
