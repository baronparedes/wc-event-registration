import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import * as connectedAppsApi from '@/lib/domain/connected-apps/api';

import { ConnectedAppsTab } from '../ConnectedAppsTab';

function renderWithQuery(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>);
}

describe('ConnectedAppsTab', () => {
  it('renders empty state when member has no enabled connected apps', async () => {
    vi.spyOn(connectedAppsApi, 'fetchMyConnectedApps').mockResolvedValue([]);
    renderWithQuery(<ConnectedAppsTab />);
    expect(await screen.findByText('No connected apps enabled')).toBeInTheDocument();
  });

  it('renders enabled connected apps with launch links and role badges', async () => {
    vi.spyOn(connectedAppsApi, 'fetchMyConnectedApps').mockResolvedValue([
      {
        slug: 'miner-companion',
        name: 'Miner Companion',
        description: 'Volunteer mining portal',
        icon_url: null,
        launch_url: 'https://ccfminercompanion.upskillsolution.app',
        roles: ['miner'],
        expires_at: null,
      },
    ]);
    renderWithQuery(<ConnectedAppsTab />);
    expect(await screen.findByText('Miner Companion')).toBeInTheDocument();
    expect(screen.getByText('miner')).toBeInTheDocument();
    const link = screen.getByRole('link', { name: /Open Miner Companion/i });
    expect(link).toHaveAttribute(
      'href',
      'https://ccfminercompanion.upskillsolution.app/?sso=welcome-hub',
    );
  });
});
