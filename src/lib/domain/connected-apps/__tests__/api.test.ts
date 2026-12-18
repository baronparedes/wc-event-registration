import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  buildConnectedAppLaunchUrl,
  bulkSetAppAccess,
  fetchActiveMemberRoleCounts,
  fetchActiveMembersByRoles,
  fetchAppAccessEventsPage,
  fetchConnectedAppKeys,
  fetchConnectedApps,
  fetchMemberAppAccess,
  fetchMyConnectedApps,
  reconcileAppMembers,
  searchActiveMembersForAppAccess,
  upsertMemberAppAccess,
} from '../api';

const { mockFrom, mockRpc } = vi.hoisted(() => ({
  mockFrom: vi.fn(),
  mockRpc: vi.fn(),
}));

vi.mock('@/lib/infrastructure', () => ({
  createEdgeFunctionCaller: () => vi.fn(),
  supabase: {
    from: (...args: unknown[]) => mockFrom(...args),
    rpc: (...args: unknown[]) => mockRpc(...args),
  },
}));

describe('connected-apps api', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('buildConnectedAppLaunchUrl appends ?sso=welcome-hub and handles invalid/empty values', () => {
    expect(buildConnectedAppLaunchUrl(null)).toBeNull();
    expect(buildConnectedAppLaunchUrl('   ')).toBeNull();
    expect(buildConnectedAppLaunchUrl('https://app.example.com')).toBe(
      'https://app.example.com/?sso=welcome-hub',
    );
    expect(buildConnectedAppLaunchUrl('https://app.example.com/home?foo=1')).toBe(
      'https://app.example.com/home?foo=1&sso=welcome-hub',
    );
    expect(buildConnectedAppLaunchUrl('not-a-url')).toBe('not-a-url');
  });

  it('fetchConnectedApps returns rows and throws on error', async () => {
    const order = vi.fn().mockResolvedValueOnce({ data: [{ slug: 'app-1' }], error: null });
    mockFrom.mockReturnValue({ select: vi.fn().mockReturnValue({ order }) });

    expect(await fetchConnectedApps()).toEqual([{ slug: 'app-1' }]);

    order.mockResolvedValueOnce({ data: null, error: { message: 'boom' } });
    await expect(fetchConnectedApps()).rejects.toThrow('Failed to fetch connected apps: boom');
  });

  it('fetchConnectedAppKeys filters by app_slug and throws on error', async () => {
    const order = vi.fn().mockResolvedValueOnce({ data: [{ id: 'k1' }], error: null });
    const eq = vi.fn().mockReturnValue({ order });
    mockFrom.mockReturnValue({ select: vi.fn().mockReturnValue({ eq }) });

    expect(await fetchConnectedAppKeys('app-1')).toEqual([{ id: 'k1' }]);
    expect(eq).toHaveBeenCalledWith('app_slug', 'app-1');

    order.mockResolvedValueOnce({ data: null, error: { message: 'key err' } });
    await expect(fetchConnectedAppKeys('app-1')).rejects.toThrow(
      'Failed to fetch API keys: key err',
    );
  });

  it('fetchAppAccessEventsPage supports all and filtered app slugs with pagination', async () => {
    const eq = vi.fn().mockResolvedValue({ data: [{ id: 'ev2' }], count: 12, error: null });
    const range = vi.fn().mockReturnValue({
      eq,
      then: (resolve: (val: unknown) => void) =>
        resolve({ data: [{ id: 'ev1' }], count: null, error: null }),
    });
    mockFrom.mockReturnValue({
      select: vi.fn().mockReturnValue({ order: vi.fn().mockReturnValue({ range }) }),
    });

    expect(await fetchAppAccessEventsPage({ appSlug: 'all', offset: 0, pageSize: 25 })).toEqual({
      items: [{ id: 'ev1' }],
      totalCount: 1,
    });
    expect(range).toHaveBeenCalledWith(0, 24);

    expect(await fetchAppAccessEventsPage({ appSlug: 'app-1', offset: 25, pageSize: 25 })).toEqual({
      items: [{ id: 'ev2' }],
      totalCount: 12,
    });
    expect(range).toHaveBeenCalledWith(25, 49);
    expect(eq).toHaveBeenCalledWith('app_slug', 'app-1');

    eq.mockResolvedValueOnce({ data: null, count: null, error: { message: 'ev err' } });
    await expect(fetchAppAccessEventsPage({ appSlug: 'app-1' })).rejects.toThrow(
      'Failed to fetch app access activity: ev err',
    );
  });

  it('fetchMemberAppAccess and upsertMemberAppAccess handle success and error', async () => {
    mockRpc.mockResolvedValueOnce({ data: [{ app_slug: 'app-1' }], error: null });
    expect(await fetchMemberAppAccess('u1')).toEqual([{ app_slug: 'app-1' }]);

    mockRpc.mockResolvedValueOnce({ data: null, error: { message: 'rpc fail' } });
    await expect(fetchMemberAppAccess('u1')).rejects.toThrow(
      'Failed to fetch member connected apps: rpc fail',
    );

    const upsert = vi.fn().mockResolvedValueOnce({ error: null });
    mockFrom.mockReturnValue({ upsert });
    await upsertMemberAppAccess({
      userId: 'u1',
      appSlug: 'app-1',
      enabled: true,
      roles: ['operator'],
      expiresAt: null,
      updatedBy: 'admin-1',
    });
    expect(upsert).toHaveBeenCalled();

    upsert.mockResolvedValueOnce({ error: { message: 'upsert fail' } });
    await expect(
      upsertMemberAppAccess({
        userId: 'u1',
        appSlug: 'app-1',
        enabled: false,
        roles: [],
        expiresAt: null,
      }),
    ).rejects.toThrow('Failed to update member app access: upsert fail');
  });

  it('bulkSetAppAccess, reconcileAppMembers, and fetchMyConnectedApps handle success and error', async () => {
    mockRpc.mockResolvedValueOnce({ data: 3, error: null });
    expect(await bulkSetAppAccess({ appSlug: 'app-1', userIds: ['u1'], enabled: true })).toBe(3);

    mockRpc.mockResolvedValueOnce({ data: null, error: { message: 'bulk fail' } });
    await expect(
      bulkSetAppAccess({ appSlug: 'app-1', userIds: ['u1'], enabled: true }),
    ).rejects.toThrow('Failed to bulk update app access: bulk fail');

    mockRpc.mockResolvedValueOnce({
      data: [{ email: 'a@example.com', status: 'matched' }],
      error: null,
    });
    expect(await reconcileAppMembers('app-1', ['a@example.com'])).toEqual([
      { email: 'a@example.com', status: 'matched' },
    ]);

    mockRpc.mockResolvedValueOnce({ data: null, error: { message: 'rec fail' } });
    await expect(reconcileAppMembers('app-1', ['a@example.com'])).rejects.toThrow(
      'Failed to reconcile member emails: rec fail',
    );

    mockRpc.mockResolvedValueOnce({ data: [{ slug: 'app-1' }], error: null });
    expect(await fetchMyConnectedApps()).toEqual([{ slug: 'app-1' }]);

    mockRpc.mockResolvedValueOnce({ data: null, error: { message: 'mine fail' } });
    await expect(fetchMyConnectedApps()).rejects.toThrow(
      'Failed to fetch your connected apps: mine fail',
    );
  });

  it('searchActiveMembersForAppAccess supports unfiltered, filtered, and error cases', async () => {
    const or = vi.fn().mockResolvedValueOnce({ data: [{ id: 'u2' }], error: null });
    const limit = vi.fn().mockReturnValue({
      or,
      then: (resolve: (val: unknown) => void) => resolve({ data: [{ id: 'u1' }], error: null }),
    });
    const order = vi.fn().mockReturnValue({ limit });
    const eq = vi.fn().mockReturnValue({ order });
    mockFrom.mockReturnValue({ select: vi.fn().mockReturnValue({ eq }) });

    expect(await searchActiveMembersForAppAccess('   ', 10)).toEqual([{ id: 'u1' }]);
    expect(eq).toHaveBeenCalledWith('is_active', true);
    expect(limit).toHaveBeenCalledWith(10);

    expect(await searchActiveMembersForAppAccess('sample_100%', 15)).toEqual([{ id: 'u2' }]);
    expect(or).toHaveBeenCalledWith(
      'full_name.ilike.%sample\\_100\\%%,nickname.ilike.%sample\\_100\\%%,email.ilike.%sample\\_100\\%%,member_id.ilike.%sample\\_100\\%%',
    );

    or.mockResolvedValueOnce({ data: null, error: { message: 'search fail' } });
    await expect(searchActiveMembersForAppAccess('sample')).rejects.toThrow(
      'Failed to search active members: search fail',
    );
  });

  it('fetchActiveMemberRoleCounts aggregates active roles and throws on error', async () => {
    const neq = vi.fn().mockResolvedValueOnce({
      data: [
        { role: 'Prayer Coach' },
        { role: ' OIC ' },
        { role: 'Prayer Coach' },
        { role: '' },
        { role: null },
      ],
      error: null,
    });
    const not = vi.fn().mockReturnValue({ neq });
    const eq = vi.fn().mockReturnValue({ not });
    mockFrom.mockReturnValue({ select: vi.fn().mockReturnValue({ eq }) });

    expect(await fetchActiveMemberRoleCounts()).toEqual([
      { role: 'OIC', count: 1 },
      { role: 'Prayer Coach', count: 2 },
    ]);

    neq.mockResolvedValueOnce({ data: null, error: { message: 'roles fail' } });
    await expect(fetchActiveMemberRoleCounts()).rejects.toThrow(
      'Failed to fetch member roles: roles fail',
    );
  });

  it('fetchActiveMembersByRoles short-circuits on empty roles, queries roles, and throws on error', async () => {
    expect(await fetchActiveMembersByRoles([])).toEqual([]);
    expect(mockFrom).not.toHaveBeenCalled();

    const order = vi.fn().mockResolvedValueOnce({ data: [{ id: 'u1' }], error: null });
    const inFn = vi.fn().mockReturnValue({ order });
    const eq = vi.fn().mockReturnValue({ in: inFn });
    mockFrom.mockReturnValue({ select: vi.fn().mockReturnValue({ eq }) });

    expect(await fetchActiveMembersByRoles(['Prayer Coach'])).toEqual([{ id: 'u1' }]);
    expect(inFn).toHaveBeenCalledWith('role', ['Prayer Coach']);

    order.mockResolvedValueOnce({ data: null, error: { message: 'by role fail' } });
    await expect(fetchActiveMembersByRoles(['Prayer Coach'])).rejects.toThrow(
      'Failed to fetch members by role: by role fail',
    );
  });
});
