import type { ReactNode } from 'react';
import { createElement } from 'react';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type ApprovalRequest, fetchMyAssignedApprovals } from '@/lib/domain/approvals';

import { useMyAssignedApprovalsQuery } from '../useMyAssignedApprovalsQuery';

vi.mock('@/lib/domain/approvals', () => ({
  fetchMyAssignedApprovals: vi.fn(),
}));

const mockApprovals: ApprovalRequest[] = [
  {
    id: 'req-1',
    entity_type: 'form_submission',
    entity_id: 'sub-1',
    status: 'pending',
    title: 'Ministry Form – Role Approval',
    summary: 'Role Approval',
    requester_user_id: null,
    requester_name: 'Alex',
    requester_email: 'alex@example.com',
    assigned_to_email: null,
    assigned_to_user_id: null,
    assigned_to_role: 'Prayer Coach',
    decided_by_user_id: null,
    decided_by_email: null,
    decided_at: null,
    decision_notes: null,
    access_token: 'tok-1',
    token_expires_at: '2026-12-31T00:00:00Z',
    token_used_at: null,
    metadata: {},
    created_at: '2026-12-10T00:00:00Z',
    updated_at: '2026-12-10T00:00:00Z',
  },
];

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return function Wrapper({ children }: { children: ReactNode }) {
    return createElement(QueryClientProvider, { client: queryClient }, children);
  };
}

describe('useMyAssignedApprovalsQuery', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('fetches assigned approvals when enabled', async () => {
    vi.mocked(fetchMyAssignedApprovals).mockResolvedValue(mockApprovals);

    const { result } = renderHook(() => useMyAssignedApprovalsQuery(true), {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(result.current.data).toEqual(mockApprovals);
    expect(fetchMyAssignedApprovals).toHaveBeenCalledTimes(1);
  });

  it('does not fetch when disabled', () => {
    const { result } = renderHook(() => useMyAssignedApprovalsQuery(false), {
      wrapper: createWrapper(),
    });

    expect(result.current.fetchStatus).toBe('idle');
    expect(fetchMyAssignedApprovals).not.toHaveBeenCalled();
  });
});
