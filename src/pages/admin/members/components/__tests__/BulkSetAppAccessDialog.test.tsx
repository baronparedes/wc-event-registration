import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import * as api from '@/lib/domain/connected-apps/api';
import type { AppAccessTargetMember, ConnectedApp } from '@/lib/domain/connected-apps/types';

import { BulkSetAppAccessDialog } from '../BulkSetAppAccessDialog';

const SAMPLE_APPS: ConnectedApp[] = [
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
  {
    slug: 'checkin',
    name: 'Check-In App',
    description: '',
    icon_url: null,
    launch_url: null,
    redirect_urls: [],
    allowed_roles: ['usher'],
    webhook_url: null,
    webhook_secret_vault_name: null,
    is_active: true,
    created_at: '2026-12-14T00:00:00Z',
    updated_at: '2026-12-14T00:00:00Z',
  },
];

const SAMPLE_MEMBERS: AppAccessTargetMember[] = [
  {
    id: 'u1',
    full_name: 'Sample Member One',
    nickname: 'Sample One',
    email: 'sample1@example.com',
    member_id: 'MEM-001',
    role: 'Prayer Coach',
    avatar_object_key: null,
  },
  {
    id: 'u2',
    full_name: 'Sample Member Two',
    nickname: 'Sample Two',
    email: 'sample2@example.com',
    member_id: 'MEM-002',
    role: 'Prayer Coach',
    avatar_object_key: null,
  },
];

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
    renderWithQuery(<BulkSetAppAccessDialog isOpen={true} onClose={vi.fn()} onSuccess={vi.fn()} />);
    expect(await screen.findByText('No active connected apps')).toBeInTheDocument();
  });

  it('allows picking specific members and enabling access', async () => {
    vi.spyOn(api, 'fetchConnectedApps').mockResolvedValue(SAMPLE_APPS);
    vi.spyOn(api, 'searchActiveMembersForAppAccess').mockResolvedValue(SAMPLE_MEMBERS);
    const bulkSpy = vi.spyOn(api, 'bulkSetAppAccess').mockResolvedValue(2);
    const onClose = vi.fn();
    const onSuccess = vi.fn();

    renderWithQuery(
      <BulkSetAppAccessDialog isOpen={true} onClose={onClose} onSuccess={onSuccess} />,
    );

    await screen.findByText('Volunteer Portal');

    const searchInput = screen.getByRole('combobox', { name: /Search members/i });
    fireEvent.focus(searchInput);

    const firstOption = await screen.findByRole('option', { name: /Sample Member One/i });
    const secondOption = screen.getByRole('option', { name: /Sample Member Two/i });
    fireEvent.click(firstOption);
    fireEvent.click(secondOption);

    const submit = screen.getByRole('button', { name: /Enable for 2 Members/i });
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

  it('supports assigning by volunteer role and revoking access with initialAppSlug', async () => {
    vi.spyOn(api, 'fetchConnectedApps').mockResolvedValue(SAMPLE_APPS);
    vi.spyOn(api, 'fetchActiveMemberRoleCounts').mockResolvedValue([
      { role: 'Prayer Coach', count: 2 },
      { role: 'OIC', count: 1 },
    ]);
    vi.spyOn(api, 'fetchActiveMembersByRoles').mockResolvedValue(SAMPLE_MEMBERS);
    const bulkSpy = vi.spyOn(api, 'bulkSetAppAccess').mockResolvedValue(2);

    renderWithQuery(
      <BulkSetAppAccessDialog isOpen={true} initialAppSlug="checkin" onClose={vi.fn()} />,
    );

    await screen.findByText('Check-In App');

    fireEvent.click(screen.getByRole('button', { name: /By Role/i }));

    const prayerCoachBtn = await screen.findByRole('button', { name: /Prayer Coach/i });
    fireEvent.click(prayerCoachBtn);

    fireEvent.click(screen.getByRole('button', { name: /Revoke Access/i }));

    const submit = await screen.findByRole('button', { name: /Revoke for 2 Members/i });
    fireEvent.click(submit);

    await waitFor(() => {
      expect(bulkSpy).toHaveBeenCalledWith({
        appSlug: 'checkin',
        userIds: ['u1', 'u2'],
        enabled: false,
        roles: [],
      });
    });
  });

  it('displays error banner when bulk mutation fails', async () => {
    vi.spyOn(api, 'fetchConnectedApps').mockResolvedValue([SAMPLE_APPS[0]]);
    vi.spyOn(api, 'searchActiveMembersForAppAccess').mockResolvedValue([SAMPLE_MEMBERS[0]]);
    vi.spyOn(api, 'bulkSetAppAccess').mockRejectedValue(new Error('Forbidden'));

    renderWithQuery(<BulkSetAppAccessDialog isOpen={true} onClose={vi.fn()} />);

    await screen.findByText('Volunteer Portal');

    fireEvent.focus(screen.getByRole('combobox', { name: /Search members/i }));
    fireEvent.click(await screen.findByRole('option', { name: /Sample Member One/i }));

    fireEvent.click(screen.getByRole('button', { name: /Enable for 1 Member/i }));
    expect(await screen.findByText('Forbidden')).toBeInTheDocument();
  });
});
