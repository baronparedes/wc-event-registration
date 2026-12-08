import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ROUTE_PATHS } from '@/config/constants';
import type { AdminMembersExcusesPageParams } from '@/hooks/domain/members';
import { enrichMemberExcuseRecord } from '@/lib/domain/members';

import { AdminMembersExcusesPage } from '../index';

const mockUseAdminMembersExcusesDashboardQuery = vi.fn();
const mockUseAdminMembersExcusesQuery = vi.fn();
const mockUseAdminAuthQuery = vi.fn();
const mockUseIsMobileViewport = vi.fn();
const mockFetchNextPage = vi.fn();

vi.mock('@/hooks/domain/members', () => ({
  useAdminMembersExcusesDashboardQuery: () => mockUseAdminMembersExcusesDashboardQuery(),
  useAdminMembersExcusesQuery: (params: AdminMembersExcusesPageParams) =>
    mockUseAdminMembersExcusesQuery(params),
  useMemberAvatarQuery: () => ({ data: undefined }),
}));

vi.mock('@/hooks/domain/auth', () => ({
  useAdminAuthQuery: () => mockUseAdminAuthQuery(),
}));

vi.mock('@/hooks/utils', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/hooks/utils')>();
  return {
    ...actual,
    useIsMobileViewport: () => mockUseIsMobileViewport(),
  };
});

vi.mock('@/components/layout', async () => {
  const actual = await vi.importActual<typeof import('@/components/layout')>('@/components/layout');
  return {
    ...actual,
    AdminBaseNavigation: () => <nav data-testid="admin-base-nav" />,
  };
});

const SAMPLE_DATES = {
  todayDate: '2026-12-08',
  nextSundayDate: '2026-12-13',
  returningSoonEndDate: '2026-12-22',
};

const SAMPLE_RECORDS = [
  enrichMemberExcuseRecord(
    {
      id: 'excuse-ll-active',
      user_id: 'user-1',
      member_id: 'RFID-101',
      request_date: '2026-11-22',
      start_date: '2026-11-22',
      end_date: '2026-12-20',
      is_long_leave: true,
      services: ['All Services'],
      reason: 'Maternity leave',
      status: 'approved',
      approval_request_id: 'app-1',
      created_at: '2026-11-10T00:00:00Z',
      updated_at: '2026-11-12T00:00:00Z',
      user: {
        id: 'user-1',
        member_id: 'RFID-101',
        full_name: 'Test Member One',
        avatar_object_key: null,
        role: 'Prayer Coach',
        category: 'Adult',
        is_active: true,
        email: 'elena@example.com',
      },
    },
    SAMPLE_DATES,
  ),
  enrichMemberExcuseRecord(
    {
      id: 'excuse-ll-pending',
      user_id: 'user-2',
      member_id: 'RFID-102',
      request_date: '2026-12-27',
      start_date: '2026-12-27',
      end_date: '2027-01-24',
      is_long_leave: true,
      services: ['9AM'],
      reason: 'Overseas training',
      status: 'pending',
      approval_request_id: 'app-2',
      created_at: '2026-12-07T00:00:00Z',
      updated_at: '2026-12-07T00:00:00Z',
      user: {
        id: 'user-2',
        member_id: 'RFID-102',
        full_name: 'Test Member Two',
        avatar_object_key: null,
        role: 'Usher',
        category: 'Adult',
        is_active: true,
        email: 'marco@example.com',
      },
    },
    SAMPLE_DATES,
  ),
  enrichMemberExcuseRecord(
    {
      id: 'excuse-single',
      user_id: 'user-3',
      member_id: 'RFID-103',
      request_date: '2026-12-13',
      start_date: '2026-12-13',
      end_date: '2026-12-13',
      is_long_leave: false,
      services: ['12NN'],
      reason: 'Out of town',
      status: 'approved',
      approval_request_id: null,
      created_at: '2026-12-06T00:00:00Z',
      updated_at: '2026-12-06T00:00:00Z',
      user: {
        id: 'user-3',
        member_id: 'RFID-103',
        full_name: 'Test Member Three',
        avatar_object_key: null,
        role: 'IMT Support',
        category: 'Adult',
        is_active: true,
        email: 'paolo@example.com',
      },
    },
    SAMPLE_DATES,
  ),
];

