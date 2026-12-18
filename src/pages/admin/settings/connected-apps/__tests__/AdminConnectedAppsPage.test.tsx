import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import * as authHooks from '@/hooks/domain/auth';
import * as utilsHooks from '@/hooks/utils';
import * as api from '@/lib/domain/connected-apps/api';
import type { ConnectedApp } from '@/lib/domain/connected-apps/types';

import { AdminConnectedAppsPage } from '../index';

const SAMPLE_APPS: ConnectedApp[] = [
  {
    slug: 'volunteer-portal',
    name: 'Volunteer Portal',
    description: 'Main volunteer companion',
    icon_url: 'https://app.example.com/logo.png',
    launch_url: 'https://app.example.com',
    redirect_urls: ['https://app.example.com/auth/welcome-hub/callback'],
    allowed_roles: ['operator'],
    webhook_url: 'https://app.example.com/webhooks',
    webhook_secret_vault_name: 'secret_portal',
    is_active: true,
    created_at: '2026-12-14T00:00:00Z',
    updated_at: '2026-12-14T00:00:00Z',
  },
];

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <AdminConnectedAppsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('AdminConnectedAppsPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(authHooks, 'useAdminAuthQuery').mockReturnValue({
      isLoading: false,
      data: {
        isAuthenticated: true,
        session: { user: { id: 'admin-1', email: 'admin@example.test' } },
        adminRole: 'super_admin',
        permissions: ['canManageAppAccess', 'canWriteAdminData', 'canReadAdminData'],
      },
      can: () => true,
    } as unknown as ReturnType<typeof authHooks.useAdminAuthQuery>);
    vi.spyOn(utilsHooks, 'useIsMobileViewport').mockReturnValue(false);
  });

  it('renders empty state and allows registering a new connected app', async () => {
    vi.spyOn(api, 'fetchConnectedApps').mockResolvedValue([]);
    const manageSpy = vi.spyOn(api, 'callManageConnectedApp').mockResolvedValue({
      success: true,
      app: SAMPLE_APPS[0],
    });

    renderPage();

    expect(await screen.findByText('No connected apps yet')).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: /Register App/i })[0]);

    fireEvent.change(screen.getByPlaceholderText('Volunteer Portal'), {
      target: { value: 'Volunteer Portal' },
    });
    fireEvent.change(screen.getByPlaceholderText('volunteer-portal'), {
      target: { value: 'volunteer-portal' },
    });
    fireEvent.change(screen.getByPlaceholderText('https://app.example.com'), {
      target: { value: 'https://app.example.com' },
    });

    const submitButtons = screen.getAllByRole('button', { name: /^Register App$/i });
    fireEvent.click(submitButtons[submitButtons.length - 1]);

    await waitFor(() => {
      expect(manageSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'create',
          slug: 'volunteer-portal',
          name: 'Volunteer Portal',
          launch_url: 'https://app.example.com',
        }),
      );
    });
  });

  it('renders apps table, reconcile tab bulk grant, and activity log tab', async () => {
    vi.spyOn(api, 'fetchConnectedApps').mockResolvedValue(SAMPLE_APPS);
    vi.spyOn(api, 'fetchConnectedAppKeys').mockResolvedValue([]);
    vi.spyOn(api, 'reconcileAppMembers').mockResolvedValue([
      {
        email: 'matched@example.test',
        status: 'matched',
        user_id: 'user-1',
        member_id: 'MEM-1',
        full_name: 'Sample Member',
        avatar_object_key: null,
        currently_enabled: false,
      },
      {
        email: 'missing@example.test',
        status: 'no_match',
        user_id: null,
        member_id: null,
        full_name: null,
        avatar_object_key: null,
        currently_enabled: false,
      },
    ]);
    const bulkSpy = vi.spyOn(api, 'bulkSetAppAccess').mockResolvedValue(1);
    vi.spyOn(api, 'fetchAppAccessEventsPage').mockResolvedValue({
      totalCount: 2,
      items: [
        {
          id: 'ev-1',
          app_slug: 'volunteer-portal',
          auth_user_id: '11111111-1111-4111-8111-111111111111',
          user_id: 'user-1',
          event: 'exchange',
          result: 'allowed',
          reason: null,
          request_id: 'req-1',
          metadata: {},
          created_at: '2026-12-14T00:00:00Z',
          member: {
            full_name: 'Sample Member',
            email: 'matched@example.test',
            member_id: 'MEM-1',
            avatar_object_key: null,
          },
        },
        {
          id: 'ev-2',
          app_slug: 'volunteer-portal',
          auth_user_id: '22222222-2222-4222-8222-222222222222',
          user_id: null,
          event: 'webhook_failed',
          result: 'failed',
          reason: 'not_granted',
          request_id: 'req-2',
          metadata: {},
          created_at: '2026-12-14T01:00:00Z',
          member: null,
        },
      ],
    });

    renderPage();

    expect(await screen.findByText('Volunteer Portal')).toBeInTheDocument();

    // Switch to Reconcile & Bulk Grant tab
    fireEvent.click(screen.getByRole('tab', { name: /Reconcile & Bulk Grant/i }));
    fireEvent.change(screen.getByPlaceholderText(/volunteer1@example\.com/i), {
      target: { value: 'matched@example.test\nmissing@example.test' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Check Against Welcome Hub/i }));

    expect(await screen.findByText('Sample Member')).toBeInTheDocument();
    expect(screen.getByText('No Match')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Enable Access for 1 Matched/i }));
    await waitFor(() => {
      expect(bulkSpy).toHaveBeenCalledWith({
        appSlug: 'volunteer-portal',
        userIds: ['user-1'],
        enabled: true,
      });
    });

    // Switch to Activity Log tab
    fireEvent.click(screen.getByRole('tab', { name: /Activity Log/i }));
    expect(await screen.findByText('Code Exchange')).toBeInTheDocument();
    expect(screen.getByText('Webhook Failed')).toBeInTheDocument();
  });

  it('renders mobile cards and supports editing an app and viewing mobile activity', async () => {
    vi.spyOn(utilsHooks, 'useIsMobileViewport').mockReturnValue(true);
    vi.spyOn(api, 'fetchConnectedApps').mockResolvedValue(SAMPLE_APPS);
    vi.spyOn(api, 'fetchConnectedAppKeys').mockResolvedValue([]);
    vi.spyOn(api, 'fetchAppAccessEventsPage').mockResolvedValue({
      totalCount: 3,
      items: [
        {
          id: 'ev-m1',
          app_slug: 'volunteer-portal',
          auth_user_id: '11111111-1111-4111-8111-111111111111',
          user_id: 'user-1',
          event: 'code_issued',
          result: 'issued',
          reason: null,
          request_id: 'req-m1',
          metadata: {},
          created_at: '2026-12-14T00:00:00Z',
          member: {
            full_name: 'Sample Member',
            email: 'matched@example.test',
            member_id: 'MEM-1',
            avatar_object_key: null,
          },
        },
        {
          id: 'ev-m2',
          app_slug: 'volunteer-portal',
          auth_user_id: '22222222-2222-4222-8222-222222222222',
          user_id: null,
          event: 'check',
          result: 'denied',
          reason: 'not_granted',
          request_id: 'req-m2',
          metadata: {},
          created_at: '2026-12-14T01:00:00Z',
          member: null,
        },
        {
          id: 'ev-m3',
          app_slug: 'volunteer-portal',
          auth_user_id: null,
          user_id: null,
          event: 'webhook_sent',
          result: 'delivered',
          reason: 'expired',
          request_id: 'req-m3',
          metadata: {},
          created_at: '2026-12-14T02:00:00Z',
          member: null,
        },
      ],
    });
    const manageSpy = vi.spyOn(api, 'callManageConnectedApp').mockResolvedValue({
      success: true,
      app: SAMPLE_APPS[0],
    });

    renderPage();

    expect(await screen.findByText('Volunteer Portal')).toBeInTheDocument();

    // Open Edit dialog and save
    fireEvent.click(screen.getByRole('button', { name: /Edit/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Save Changes/i }));
    await waitFor(() => {
      expect(manageSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'update',
          slug: 'volunteer-portal',
        }),
      );
    });

    // Open API Keys dialog
    fireEvent.click(screen.getByRole('button', { name: /API Keys/i }));
    expect(await screen.findByText(/API Keys — Volunteer Portal/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Close$/i }));

    // View Activity tab on mobile
    fireEvent.click(screen.getByRole('tab', { name: /Activity Log/i }));
    expect(await screen.findByText('Code Issued')).toBeInTheDocument();
    expect(screen.getByText('Access Check')).toBeInTheDocument();
    expect(screen.getByText('Webhook Sent')).toBeInTheDocument();

    // View Reconcile tab on mobile with inactive + ambiguous + matched rows
    vi.spyOn(api, 'reconcileAppMembers').mockResolvedValue([
      {
        email: 'inactive@example.com',
        status: 'inactive',
        user_id: 'user-2',
        member_id: 'MEM-2',
        full_name: 'Sample Inactive',
        avatar_object_key: null,
        currently_enabled: true,
      },
      {
        email: 'ambig@example.com',
        status: 'ambiguous',
        user_id: null,
        member_id: null,
        full_name: null,
        avatar_object_key: null,
        currently_enabled: false,
      },
    ]);
    fireEvent.click(screen.getByRole('tab', { name: /Reconcile & Bulk Grant/i }));
    // Empty submit clears results
    fireEvent.click(screen.getByRole('button', { name: /Check Against Welcome Hub/i }));
    fireEvent.change(screen.getByPlaceholderText(/volunteer1@example\.com/i), {
      target: { value: 'inactive@example.com, ambig@example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Check Against Welcome Hub/i }));
    expect(await screen.findByText('Inactive')).toBeInTheDocument();
    expect(screen.getByText('Ambiguous')).toBeInTheDocument();
  });

  it('handles desktop Edit/Keys buttons, empty Reconcile/Activity states, and form submit error', async () => {
    vi.spyOn(api, 'fetchConnectedApps').mockResolvedValue([
      {
        ...SAMPLE_APPS[0],
        is_active: false,
        webhook_url: null,
        webhook_secret_vault_name: null,
      },
    ]);
    vi.spyOn(api, 'fetchConnectedAppKeys').mockResolvedValue([]);
    vi.spyOn(api, 'fetchAppAccessEventsPage').mockResolvedValue({ items: [], totalCount: 0 });
    vi.spyOn(api, 'callManageConnectedApp').mockRejectedValue(new Error('Slug conflict'));

    renderPage();

    expect(await screen.findByText('Disabled')).toBeInTheDocument();

    // Open Edit from desktop table and trigger submit error
    fireEvent.click(screen.getByRole('button', { name: /^Edit$/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Save Changes/i }));
    expect(await screen.findByText('Slug conflict')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Cancel$/i }));

    // Open API Keys from desktop table
    fireEvent.click(screen.getByRole('button', { name: /API Keys/i }));
    expect(await screen.findByText(/API Keys — Volunteer Portal/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Close$/i }));

    // Switch to Activity Log empty state
    fireEvent.click(screen.getByRole('tab', { name: /Activity Log/i }));
    expect(await screen.findByText('No access activity yet')).toBeInTheDocument();
  });

  it('shows empty state in Reconcile tab when no apps are registered', async () => {
    vi.spyOn(api, 'fetchConnectedApps').mockResolvedValue([]);
    renderPage();
    expect(await screen.findByText('No connected apps yet')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /Reconcile & Bulk Grant/i }));
    expect(await screen.findByText('No connected apps registered')).toBeInTheDocument();
  });

  it('opens Manage Access dialog for active apps and hides it for disabled apps', async () => {
    vi.spyOn(api, 'fetchConnectedApps').mockResolvedValue([
      SAMPLE_APPS[0],
      {
        ...SAMPLE_APPS[0],
        slug: 'disabled-app',
        name: 'Disabled App',
        is_active: false,
      },
    ]);

    renderPage();

    expect(await screen.findByText('Volunteer Portal')).toBeInTheDocument();
    const manageButtons = screen.getAllByRole('button', { name: /Manage Access/i });
    expect(manageButtons).toHaveLength(1);

    fireEvent.click(manageButtons[0]);
    expect(await screen.findByText('Set Connected App Access')).toBeInTheDocument();
  });
});
