import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import * as api from '@/lib/domain/connected-apps/api';

import { BulkSetAppAccessDialog } from '../BulkSetAppAccessDialog';

function renderWithQuery(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>);
}

describe('BulkSetAppAccessDialog', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });
  it('shows info banner when no active connected apps exist', async () => {
    vi.spyOn(api, 'fetchConnectedApps').mockResolvedValue([]);
    renderWithQuery(
      <BulkSetAppAccessDialog
        isOpen={true}
        selectedUserIds={['u1', 'u2']}
        onClose={vi.fn()}
        onSuccess={vi.fn()}
      />,
    );
    expect(await screen.findByText('No active connected apps')).toBeInTheDocument();
  });

  it('enables access for selected users and calls onSuccess and onClose', async () => {
    vi.spyOn(api, 'fetchConnectedApps').mockResolvedValue([
      {
        slug: 'portal',
        name: 'Volunteer Portal',
        description: '',
        icon_url: null,
        launch_url: null,
        redirect_urls: [],
        allowed_roles: ['operator'],
        webhook_url: null,
        webhook_secret_vault_name: null,
        is_active: true,
        created_at: '2026-12-14T00:00:00Z',
        updated_at: '2026-12-14T00:00:00Z',
      },
    ]);
    const bulkSpy = vi.spyOn(api, 'bulkSetAppAccess').mockResolvedValue(2);
    const onClose = vi.fn();
    const onSuccess = vi.fn();

    renderWithQuery(
      <BulkSetAppAccessDialog
        isOpen={true}
        selectedUserIds={['u1', 'u2']}
        onClose={onClose}
        onSuccess={onSuccess}
      />,
    );

    await screen.findByText('Volunteer Portal');
    const submit = screen.getByRole('button', { name: /Enable for 2/i });
    fireEvent.click(submit);

    await waitFor(() => {
      expect(bulkSpy).toHaveBeenCalledWith({
        appSlug: 'portal',
        userIds: ['u1', 'u2'],
        enabled: true,
        roles: ['operator'],
      });
      expect(onSuccess).toHaveBeenCalled();
      expect(onClose).toHaveBeenCalled();
    });
  });

  it('displays error banner when bulk mutation fails', async () => {
    vi.spyOn(api, 'fetchConnectedApps').mockResolvedValue([
      {
        slug: 'portal',
        name: 'Volunteer Portal',
        description: '',
        icon_url: null,
        launch_url: null,
        redirect_urls: [],
        allowed_roles: [],
        webhook_url: null,
        webhook_secret_vault_name: null,
        is_active: true,
        created_at: '2026-12-14T00:00:00Z',
        updated_at: '2026-12-14T00:00:00Z',
      },
    ]);
    vi.spyOn(api, 'bulkSetAppAccess').mockRejectedValue(new Error('Forbidden'));

    renderWithQuery(
      <BulkSetAppAccessDialog
        isOpen={true}
        selectedUserIds={['u1']}
        onClose={vi.fn()}
        onSuccess={vi.fn()}
      />,
    );

    await screen.findByText('Volunteer Portal');
    fireEvent.click(screen.getByRole('button', { name: /Enable for 1/i }));
    expect(await screen.findByText('Forbidden')).toBeInTheDocument();
  });

  it('revokes access when action is switched to revoke', async () => {
    vi.spyOn(api, 'fetchConnectedApps').mockResolvedValue([
      {
        slug: 'portal',
        name: 'Volunteer Portal',
        description: '',
        icon_url: null,
        launch_url: null,
        redirect_urls: [],
        allowed_roles: ['operator'],
        webhook_url: null,
        webhook_secret_vault_name: null,
        is_active: true,
        created_at: '2026-12-14T00:00:00Z',
        updated_at: '2026-12-14T00:00:00Z',
      },
    ]);
    const bulkSpy = vi.spyOn(api, 'bulkSetAppAccess').mockResolvedValue(2);

    renderWithQuery(
      <BulkSetAppAccessDialog
        isOpen={true}
        selectedUserIds={['u1', 'u2']}
        onClose={vi.fn()}
        onSuccess={vi.fn()}
      />,
    );

    await screen.findByText('Volunteer Portal');
    fireEvent.click(screen.getByRole('button', { name: /Enable Access/i }));
    fireEvent.click(await screen.findByText('Revoke Access'));

    const submit = await screen.findByRole('button', { name: /Revoke for 2/i });
    fireEvent.click(submit);

    await waitFor(() => {
      expect(bulkSpy).toHaveBeenCalledWith({
        appSlug: 'portal',
        userIds: ['u1', 'u2'],
        enabled: false,
        roles: [],
      });
    });
  });
});
