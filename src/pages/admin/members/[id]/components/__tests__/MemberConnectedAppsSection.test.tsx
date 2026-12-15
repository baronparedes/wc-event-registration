import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import * as authHooks from '@/hooks/domain/auth';
import * as api from '@/lib/domain/connected-apps/api';

import { MemberConnectedAppsSection } from '../MemberConnectedAppsSection';

function renderWithQuery(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>);
}

describe('MemberConnectedAppsSection', () => {
  it('returns null when user lacks canManageAppAccess', () => {
    vi.spyOn(authHooks, 'useAdminAuthQuery').mockReturnValue({
      data: { isAuthenticated: true, session: null, adminRole: 'slod', permissions: [] },
      can: () => false,
    } as unknown as ReturnType<typeof authHooks.useAdminAuthQuery>);

    const { container } = renderWithQuery(<MemberConnectedAppsSection memberId="member-1" />);
    expect(container.firstChild).toBeNull();
  });

  it('allows setting expiry and enabling access, and disables fields when enabled', async () => {
    vi.spyOn(authHooks, 'useAdminAuthQuery').mockReturnValue({
      data: {
        isAuthenticated: true,
        session: { user: { id: 'admin-auth-1' } },
        adminRole: 'admin',
        permissions: ['canManageAppAccess'],
      },
      can: (perm: string) => perm === 'canManageAppAccess',
    } as unknown as ReturnType<typeof authHooks.useAdminAuthQuery>);

    vi.spyOn(api, 'fetchMemberAppAccess').mockResolvedValue([
      {
        app_slug: 'portal',
        app_name: 'Volunteer Portal',
        app_description: 'Portal description',
        app_is_active: true,
        allowed_roles: ['operator', 'lead'],
        grant_id: null,
        enabled: false,
        roles: [],
        expires_at: null,
        updated_by: null,
        updated_at: null,
      },
      {
        app_slug: 'active-app',
        app_name: 'Active App',
        app_description: '',
        app_is_active: true,
        allowed_roles: ['operator'],
        grant_id: 'grant-1',
        enabled: true,
        roles: ['operator'],
        expires_at: '2026-12-31T23:59:59Z',
        updated_by: 'admin-auth-1',
        updated_at: '2026-12-14T00:00:00Z',
      },
    ]);

    const upsertSpy = vi.spyOn(api, 'upsertMemberAppAccess').mockResolvedValue(undefined);

    renderWithQuery(<MemberConnectedAppsSection memberId="member-1" />);

    expect(await screen.findByText('Volunteer Portal')).toBeInTheDocument();
    expect(screen.getByText('Active App')).toBeInTheDocument();

    // Active app expiry input is disabled
    const activeExpiry = document.getElementById('expiry-active-app') as HTMLInputElement;
    expect(activeExpiry).toBeDisabled();

    // Disabled app expiry input is editable before enabling
    const portalExpiry = document.getElementById('expiry-portal') as HTMLInputElement;
    expect(portalExpiry).not.toBeDisabled();
    fireEvent.change(portalExpiry, { target: { value: '2027-01-15' } });

    fireEvent.click(screen.getByRole('button', { name: 'Enable Access' }));

    await waitFor(() => {
      expect(upsertSpy).toHaveBeenCalledWith({
        userId: 'member-1',
        appSlug: 'portal',
        enabled: true,
        roles: ['operator'],
        expiresAt: '2027-01-15T23:59:59.000Z',
        updatedBy: 'admin-auth-1',
      });
    });

    fireEvent.click(screen.getByRole('button', { name: 'Revoke Access' }));

    await waitFor(() => {
      expect(upsertSpy).toHaveBeenCalledWith({
        userId: 'member-1',
        appSlug: 'active-app',
        enabled: false,
        roles: [],
        expiresAt: null,
        updatedBy: 'admin-auth-1',
      });
    });
  });
});
