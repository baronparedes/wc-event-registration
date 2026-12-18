import type { ReactNode } from 'react';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import * as api from '@/lib/domain/connected-apps/api';

import {
  useActiveMemberRoleCountsQuery,
  useActiveMembersByRolesQuery,
  useAppAccessEventsQuery,
  useAppAccessMemberSearchQuery,
  useBulkSetAppAccessMutation,
  useConnectedAppKeysQuery,
  useConnectedAppsQuery,
  useIssueAppAuthCodeMutation,
  useManageConnectedAppMutation,
  useMemberAppAccessQuery,
  useMyConnectedAppsQuery,
  useReconcileAppMembersMutation,
  useUpsertMemberAppAccessMutation,
} from '../index';

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

describe('connected-apps hooks', () => {
  it('executes query hooks', async () => {
    vi.spyOn(api, 'fetchConnectedApps').mockResolvedValue([]);
    vi.spyOn(api, 'fetchConnectedAppKeys').mockResolvedValue([]);
    vi.spyOn(api, 'fetchAppAccessEventsPage')
      .mockResolvedValueOnce({ items: [{ id: 'ev-1' } as never], totalCount: 2 })
      .mockResolvedValueOnce({ items: [{ id: 'ev-2' } as never], totalCount: 2 });
    vi.spyOn(api, 'fetchMemberAppAccess').mockResolvedValue([]);
    vi.spyOn(api, 'fetchMyConnectedApps').mockResolvedValue([]);
    vi.spyOn(api, 'searchActiveMembersForAppAccess').mockResolvedValue([]);
    vi.spyOn(api, 'fetchActiveMemberRoleCounts').mockResolvedValue([
      { role: 'Prayer Coach', count: 3 },
    ]);
    const byRolesSpy = vi.spyOn(api, 'fetchActiveMembersByRoles').mockResolvedValue([]);

    const wrapper = createWrapper();
    const apps = renderHook(() => useConnectedAppsQuery(), { wrapper });
    const keys = renderHook(() => useConnectedAppKeysQuery('app-1'), { wrapper });
    const events = renderHook(() => useAppAccessEventsQuery('app-1'), { wrapper });
    const member = renderHook(() => useMemberAppAccessQuery('user-1'), { wrapper });
    const mine = renderHook(() => useMyConnectedAppsQuery(), { wrapper });
    const memberSearch = renderHook(() => useAppAccessMemberSearchQuery('  sample  '), { wrapper });
    const roleCounts = renderHook(() => useActiveMemberRoleCountsQuery(), { wrapper });
    const membersByRoles = renderHook(() => useActiveMembersByRolesQuery(['Prayer Coach']), {
      wrapper,
    });
    const emptyRoles = renderHook(() => useActiveMembersByRolesQuery([]), { wrapper });

    await waitFor(() => {
      expect(apps.result.current.isSuccess).toBe(true);
      expect(keys.result.current.isSuccess).toBe(true);
      expect(events.result.current.isSuccess).toBe(true);
      expect(member.result.current.isSuccess).toBe(true);
      expect(mine.result.current.isSuccess).toBe(true);
      expect(memberSearch.result.current.isSuccess).toBe(true);
      expect(roleCounts.result.current.isSuccess).toBe(true);
      expect(membersByRoles.result.current.isSuccess).toBe(true);
    });

    expect(api.searchActiveMembersForAppAccess).toHaveBeenCalledWith('sample');
    expect(byRolesSpy).toHaveBeenCalledTimes(1);
    expect(emptyRoles.result.current.fetchStatus).toBe('idle');

    expect(events.result.current.hasNextPage).toBe(true);
    await events.result.current.fetchNextPage();
    await waitFor(() => {
      expect(events.result.current.hasNextPage).toBe(false);
    });
  });

  it('executes mutation hooks and invalidates caches', async () => {
    vi.spyOn(api, 'callManageConnectedApp').mockResolvedValue({ success: true });
    vi.spyOn(api, 'upsertMemberAppAccess').mockResolvedValue(undefined);
    vi.spyOn(api, 'bulkSetAppAccess').mockResolvedValue(2);
    vi.spyOn(api, 'reconcileAppMembers').mockResolvedValue([]);
    vi.spyOn(api, 'callIssueAppAuthCode').mockResolvedValue({ success: true, version: 'v1' });

    const wrapper = createWrapper();
    const manage = renderHook(() => useManageConnectedAppMutation(), { wrapper });
    const upsert = renderHook(() => useUpsertMemberAppAccessMutation(), { wrapper });
    const bulk = renderHook(() => useBulkSetAppAccessMutation(), { wrapper });
    const reconcile = renderHook(() => useReconcileAppMembersMutation(), { wrapper });
    const issue = renderHook(() => useIssueAppAuthCodeMutation(), { wrapper });

    await manage.result.current.mutateAsync({ action: 'create_key', app_slug: 'app-1' });
    await manage.result.current.mutateAsync({ action: 'unlink_member_auth', user_id: 'u1' });
    await upsert.result.current.mutateAsync({
      userId: 'u1',
      appSlug: 'app-1',
      enabled: true,
      roles: [],
      expiresAt: null,
    });
    await bulk.result.current.mutateAsync({ appSlug: 'app-1', userIds: ['u1'], enabled: true });
    await reconcile.result.current.mutateAsync({ appSlug: 'app-1', emails: ['a@example.com'] });
    await issue.result.current.mutateAsync({
      app_slug: 'app-1',
      redirect_uri: 'http://localhost:4318/cb',
      action: 'connect',
    });

    expect(api.callManageConnectedApp).toHaveBeenCalledTimes(2);
    expect(api.bulkSetAppAccess).toHaveBeenCalledTimes(1);
    expect(api.callIssueAppAuthCode).toHaveBeenCalledTimes(1);
  });
});
