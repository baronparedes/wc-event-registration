import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { PullToRefreshIndicator } from '../PullToRefreshIndicator';

describe('PullToRefreshIndicator', () => {
  it('renders nothing when idle', () => {
    const { container } = render(
      <PullToRefreshIndicator
        pullDistance={0}
        progress={0}
        isPulling={false}
        isThresholdReached={false}
        isRefreshing={false}
      />,
    );

    expect(container.firstChild).toBeNull();
  });

  it('renders floating indicator while pulling before threshold', () => {
    render(
      <PullToRefreshIndicator
        pullDistance={32}
        progress={0.5}
        isPulling={true}
        isThresholdReached={false}
        isRefreshing={false}
      />,
    );

    const indicator = screen.getByTestId('pull-to-refresh-indicator');
    expect(indicator).toBeInTheDocument();
    expect(screen.queryByText('Refreshing...')).not.toBeInTheDocument();

    const icon = indicator.querySelector('svg');
    expect(icon).toHaveClass('text-muted');
    expect(icon).not.toHaveClass('animate-spin');
  });

  it('highlights icon with primary token when threshold is reached', () => {
    render(
      <PullToRefreshIndicator
        pullDistance={64}
        progress={1}
        isPulling={true}
        isThresholdReached={true}
        isRefreshing={false}
      />,
    );

    const icon = screen.getByTestId('pull-to-refresh-indicator').querySelector('svg');
    expect(icon).toHaveClass('text-primary');
    expect(icon).not.toHaveClass('animate-spin');
  });

  it('renders spinning indicator and status announcement while refreshing', () => {
    render(
      <PullToRefreshIndicator
        pullDistance={64}
        progress={1}
        isPulling={false}
        isThresholdReached={true}
        isRefreshing={true}
        isMinimizedShell={true}
      />,
    );

    const status = screen.getByRole('status', { name: 'Refreshing content' });
    expect(status).toBeInTheDocument();
    expect(screen.getByText('Refreshing...')).toBeInTheDocument();

    const icon = status.querySelector('svg');
    expect(icon).toHaveClass('animate-spin', 'text-primary');
  });
});
