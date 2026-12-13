import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { toast } from 'sonner';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ROUTE_PATHS } from '@/config/constants';
import type { ApprovalRequest } from '@/lib/domain/approvals';

import { MyApprovalsPage } from '../index';

const {
  mockUseAdminAuthQuery,
  mockUseMyAssignedApprovalsQuery,
  mockUseSubmitApprovalDecisionMutation,
  mockUseIsMobileViewport,
} = vi.hoisted(() => ({
  mockUseAdminAuthQuery: vi.fn(),
  mockUseMyAssignedApprovalsQuery: vi.fn(),
  mockUseSubmitApprovalDecisionMutation: vi.fn(),
  mockUseIsMobileViewport: vi.fn(() => false),
}));

vi.mock('@/hooks/domain/auth', () => ({
  useAdminAuthQuery: () => mockUseAdminAuthQuery(),
}));

vi.mock('@/hooks/domain/approvals', () => ({
  useMyAssignedApprovalsQuery: (enabled?: boolean) => mockUseMyAssignedApprovalsQuery(enabled),
  useSubmitApprovalDecisionMutation: () => mockUseSubmitApprovalDecisionMutation(),
}));

vi.mock('@/hooks/utils', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/hooks/utils')>();
  return {
    ...actual,
    useIsMobileViewport: () => mockUseIsMobileViewport(),
  };
});