const SAMPLE_SUMMARY = {
  ...SAMPLE_DATES,
  totalExcusesCount: 3,
  kpis: {
    currentlyOnLongLeaveCount: 1,
    upcomingSundayExcusesCount: 2,
    pendingLongLeavesCount: 1,
    returningSoonCount: 1,
  },
};

function renderPage() {
  return render(
    <MemoryRouter initialEntries={[ROUTE_PATHS.adminMembersExcuses]}>
      <AdminMembersExcusesPage />
    </MemoryRouter>,
  );
}

describe('AdminMembersExcusesPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseIsMobileViewport.mockReturnValue(false);
    mockUseAdminAuthQuery.mockReturnValue({
      can: (permission: string) => permission === 'canWriteAdminData',
    });
    mockUseAdminMembersExcusesDashboardQuery.mockReturnValue({
      data: SAMPLE_SUMMARY,
      isLoading: false,
      error: null,
      refetch: vi.fn(),
      isRefetching: false,
    });
    mockUseAdminMembersExcusesQuery.mockReturnValue({
      data: {
        pages: [
          {
            items: SAMPLE_RECORDS,
            nextCursor: '25',
            hasMore: true,
            totalCount: 40,
            totalPages: 2,
          },
        ],
      },
      isLoading: false,
      error: null,
      hasNextPage: true,
      isFetchingNextPage: false,
      fetchNextPage: mockFetchNextPage,
      refetch: vi.fn(),
      isRefetching: false,
    });
  });

  it('renders KPI cards, desktop table rows, and infinite scroll footer', () => {
    renderPage();

    expect(screen.getByText('Member Excuses & Long Leaves')).toBeInTheDocument();
    expect(screen.getByText('Currently on Long Leave')).toBeInTheDocument();
    expect(screen.getByText('Upcoming Sunday Excuses')).toBeInTheDocument();
    expect(screen.getByText('Pending Long Leaves')).toBeInTheDocument();
    expect(screen.getByText('Returning Soon')).toBeInTheDocument();

    expect(screen.getByText('Test Member One')).toBeInTheDocument();
    expect(screen.getByText('Test Member Two')).toBeInTheDocument();
    expect(screen.getByText('Test Member Three')).toBeInTheDocument();

    const approvalsLinks = screen.getAllByRole('link', { name: /Approvals/i });
    expect(approvalsLinks.length).toBeGreaterThanOrEqual(2);

    expect(screen.getByText(/Showing 3 of 40 records/i)).toBeInTheDocument();
  });

  it('passes KPI and type filter selections to the paginated query', async () => {
    const user = userEvent.setup();
    renderPage();

    const pendingCard = screen.getByRole('button', { name: /Filter by pending long leaves/i });
    await user.click(pendingCard);

    expect(mockUseAdminMembersExcusesQuery).toHaveBeenLastCalledWith(
      expect.objectContaining({
        pageSize: 25,
        kpiFilter: 'pending_long_leave',
        typeFilter: 'all',
        statusFilter: 'all',
      }),
    );

    await user.click(screen.getByRole('button', { name: 'Single-Sunday' }));
    expect(mockUseAdminMembersExcusesQuery).toHaveBeenLastCalledWith(
      expect.objectContaining({
        kpiFilter: 'pending_long_leave',
        typeFilter: 'single_sunday',
      }),
    );

    await user.click(screen.getByRole('button', { name: /Clear KPI filter/i }));
    expect(mockUseAdminMembersExcusesQuery).toHaveBeenLastCalledWith(
      expect.objectContaining({
        kpiFilter: 'all',
      }),
    );
  });

  it('triggers fetchNextPage when clicking Load More in the infinite scroll footer', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole('button', { name: /Load more/i }));
    expect(mockFetchNextPage).toHaveBeenCalledTimes(1);
  });

  it('renders mobile cards on mobile viewports', () => {
    mockUseIsMobileViewport.mockReturnValue(true);
    renderPage();

    expect(screen.getByText('Test Member One')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Review in Approvals/i })).toBeInTheDocument();
  });

  it('renders error alert when query fails', () => {
    mockUseAdminMembersExcusesDashboardQuery.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: new Error('Database error'),
      refetch: vi.fn(),
      isRefetching: false,
    });

    renderPage();

    expect(screen.getByText('Failed to load excuses and long leaves')).toBeInTheDocument();
    expect(screen.getByText('Database error')).toBeInTheDocument();
  });
});
