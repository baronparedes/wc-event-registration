import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ROUTE_PATHS } from '@/config/constants';

import { MemberSignInRequiredCard } from '../MemberSignInRequiredCard';

const { mockNavigate, mockLogoutMutateAsync, mockToast } = vi.hoisted(() => ({
  mockNavigate: vi.fn(),
  mockLogoutMutateAsync: vi.fn(),
  mockToast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => mockNavigate,
  useLocation: () => ({ pathname: '/forms/private-form/submit', search: '?ref=hub' }),
}));

vi.mock('@/hooks/domain/auth', () => ({
  useAdminLogoutMutation: () => ({
    mutateAsync: mockLogoutMutateAsync,
    isPending: false,
  }),
}));

vi.mock('sonner', () => ({
  toast: mockToast,
}));

describe('MemberSignInRequiredCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('redirects unauthenticated visitors to /login with current path as redirect param', () => {
    render(<MemberSignInRequiredCard entityLabel="form" authReason="unauthenticated" />);

    expect(screen.getByText('Member Sign-In Required')).toBeInTheDocument();
    expect(
      screen.getByText(/This form is only available to signed-in members/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Sign In/i }));

    expect(mockNavigate).toHaveBeenCalledWith(
      '/login?redirect=%2Fforms%2Fprivate-form%2Fsubmit%3Fref%3Dhub',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Go Home' }));
    expect(mockNavigate).toHaveBeenCalledWith(ROUTE_PATHS.home);
  });

  it('renders event copy when entityLabel is event', () => {
    render(<MemberSignInRequiredCard entityLabel="event" />);

    expect(
      screen.getByText(/This event is only available to signed-in members/i),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Sign In/i })).toBeInTheDocument();
  });

  it('renders kiosk restriction message without Sign In button', () => {
    render(<MemberSignInRequiredCard entityLabel="event" authReason="kiosk" />);

    expect(screen.getByText(/cannot be accessed from a kiosk session/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Sign In/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Go Home' })).toBeInTheDocument();
  });

  it('signs out non-member sessions and redirects to /login with return path', async () => {
    mockLogoutMutateAsync.mockResolvedValueOnce(undefined);

    render(<MemberSignInRequiredCard entityLabel="form" authReason="not_a_member" />);

    expect(screen.getByText('Verified Member Account Required')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Sign In/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Sign Out' }));

    await waitFor(() => {
      expect(mockLogoutMutateAsync).toHaveBeenCalled();
      expect(mockToast.success).toHaveBeenCalledWith(
        'Signed out. Please sign in with your member account.',
      );
      expect(mockNavigate).toHaveBeenCalledWith(
        '/login?redirect=%2Fforms%2Fprivate-form%2Fsubmit%3Fref%3Dhub',
        { replace: true },
      );
    });
  });

  it('shows error toast when Sign Out fails', async () => {
    mockLogoutMutateAsync.mockRejectedValueOnce(new Error('Logout failed'));

    render(<MemberSignInRequiredCard entityLabel="form" authReason="not_a_member" />);

    fireEvent.click(screen.getByRole('button', { name: 'Sign Out' }));

    await waitFor(() => {
      expect(mockToast.error).toHaveBeenCalledWith('Failed to sign out. Please try again.');
    });
  });
});