vi.mock('@/hooks/domain/members/queries/useMemberAvatarQuery', () => ({
  useMemberAvatarQuery: () => ({ data: null }),
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

const mockRequests: ApprovalRequest[] = [
  {
    id: 'req-role-1',
    entity_type: 'form_submission',
    entity_id: 'sub-1',
    status: 'pending',
    title: 'Ministry Form – Prayer Coach Approval',
    summary: 'Prayer Coach Approval for Ministry Form by Alex',
    requester_user_id: 'user-1',
    requester_name: 'Alex Volunteer',
    requester_email: 'alex@example.com',
    requester_avatar_object_key: null,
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
    metadata: {
      form_slug: 'ministry-form',
      field_label: 'Prayer Coach Approval',
      responses: { note: 'Ready to serve' },
    },
    created_at: '2026-12-10T08:00:00Z',
    updated_at: '2026-12-10T08:00:00Z',
  },
  {
    id: 'req-approved-2',
    entity_type: 'form_submission',
    entity_id: 'sub-2',
    status: 'approved',
    title: 'Camp Form – Leader Approval',
    summary: 'Leader Approval for Camp Form by Sam',
    requester_user_id: 'user-2',
    requester_name: 'Sam Member',
    requester_email: 'sam@example.com',
    requester_avatar_object_key: null,
    assigned_to_email: 'member@example.com',
    assigned_to_user_id: null,
    assigned_to_role: null,
    decided_by_user_id: null,
    decided_by_email: 'member@example.com',
    decided_at: '2026-12-11T09:00:00Z',
    decision_notes: 'Looks good',
    access_token: 'tok-2',
    token_expires_at: '2026-12-31T00:00:00Z',
    token_used_at: '2026-12-11T09:00:00Z',
    metadata: { form_slug: 'camp-form', responses: {} },
    created_at: '2026-12-09T08:00:00Z',
    updated_at: '2026-12-11T09:00:00Z',
  },
];

function LoginDestination() {
  const location = useLocation();
  return <div data-testid="login-redirect">{`${location.pathname}${location.search}`}</div>;
}

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[ROUTE_PATHS.approvals]}>
        <Routes>
          <Route path={ROUTE_PATHS.approvals} element={<MyApprovalsPage />} />
          <Route path={ROUTE_PATHS.login} element={<LoginDestination />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('MyApprovalsPage', () => {
  const mockSubmitDecision = vi.fn();
  const mockRefetch = vi.fn();

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  beforeEach(() => {
    mockUseIsMobileViewport.mockReturnValue(false);
    mockUseAdminAuthQuery.mockReturnValue({
      data: {
        isAuthenticated: false,
        adminRole: null,
        session: { user: { id: 'auth-1', email: 'member@example.com' } },
      },
      isLoading: false,
    });
    mockUseMyAssignedApprovalsQuery.mockReturnValue({
      data: mockRequests,
      isLoading: false,
      isError: false,
      error: null,
      refetch: mockRefetch,
    });
    mockUseSubmitApprovalDecisionMutation.mockReturnValue({
      mutate: mockSubmitDecision,
      isPending: false,
    });
  });

  it('redirects unauthenticated visitors to login with redirect param', () => {
    mockUseAdminAuthQuery.mockReturnValue({
      data: { isAuthenticated: false, adminRole: null, session: null },
      isLoading: false,
    });

    renderPage();

    expect(screen.getByTestId('login-redirect')).toHaveTextContent('/login?redirect=%2Fapprovals');
  });

  it('renders empty state when no approvals match', () => {
    mockUseMyAssignedApprovalsQuery.mockReturnValue({
      data: [],
      isLoading: false,
      isError: false,
      error: null,
      refetch: mockRefetch,
    });

    renderPage();

    expect(screen.getByText('No approvals found')).toBeInTheDocument();
  });

  it('renders error banner when query fails', () => {
    mockUseMyAssignedApprovalsQuery.mockReturnValue({
      data: [],
      isLoading: false,
      isError: true,
      error: new Error('Failed to fetch assigned approvals'),
      refetch: mockRefetch,
    });

    renderPage();

    expect(screen.getByText('Failed to fetch assigned approvals')).toBeInTheDocument();
  });

  it('filters by status and allows reviewing and approving an assigned request', () => {
    mockSubmitDecision.mockImplementation(
      (_payload: unknown, options?: { onSuccess?: (data: { message?: string }) => void }) => {
        options?.onSuccess?.({ message: 'Approved!' });
      },
    );

    renderPage();

    // Pending tab shows the Prayer Coach request
    expect(screen.getByText('Ministry Form – Prayer Coach Approval')).toBeInTheDocument();
    expect(screen.queryByText('Camp Form – Leader Approval')).not.toBeInTheDocument();

    // Open review dialog
    fireEvent.click(screen.getByRole('button', { name: /^Review$/i }));
    fireEvent.click(screen.getByRole('button', { name: /Approve Request/i }));

    expect(mockSubmitDecision).toHaveBeenCalledWith(
      expect.objectContaining({
        approval_id: 'req-role-1',
        decision: 'approved',
      }),
      expect.any(Object),
    );
    expect(toast.success).toHaveBeenCalledWith('Approved!');
    expect(mockRefetch).toHaveBeenCalled();

    // Switch to Approved tab
    fireEvent.click(screen.getByRole('button', { name: /^Approved$/i }));
    expect(screen.getByText('Camp Form – Leader Approval')).toBeInTheDocument();
  });

  it('requires notes when declining a request and submits decline once note is entered', () => {
    mockSubmitDecision.mockImplementation(
      (
        _payload: unknown,
        options?: {
          onSuccess?: (data: { message?: string }) => void;
          onError?: (err: Error) => void;
        },
      ) => {
        options?.onSuccess?.({});
      },
    );

    renderPage();

    fireEvent.click(screen.getByRole('button', { name: /^Review$/i }));
    fireEvent.click(screen.getByRole('button', { name: /^Decline$/i }));

    expect(toast.error).toHaveBeenCalledWith(
      'Please enter a note explaining why this request is being declined.',
    );
    expect(mockSubmitDecision).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Decision Notes/i), {
      target: { value: 'Incomplete details' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Decline$/i }));

    expect(mockSubmitDecision).toHaveBeenCalledWith(
      expect.objectContaining({
        approval_id: 'req-role-1',
        decision: 'rejected',
        notes: 'Incomplete details',
      }),
      expect.any(Object),
    );
    expect(toast.success).toHaveBeenCalledWith('Request rejected successfully');
  });

  it('handles loading state, mobile layout, All filter, attestation answers, and decision error', () => {
    mockUseAdminAuthQuery.mockReturnValueOnce({
      data: undefined,
      isLoading: true,
    });
    const { unmount } = renderPage();
    expect(screen.getByText(/Loading your approvals/i)).toBeInTheDocument();
    unmount();

    mockUseIsMobileViewport.mockReturnValue(true);
    mockUseMyAssignedApprovalsQuery.mockReturnValue({
      data: [
        {
          ...mockRequests[0],
          metadata: { attestation_answers: JSON.stringify({ leader_full_name: 'Leader A' }) },
        },
        {
          ...mockRequests[1],
          metadata: { attestation_answers: '{invalid-json' },
        },
      ],
      isLoading: false,
      isError: false,
      error: null,
      refetch: mockRefetch,
    });
    mockSubmitDecision.mockImplementation(
      (_payload: unknown, options?: { onError?: (err: Error) => void }) => {
        options?.onError?.(new Error('Server error'));
      },
    );

    renderPage();

    fireEvent.click(screen.getByRole('button', { name: /^All$/i }));
    expect(screen.getByText('Camp Form – Leader Approval')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Review$/i }));
    fireEvent.click(screen.getByRole('button', { name: /Approve Request/i }));
    expect(toast.error).toHaveBeenCalledWith('Server error');

    // Close dialog
    fireEvent.click(screen.getByRole('button', { name: /^Close$/i }));
  });
});
