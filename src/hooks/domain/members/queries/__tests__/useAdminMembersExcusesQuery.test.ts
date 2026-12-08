import { waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderHookWithClient } from '@/__tests__/unit-test-utils';
import { useAdminMembersExcusesQuery } from '@/hooks/domain/members/queries/useAdminMembersExcusesQuery';
import * as membersApi from '@/lib/domain/members/api';

vi.mock('@/lib/domain/members/api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/domain/members/api')>(
    '@/lib/domain/members/api',
  );
  return {
    ...actual,
    fetchAdminMemberExcusesPage: vi.fn(),
  };
});

describe('useAdminMembersExcusesQuery', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('fetches paginated excuse pages and computes nextCursor', async () => {
    vi.mocked(membersApi.fetchAdminMemberExcusesPage)
      .mockResolvedValueOnce({
        count: 3,
        rows: [
          {
            id: 'excuse-1',
            user_id: 'user-1',
            member_id: 'RFID-001',
            request_date: '2026-12-13',
            start_date: '2026-12-13',
            end_date: '2026-12-13',
            is_long_leave: false,
            services: ['9AM'],
            reason: 'Family trip',
            status: 'approved',
            approval_request_id: null,
            created_at: '2026-12-08T00:00:00Z',
            updated_at: '2026-12-08T00:00:00Z',
            user: {
              id: 'user-1',
              member_id: 'RFID-001',
              full_name: 'Test Member One',
              avatar_object_key: null,
              role: 'Prayer Coach',
              category: 'Adult',
              is_active: true,
              email: 'test1@example.com',
            },
          },
          {
            id: 'excuse-2',
            user_id: 'user-2',
            member_id: 'RFID-002',
            request_date: '2026-12-20',
            start_date: '2026-12-20',
            end_date: '2027-01-17',
            is_long_leave: true,
            services: ['All Services'],
            reason: 'Work travel',
            status: 'pending',
            approval_request_id: 'app-1',
            created_at: '2026-12-07T00:00:00Z',
            updated_at: '2026-12-07T00:00:00Z',
            user: {
              id: 'user-2',
              member_id: 'RFID-002',
              full_name: 'Test Member Two',
              avatar_object_key: null,
              role: 'Usher',
              category: 'Adult',
              is_active: true,
              email: 'test2@example.com',
            },
          },
        ],
      })
      .mockResolvedValueOnce({
        count: 3,
        rows: [
          {
            id: 'excuse-3',
            user_id: 'user-3',
            member_id: 'RFID-003',
            request_date: '2026-12-13',
            start_date: '2026-12-13',
            end_date: '2026-12-13',
            is_long_leave: false,
            services: ['12NN'],
            reason: 'Medical appointment',
            status: 'approved',
            approval_request_id: null,
            created_at: '2026-12-06T00:00:00Z',
            updated_at: '2026-12-06T00:00:00Z',
            user: {
              id: 'user-3',
              member_id: 'RFID-003',
              full_name: 'Test Member Three',
              avatar_object_key: null,
              role: 'IMT Support',
              category: 'Adult',
              is_active: true,
              email: 'test3@example.com',
            },
          },
        ],
      });

    const { result } = renderHookWithClient(() =>
      useAdminMembersExcusesQuery({
        pageSize: 2,
        kpiFilter: 'all',
        typeFilter: 'all',
        statusFilter: 'all',
        searchTerm: '',
      }),
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data?.pages[0].items).toHaveLength(2);
    expect(result.current.data?.pages[0].hasMore).toBe(true);
    expect(result.current.data?.pages[0].nextCursor).toBe('2');
    expect(result.current.hasNextPage).toBe(true);

    await result.current.fetchNextPage();

    await waitFor(() => expect(result.current.data?.pages).toHaveLength(2));
    expect(result.current.data?.pages[1].items).toHaveLength(1);
    expect(result.current.data?.pages[1].hasMore).toBe(false);
    expect(result.current.hasNextPage).toBe(false);
  });
});
