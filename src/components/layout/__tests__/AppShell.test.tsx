import { faker } from '@faker-js/faker';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ROUTE_PATHS, TOAST_MESSAGES } from '@/config/constants';

import { AppShell } from '../AppShell';

const {
  mockUseAdminAuthQuery,
  mockUseCurrentProfileQuery,
  mockUseMemberAvatarQuery,
  mockMutateAsync,
  mockToastSuccess,
  mockToastError,
} = vi.hoisted(() => ({
  mockUseAdminAuthQuery: vi.fn(),
  mockUseCurrentProfileQuery: vi.fn(),
  mockUseMemberAvatarQuery: vi.fn(),
  mockMutateAsync: vi.fn(),
  mockToastSuccess: vi.fn(),
  mockToastError: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: {
    success: mockToastSuccess,
    error: mockToastError,
  },
}));

vi.mock('@/hooks/domain/auth', () => ({
  useAdminAuthQuery: () => mockUseAdminAuthQuery(),
  useAdminLogoutMutation: () => ({ mutateAsync: mockMutateAsync }),
}));

vi.mock('@/hooks/domain/members', () => ({
  useCurrentProfileQuery: () => mockUseCurrentProfileQuery(),
  useMemberAvatarQuery: (...args: unknown[]) => mockUseMemberAvatarQuery(...args),
}));

vi.mock('@/hooks/domain/notifications', () => ({
  useNotificationsQuery: () => ({ data: [] }),
  useMarkNotificationReadMutation: () => ({ mutate: vi.fn() }),
  useMarkAllNotificationsReadMutation: () => ({ mutate: vi.fn() }),
  usePushSubscription: () => ({
    isSupported: false,
    isSubscribed: false,
    isLoading: false,
    subscribe: vi.fn(),
    subscribeAsync: vi.fn(),
  }),
}));

vi.mock('../AppDrawerNavigation', () => ({
  AppDrawerNavigation: (props: {
    isOpen: boolean;
    onClose: () => void;
    isAuthenticated: boolean;
    adminRole?: 'admin' | 'super_admin' | 'slod' | 'kiosk' | null;
    currentUserLabel?: string | null;
    onLogout: () => Promise<void>;
  }) =>
    props.isOpen ? (
      <div>
        {props.currentUserLabel && (
          <p>
            Signed in as {props.currentUserLabel}
            {props.adminRole ? ` (${props.adminRole})` : ''}
          </p>
        )}
        {props.isAuthenticated ? (
          <>
            <a href={ROUTE_PATHS.adminEvents}>Manage Events</a>
            <a href={ROUTE_PATHS.adminMembers}>Manage Members</a>
            <button
              onClick={() => {
                void props.onLogout();
              }}
              type="button"
            >
              Sign Out
            </button>
          </>
        ) : (
          <>
            <a href={ROUTE_PATHS.login}>Sign In</a>
            <button onClick={props.onClose} type="button">
              Close
            </button>
          </>
        )}
      </div>
    ) : null,
}));

function renderShell(initialPath = '/', existingClient?: QueryClient) {
  const queryClient =
    existingClient ??
    new QueryClient({
      defaultOptions: {
        queries: { retry: false },
      },
    });

  return {
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[initialPath]}>
          <Routes>
            <Route path="*" element={<AppShell />}>
              <Route path="*" element={<div>Outlet Content</div>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  };
}

function dispatchWindowTouch(
  type: 'touchstart' | 'touchmove' | 'touchend',
  touches: Array<{ clientX: number; clientY: number }>,
) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'touches', { configurable: true, value: touches });
  window.dispatchEvent(event);
}

