import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import * as connectedAppsApi from '@/lib/domain/connected-apps/api';
import type { ConnectedApp } from '@/lib/domain/connected-apps/types';

import { ConnectedAppKeysDialog } from '../components/ConnectedAppKeysDialog';

const SAMPLE_APP: ConnectedApp = {
  slug: 'miner-companion',
  name: 'Miner Companion',
  description: 'Volunteer mining portal',
  icon_url: null,
  launch_url: 'https://ccfminercompanion.upskillsolution.app',
  redirect_urls: ['http://localhost:4318/auth/welcome-hub/callback'],
  allowed_roles: ['miner'],
  webhook_url: null,
  webhook_secret_vault_name: null,
  is_active: true,
  created_at: '2026-12-14T00:00:00Z',
  updated_at: '2026-12-14T00:00:00Z',
};

function renderWithQuery(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>);
}

describe('ConnectedAppKeysDialog', () => {
  it('generates a new API key and displays the plaintext key once', async () => {
    vi.spyOn(connectedAppsApi, 'fetchConnectedAppKeys').mockResolvedValue([]);
    const manageSpy = vi.spyOn(connectedAppsApi, 'callManageConnectedApp').mockResolvedValue({
      success: true,
      key: {
        id: 'key-1',
        app_slug: 'miner-companion',
        key_prefix: 'wh_app_newkey12',
        label: 'Production Primary',
        created_by: null,
        created_at: '2026-12-14T00:00:00Z',
        last_used_at: null,
        revoked_at: null,
      },
      plaintext_key: 'wh_app_newkey1234567890abcdef',
    });

    renderWithQuery(<ConnectedAppKeysDialog open={true} app={SAMPLE_APP} onClose={vi.fn()} />);

    const generateButton = await screen.findByRole('button', { name: /Generate Key/i });
    fireEvent.click(generateButton);

    await waitFor(() => {
      expect(manageSpy).toHaveBeenCalledWith({
        action: 'create_key',
        app_slug: 'miner-companion',
        label: 'Primary',
      });
    });

    expect(await screen.findByText('wh_app_newkey1234567890abcdef')).toBeInTheDocument();

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
    fireEvent.click(screen.getByRole('button', { name: /Copy Key/i }));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith('wh_app_newkey1234567890abcdef');
    });
  });

  it('revokes an active key and closes dialog cleanly', async () => {
    vi.spyOn(connectedAppsApi, 'fetchConnectedAppKeys').mockResolvedValue([
      {
        id: 'k1',
        app_slug: 'miner-companion',
        key_prefix: 'wh_app_key1____',
        label: 'Primary',
        created_by: null,
        created_at: '2026-12-14T00:00:00Z',
        last_used_at: '2026-12-14T02:00:00Z',
        revoked_at: null,
      },
    ]);
    const manageSpy = vi
      .spyOn(connectedAppsApi, 'callManageConnectedApp')
      .mockResolvedValue({ success: true });
    const onClose = vi.fn();

    renderWithQuery(<ConnectedAppKeysDialog open={true} app={SAMPLE_APP} onClose={onClose} />);

    fireEvent.click(await screen.findByRole('button', { name: /Revoke/i }));
    await waitFor(() => {
      expect(manageSpy).toHaveBeenCalledWith({
        action: 'revoke_key',
        app_slug: 'miner-companion',
        key_id: 'k1',
      });
    });

    fireEvent.click(screen.getByRole('button', { name: /^Close$/i }));
    expect(onClose).toHaveBeenCalled();
  });

  it('disables key generation when 2 active keys already exist', async () => {
    vi.spyOn(connectedAppsApi, 'fetchConnectedAppKeys').mockResolvedValue([
      {
        id: 'k1',
        app_slug: 'miner-companion',
        key_prefix: 'wh_app_key1____',
        label: 'Primary',
        created_by: null,
        created_at: '2026-12-14T00:00:00Z',
        last_used_at: null,
        revoked_at: null,
      },
      {
        id: 'k2',
        app_slug: 'miner-companion',
        key_prefix: 'wh_app_key2____',
        label: 'Rotation',
        created_by: null,
        created_at: '2026-12-14T01:00:00Z',
        last_used_at: null,
        revoked_at: null,
      },
    ]);

    renderWithQuery(<ConnectedAppKeysDialog open={true} app={SAMPLE_APP} onClose={vi.fn()} />);

    expect(await screen.findByText(/Maximum of 2 active keys reached/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Generate Key/i })).toBeDisabled();
  });

  it('renders revoked keys and displays error banner when key creation fails', async () => {
    vi.spyOn(connectedAppsApi, 'fetchConnectedAppKeys').mockResolvedValue([
      {
        id: 'k-revoked',
        app_slug: 'miner-companion',
        key_prefix: 'wh_app_old1____',
        label: 'Old Key',
        created_by: null,
        created_at: '2026-12-10T00:00:00Z',
        last_used_at: null,
        revoked_at: '2026-12-12T00:00:00Z',
      },
    ]);
    vi.spyOn(connectedAppsApi, 'callManageConnectedApp').mockRejectedValue(
      new Error('Key generation failed'),
    );

    renderWithQuery(<ConnectedAppKeysDialog open={true} app={SAMPLE_APP} onClose={vi.fn()} />);

    expect(await screen.findByText('Revoked')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Generate Key/i }));
    expect(await screen.findByText('Key generation failed')).toBeInTheDocument();
  });
});
