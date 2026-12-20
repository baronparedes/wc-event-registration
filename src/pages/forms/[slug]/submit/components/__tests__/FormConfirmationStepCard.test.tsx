import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { FormConfirmationStepCard } from '../FormConfirmationStepCard';

describe('FormConfirmationStepCard', () => {
  it('renders submitted status and triggers action buttons', () => {
    const onReset = vi.fn();
    const onGoHome = vi.fn();

    render(
      <FormConfirmationStepCard
        submissionId="sub-123"
        status="submitted"
        onReset={onReset}
        onGoHome={onGoHome}
      />,
    );

    expect(screen.getByText('Form Submitted!')).toBeInTheDocument();
    expect(screen.getByText('sub-123')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Submit Another Response' }));
    expect(onReset).toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Go Home' }));
    expect(onGoHome).toHaveBeenCalled();
  });

  it('renders updated status heading when status is updated', () => {
    render(
      <FormConfirmationStepCard
        submissionId="sub-456"
        status="updated"
        onReset={vi.fn()}
        onGoHome={vi.fn()}
      />,
    );

    expect(screen.getByText('Submission Updated!')).toBeInTheDocument();
  });

  it('renders inactivity timer message when inactivityTimeoutMs is provided', () => {
    render(
      <FormConfirmationStepCard
        submissionId="sub-789"
        status="submitted"
        onReset={vi.fn()}
        onGoHome={vi.fn()}
        inactivityTimeoutMs={5000}
        onInactivityTimeout={vi.fn()}
      />,
    );

    expect(screen.getByText(/Resetting in 5s/i)).toBeInTheDocument();
  });

  it('renders countdown timer message and fires onCountdownTimeout when countdownMs expires', () => {
    vi.useFakeTimers();
    try {
      const onCountdownTimeout = vi.fn();

      render(
        <FormConfirmationStepCard
          submissionId="sub-999"
          status="submitted"
          onReset={vi.fn()}
          onGoHome={vi.fn()}
          countdownMs={7000}
          onCountdownTimeout={onCountdownTimeout}
        />,
      );

      act(() => {
        vi.advanceTimersByTime(0);
      });

      expect(screen.getByText(/Resetting in 7s/i)).toBeInTheDocument();

      act(() => {
        vi.advanceTimersByTime(7000);
      });

      expect(onCountdownTimeout).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });
});
