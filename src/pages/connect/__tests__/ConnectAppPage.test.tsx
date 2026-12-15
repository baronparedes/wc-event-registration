import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import * as authHooks from '@/hooks/domain/auth';
import * as memberHooks from '@/hooks/domain/members';
import * as connectedAppsApi from '@/lib/domain/connected-apps/api';

import { ConnectAppPage } from '../index';

function renderConnectRoute(initialEntry: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/connect/:appSlug" element={<ConnectAppPage />} />
          <Route path="/login" element={<div>Login Page</div>} />
          <Route path="/" element={<div>Home Page</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('ConnectAppPage', () => {
  it('shows invalid link alert when redirect_uri is missing', () => {
    vi.spyOn(memberHooks, 'useCurrentProfileQuery').mockReturnValue({
      data: null,
      isLoading: false,
    } as unknown as ReturnType<typeof memberHooks.useCurrentProfileQuery>);
    vi.spyOn(authHooks, 'useAdminAuthQuery').mockReturnValue({
      isLoading: false,
      data: { isAuthenticated: true, session: null, adminRole: null, permissions: [] },
      can: () => false,
    } as unknown as ReturnType<typeof authHooks.useAdminAuthQuery>);

    renderConnectRoute('/connect/miner-companion');
    expect(screen.getByText('Invalid sign-in link')).toBeInTheDocument();
  });

  it('renders first-time consent screen when signed in and inspect succeeds', async () => {
    vi.spyOn(memberHooks, 'useCurrentProfileQuery').mockReturnValue({
      data: { full_name: 'Sample Volunteer', avatar_object_key: null },
      isLoading: false,
    } as unknown as ReturnType<typeof memberHooks.useCurrentProfileQuery>);
    vi.spyOn(authHooks, 'useAdminAuthQuery').mockReturnValue({
      isLoading: false,
      data: {
        isAuthenticated: true,
        session: { user: { id: 'auth-1', email: 'volunteer@example.test' } },
        adminRole: null,
        permissions: [],
      },
      can: () => false,
    } as unknown as ReturnType<typeof authHooks.useAdminAuthQuery>);

    vi.spyOn(connectedAppsApi, 'callIssueAppAuthCode').mockResolvedValue({
      success: true,
      version: 'v1',
      app: {
        slug: 'miner-companion',
        name: 'Miner Companion',
        description: 'Volunteer mining portal',
        icon_url: null,
      },
      already_linked: false,
    });

    renderConnectRoute(
      '/connect/miner-companion?redirect_uri=http%3A%2F%2Flocalhost%3A4318%2Fauth%2Fwelcome-hub%2Fcallback&state=abc',
    );

    expect(await screen.findByText('Sign in to Miner Companion')).toBeInTheDocument();
    expect(screen.getByText('volunteer@example.test')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Continue to Miner Companion/i }),
    ).toBeInTheDocument();
  });
});
