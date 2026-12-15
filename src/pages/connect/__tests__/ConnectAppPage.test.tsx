import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import * as authHooks from '@/hooks/domain/auth';
import * as memberHooks from '@/hooks/domain/members';
import * as connectedAppsApi from '@/lib/domain/connected-apps/api';
import { supabase } from '@/lib/infrastructure';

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
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(memberHooks, 'useCurrentProfileQuery').mockReturnValue({
      data: { full_name: 'Sample Volunteer', avatar_object_key: null },
      isLoading: false,
    } as unknown as ReturnType<typeof memberHooks.useCurrentProfileQuery>);
  });

  it('shows invalid link alert when redirect_uri is missing and navigates home', () => {
    vi.spyOn(authHooks, 'useAdminAuthQuery').mockReturnValue({
      isLoading: false,
      data: { isAuthenticated: true, session: null, adminRole: null, permissions: [] },
      can: () => false,
    } as unknown as ReturnType<typeof authHooks.useAdminAuthQuery>);

    renderConnectRoute('/connect/volunteer-portal');
    expect(screen.getByText('Invalid sign-in link')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Go to Welcome Hub/i }));
    expect(screen.getByText('Home Page')).toBeInTheDocument();
  });

  it('shows loading state and redirects unauthenticated users to /login', () => {
    vi.spyOn(authHooks, 'useAdminAuthQuery').mockReturnValue({
      isLoading: true,
      data: undefined,
      can: () => false,
    } as unknown as ReturnType<typeof authHooks.useAdminAuthQuery>);

    const { unmount } = renderConnectRoute(
      '/connect/volunteer-portal?redirect_uri=http%3A%2F%2Flocalhost%3A4318%2Fcb',
    );
    expect(screen.getByText(/Checking your Welcome Hub session/i)).toBeInTheDocument();
    unmount();

    vi.spyOn(authHooks, 'useAdminAuthQuery').mockReturnValue({
      isLoading: false,
      data: { isAuthenticated: false, session: null, adminRole: null, permissions: [] },
      can: () => false,
    } as unknown as ReturnType<typeof authHooks.useAdminAuthQuery>);

    renderConnectRoute('/connect/volunteer-portal?redirect_uri=http%3A%2F%2Flocalhost%3A4318%2Fcb');
    expect(screen.getByText('Login Page')).toBeInTheDocument();
  });

  it('shows error card when inspect fails and navigates home', async () => {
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
    vi.spyOn(connectedAppsApi, 'callIssueAppAuthCode').mockRejectedValue(
      new Error('Redirect URI is not registered'),
    );

    renderConnectRoute('/connect/volunteer-portal?redirect_uri=https%3A%2F%2Fevil.example%2Fcb');
    expect(await screen.findByText("This link isn't valid")).toBeInTheDocument();
    expect(screen.getByText('Redirect URI is not registered')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Return to Welcome Hub/i }));
    expect(screen.getByText('Home Page')).toBeInTheDocument();
  });

  it('renders first-time consent screen, handles Continue, and supports Use another account', async () => {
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

    const callSpy = vi
      .spyOn(connectedAppsApi, 'callIssueAppAuthCode')
      .mockResolvedValueOnce({
        success: true,
        version: 'v1',
        app: {
          slug: 'volunteer-portal',
          name: 'Volunteer Portal',
          description: 'Portal description',
          icon_url: null,
        },
        already_linked: false,
      })
      .mockResolvedValueOnce({
        success: true,
        version: 'v1',
        code: undefined,
      });

    const signOutSpy = vi.spyOn(supabase.auth, 'signOut').mockResolvedValue({ error: null });

    renderConnectRoute(
      '/connect/volunteer-portal?redirect_uri=http%3A%2F%2Flocalhost%3A4318%2Fcb&state=xyz',
    );

    expect(await screen.findByText('Sign in to Volunteer Portal')).toBeInTheDocument();
    expect(screen.getByText('Sample Volunteer')).toBeInTheDocument();

    // Clicking Continue when no code returned displays error banner
    fireEvent.click(screen.getByRole('button', { name: /Continue to Volunteer Portal/i }));
    expect(await screen.findByText(/Unable to issue a sign-in code/i)).toBeInTheDocument();
    expect(callSpy).toHaveBeenCalledTimes(2);

    // Clicking Use another account signs out and navigates to /login
    fireEvent.click(screen.getByRole('button', { name: /Use another account/i }));
    await waitFor(() => {
      expect(signOutSpy).toHaveBeenCalled();
      expect(screen.getByText('Login Page')).toBeInTheDocument();
    });
  });

  it('auto-redirects silently when connect returns a passthrough code', async () => {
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
        slug: 'volunteer-portal',
        name: 'Volunteer Portal',
        description: '',
        icon_url: null,
      },
      already_linked: true,
      code: 'one-time-code-123',
      expires_in_seconds: 60,
    });

    const assignSpy = vi.fn();
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...window.location, assign: assignSpy },
    });

    renderConnectRoute(
      '/connect/volunteer-portal?redirect_uri=http%3A%2F%2Flocalhost%3A4318%2Fcb&state=abc',
    );

    await waitFor(() => {
      expect(assignSpy).toHaveBeenCalledWith(
        'http://localhost:4318/cb?code=one-time-code-123&state=abc',
      );
    });
  });

  it('uses inspect action when prompt=consent and surfaces Continue errors', async () => {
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

    const callSpy = vi
      .spyOn(connectedAppsApi, 'callIssueAppAuthCode')
      .mockResolvedValueOnce({
        success: true,
        version: 'v1',
        app: {
          slug: 'volunteer-portal',
          name: 'Volunteer Portal',
          description: 'Portal description',
          icon_url: null,
        },
      })
      .mockRejectedValueOnce(new Error('App access revoked'));

    renderConnectRoute(
      '/connect/volunteer-portal?redirect_uri=http%3A%2F%2Flocalhost%3A4318%2Fcb&prompt=consent',
    );

    expect(await screen.findByText('Sign in to Volunteer Portal')).toBeInTheDocument();
    expect(callSpy).toHaveBeenCalledWith(expect.objectContaining({ action: 'inspect' }));

    fireEvent.click(screen.getByRole('button', { name: /Continue to Volunteer Portal/i }));
    expect(await screen.findByText('App access revoked')).toBeInTheDocument();
  });
});