describe('AppShell', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockMutateAsync.mockResolvedValue(undefined);
    mockUseCurrentProfileQuery.mockReturnValue({ data: null });
    mockUseMemberAvatarQuery.mockReturnValue({ data: null });
  });

  afterEach(() => {
    Object.defineProperty(window.navigator, 'standalone', {
      configurable: true,
      value: undefined,
    });
  });

  it('renders sign in navigation for unauthenticated users', () => {
    mockUseAdminAuthQuery.mockReturnValue({ data: { isAuthenticated: false } });

    renderShell('/');

    fireEvent.click(screen.getByRole('button', { name: 'Open app navigation drawer' }));

    const signInLink = screen.getByRole('link', { name: 'Sign In' });
    expect(signInLink).toHaveAttribute('href', ROUTE_PATHS.login);
    expect(screen.queryByRole('button', { name: 'Sign Out' })).not.toBeInTheDocument();
  });

  it('renders admin links and user badge for authenticated users', () => {
    mockUseAdminAuthQuery.mockReturnValue({
      data: {
        isAuthenticated: true,
        adminRole: 'admin',
        session: { user: { email: 'admin@example.com' } },
      },
    });
    const fullName = faker.person.fullName();
    mockUseCurrentProfileQuery.mockReturnValue({
      data: {
        id: 'user-1',
        full_name: fullName,
        avatar_object_key: 'avatars/member.jpg',
      },
    });

    renderShell('/admin/events');

    expect(screen.getByText(fullName)).toBeInTheDocument();
    expect(screen.getByText('(admin)')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Open app navigation drawer' }));

    expect(screen.getByRole('link', { name: 'Manage Events' })).toHaveAttribute(
      'href',
      ROUTE_PATHS.adminEvents,
    );
    expect(screen.getByRole('link', { name: 'Manage Members' })).toHaveAttribute(
      'href',
      ROUTE_PATHS.adminMembers,
    );
    expect(screen.getByRole('button', { name: 'Sign Out' })).toBeInTheDocument();
  });

  it('uses minimized shell chrome on kiosk registration routes', () => {
    mockUseAdminAuthQuery.mockReturnValue({ data: { isAuthenticated: false } });

    renderShell('/events/sample-event/register');

    expect(screen.queryByText('Welcome Hub')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Open app navigation drawer' }));

    expect(screen.getByRole('link', { name: 'Sign In' })).toHaveAttribute(
      'href',
      ROUTE_PATHS.login,
    );
  });

  it('handles successful sign out', async () => {
    mockUseAdminAuthQuery.mockReturnValue({ data: { isAuthenticated: true } });

    renderShell('/');

    fireEvent.click(screen.getByRole('button', { name: 'Open app navigation drawer' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sign Out' }));

    await waitFor(() => {
      expect(mockMutateAsync).toHaveBeenCalledTimes(1);
      expect(mockToastSuccess).toHaveBeenCalledWith(TOAST_MESSAGES.adminSignOutSuccess);
    });
  });

  it('handles failed sign out', async () => {
    mockUseAdminAuthQuery.mockReturnValue({ data: { isAuthenticated: true } });
    mockMutateAsync.mockRejectedValue(new Error('logout failed'));

    renderShell('/');

    fireEvent.click(screen.getByRole('button', { name: 'Open app navigation drawer' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sign Out' }));

    await waitFor(() => {
      expect(mockToastError).toHaveBeenCalledWith('logout failed');
    });
  });

  it('uses fallback sign-out error message for non-Error failures', async () => {
    mockUseAdminAuthQuery.mockReturnValue({ data: { isAuthenticated: true } });
    mockMutateAsync.mockRejectedValue('unknown');

    renderShell('/');

    fireEvent.click(screen.getByRole('button', { name: 'Open app navigation drawer' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sign Out' }));

    await waitFor(() => {
      expect(mockToastError).toHaveBeenCalledWith(TOAST_MESSAGES.adminSignOutFailure);
    });
  });

  it('refetches active queries on pull-to-refresh in standalone mobile PWA mode', () => {
    mockUseAdminAuthQuery.mockReturnValue({ data: { isAuthenticated: false } });
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 });
    Object.defineProperty(window.navigator, 'standalone', { configurable: true, value: true });

    const { queryClient } = renderShell('/');
    const refetchSpy = vi.spyOn(queryClient, 'refetchQueries').mockResolvedValue();

    act(() => {
      dispatchWindowTouch('touchstart', [{ clientX: 120, clientY: 100 }]);
      dispatchWindowTouch('touchmove', [{ clientX: 120, clientY: 260 }]);
      dispatchWindowTouch('touchend', []);
    });

    expect(refetchSpy).toHaveBeenCalledWith({ type: 'active' });
  });

  it('does not trigger pull-to-refresh in regular non-standalone browser mode', () => {
    mockUseAdminAuthQuery.mockReturnValue({ data: { isAuthenticated: false } });
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 });
    Object.defineProperty(window.navigator, 'standalone', { configurable: true, value: false });

    const { queryClient } = renderShell('/');
    const refetchSpy = vi.spyOn(queryClient, 'refetchQueries').mockResolvedValue();

    act(() => {
      dispatchWindowTouch('touchstart', [{ clientX: 120, clientY: 100 }]);
      dispatchWindowTouch('touchmove', [{ clientX: 120, clientY: 260 }]);
      dispatchWindowTouch('touchend', []);
    });

    expect(refetchSpy).not.toHaveBeenCalled();
  });
});
