import { waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderHookWithClient } from '@/__tests__/unit-test-utils';
import { useAdminAuthQuery } from '@/hooks/domain/auth/useAdminAuthQuery';

const { mockFetchAdminAuthState } = vi.hoisted(() => ({
  mockFetchAdminAuthState: vi.fn(),
}));

vi.mock('@/lib/domain/auth', async () => {
  const actual = await vi.importActual<typeof import('@/lib/domain/auth')>('@/lib/domain/auth');
  return {
    ...actual,
    fetchAdminAuthState: mockFetchAdminAuthState,
  };
});

describe('useAdminAuthQuery', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns admin auth state on success and evaluates permissions via can()', async () => {
    mockFetchAdminAuthState.mockResolvedValueOnce({
      isAuthenticated: true,
      session: { user: { id: 'auth-1' } },
      adminRole: 'admin',
      permissions: ['canReadAdminData', 'canWriteAdminData'],
    });

    const { result } = renderHookWithClient(() => useAdminAuthQuery());

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(result.current.data).toEqual({
      isAuthenticated: true,
      session: { user: { id: 'auth-1' } },
      adminRole: 'admin',
      permissions: ['canReadAdminData', 'canWriteAdminData'],
    });
    expect(result.current.can('canWriteAdminData')).toBe(true);
    expect(result.current.can('canManageAdminRoles')).toBe(false);
    expect(result.current.isKioskSession).toBe(false);
  });

  it('sets isKioskSession to true when adminRole is kiosk', async () => {
    mockFetchAdminAuthState.mockResolvedValueOnce({
      isAuthenticated: true,
      session: { user: { id: 'kiosk-1' } },
      adminRole: 'kiosk',
      permissions: ['canAccessAttendanceCheckIn'],
    });

    const { result } = renderHookWithClient(() => useAdminAuthQuery());

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(result.current.isKioskSession).toBe(true);
  });

  it('returns query error state when auth fetch fails', async () => {
    mockFetchAdminAuthState.mockRejectedValueOnce(new Error('auth failed'));

    const { result } = renderHookWithClient(() => useAdminAuthQuery());

    await waitFor(() => {
      expect(result.current.isError).toBe(true);
    });

    expect(result.current.error).toBeInstanceOf(Error);
  });

  it('does not fetch admin auth state when disabled', () => {
    const { result } = renderHookWithClient(() => useAdminAuthQuery(false));

    expect(result.current.fetchStatus).toBe('idle');
    expect(mockFetchAdminAuthState).not.toHaveBeenCalled();
  });
});
