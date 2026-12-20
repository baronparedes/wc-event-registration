import { faker } from '@faker-js/faker';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AdminRegistrationsPage } from '@/pages/admin/events/[id]/registrations';

const {
  mockUseParams,
  mockNavigate,
  mockUseAdminAuthQuery,
  mockUseAdminEventQuery,
  mockUseAdminRegistrationsQuery,
  mockUseRegistrationsRealtime,
  mockInvalidateQueries,
} = vi.hoisted(() => ({
  mockUseParams: vi.fn(),
  mockNavigate: vi.fn(),
  mockUseAdminAuthQuery: vi.fn(),
  mockUseAdminEventQuery: vi.fn(),
  mockUseAdminRegistrationsQuery: vi.fn(),
  mockUseRegistrationsRealtime: vi.fn(),
  mockInvalidateQueries: vi.fn(),
}));

vi.mock('@tanstack/react-query', async () => {
  const actual =
    await vi.importActual<typeof import('@tanstack/react-query')>('@tanstack/react-query');
  return {
    ...actual,
    useQueryClient: () => ({
      invalidateQueries: mockInvalidateQueries,
    }),
  };
});

vi.mock('@/hooks/domain/auth', async () => {
  const actual = await vi.importActual<typeof import('@/hooks/domain/auth')>('@/hooks/domain/auth');
  return {
    ...actual,
    useAdminAuthQuery: (...args: unknown[]) => {
      const res = mockUseAdminAuthQuery(...args);
      return {
        ...res,
        can: (perm: Parameters<typeof actual.canAdminPerform>[1]) =>
          actual.canAdminPerform(res?.data, perm),
      };
    },
  };
});

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useParams: () => mockUseParams(),
    useNavigate: () => mockNavigate,
  };
});

vi.mock('@/hooks/domain/events', async () => {
  const actual =
    await vi.importActual<typeof import('@/hooks/domain/events')>('@/hooks/domain/events');
  return {
    ...actual,
    useAdminEventQuery: (...args: unknown[]) => mockUseAdminEventQuery(...args),
  };
});

vi.mock('@/hooks/domain/registrations', async () => {
  const actual = await vi.importActual<typeof import('@/hooks/domain/registrations')>(
    '@/hooks/domain/registrations',
  );
  return {
    ...actual,
    useAdminRegistrationsQuery: (...args: unknown[]) => mockUseAdminRegistrationsQuery(...args),
    useRegistrationsRealtime: (...args: unknown[]) => mockUseRegistrationsRealtime(...args),
  };
});

vi.mock('@/pages/admin/events/[id]/registrations/components', () => ({
  RegistrationsList: (props: {
    registrations: Array<{ member_id: string }>;
    canWrite?: boolean;
  }) => (
    <div>{`Registrations: ${props.registrations.map((registration) => registration.member_id).join(', ')}:${props.canWrite ? 'write' : 'read'}`}</div>
  ),
  CopyNamesButton: (props: { disabled?: boolean }) => (
    <button type="button" disabled={props.disabled}>
      Copy Names
    </button>
  ),
  ViewNamesButton: (props: { disabled?: boolean }) => (
    <button type="button" disabled={props.disabled}>
      View Names
    </button>
  ),
  ExportButton: (props: { disabled?: boolean }) => (
    <button type="button" disabled={props.disabled}>
      Export as CSV
    </button>
  ),
}));

function renderWithRouter() {
  return render(
    <MemoryRouter>
      <AdminRegistrationsPage />
    </MemoryRouter>,
  );
}

describe('AdminRegistrationsPage', () => {
  let testEventId: string;

  beforeEach(() => {
    vi.clearAllMocks();
    testEventId = faker.string.uuid();
    mockUseParams.mockReturnValue({ id: testEventId });
    mockUseAdminAuthQuery.mockReturnValue({
      data: {
        isAuthenticated: true,
        session: null,
        adminRole: 'admin',
        permissions: ['canWriteAdminData', 'canReadAdminData', 'canExportAdminReports'],
      },
      isLoading: false,
    });
    mockNavigate.mockReset();
  });

  it('renders registrations and published-state banner', () => {
    const eventTitle = faker.lorem.words(2);
    const memberId = faker.helpers.slugify(faker.lorem.words(2)).toUpperCase();

    mockUseAdminEventQuery.mockReturnValue({
      data: { id: testEventId, title: eventTitle, status: 'published' },
      isLoading: false,
      error: null,
    });
    mockUseAdminRegistrationsQuery.mockReturnValue({
      data: {
        pages: [
          {
            items: [{ member_id: memberId }],
            hasMore: false,
            nextCursor: null,
            totalCount: 1,
            totalPages: 1,
          },
        ],
      },
      hasNextPage: false,
      isFetchingNextPage: false,
      fetchNextPage: vi.fn(),
      isLoading: false,
      error: null,
    });

    renderWithRouter();

    expect(screen.getByRole('link', { name: 'Events' })).toHaveAttribute('href', '/admin/events');
    expect(screen.getByRole('link', { name: eventTitle })).toHaveAttribute(
      'href',
      `/admin/events/${testEventId}`,
    );
    expect(
      screen.getByRole('heading', { level: 1, name: 'Manage Registrations' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('This event is published. All registrations are visible.'),
    ).toBeInTheDocument();
    expect(screen.getByText(`Registrations: ${memberId}:write`)).toBeInTheDocument();
    expect(screen.getByText('Showing all 1 registration')).toBeInTheDocument();
  });

  it('renders error state when queries fail', () => {
    const errorMessage = faker.lorem.words(2);

    mockUseAdminEventQuery.mockReturnValue({
      data: null,
      isLoading: false,
      error: new Error(errorMessage),
    });
    mockUseAdminRegistrationsQuery.mockReturnValue({
      data: null,
      isLoading: false,
      error: null,
    });

    renderWithRouter();

    expect(screen.getByText('Manage Registrations')).toBeInTheDocument();
    expect(screen.getByText(/Error loading registrations:/)).toBeInTheDocument();
  });

  it('renders invalid event id state', () => {
    mockUseParams.mockReturnValue({});
    mockUseAdminEventQuery.mockReturnValue({
      data: null,
      isLoading: false,
      error: null,
    });
    mockUseAdminRegistrationsQuery.mockReturnValue({
      data: null,
      isLoading: false,
      error: null,
    });

    renderWithRouter();

    expect(screen.getByText('Invalid event ID')).toBeInTheDocument();
  });

  it('renders archived-state banner', () => {
    const eventTitle = faker.lorem.words(2);
    const memberId = faker.helpers.slugify(faker.lorem.words(2)).toUpperCase();

    mockUseAdminEventQuery.mockReturnValue({
      data: { id: testEventId, title: eventTitle, status: 'archived' },
      isLoading: false,
      error: null,
    });
    mockUseAdminRegistrationsQuery.mockReturnValue({
      data: {
        pages: [
          {
            items: [{ member_id: memberId }],
            hasMore: false,
            nextCursor: null,
            totalCount: 1,
            totalPages: 1,
          },
        ],
      },
      hasNextPage: false,
      isFetchingNextPage: false,
      fetchNextPage: vi.fn(),
      isLoading: false,
      error: null,
    });

    renderWithRouter();

    expect(
      screen.getByText('This event is archived. Registrations cannot be cancelled.'),
    ).toBeInTheDocument();
  });

  it('enables clear button after debounced search and clears input', () => {
    vi.useFakeTimers();
    const eventTitle = faker.lorem.words(2);
    const searchTerm = faker.person.firstName();

    mockUseAdminEventQuery.mockReturnValue({
      data: { id: testEventId, title: eventTitle, status: 'published' },
      isLoading: false,
      error: null,
    });
    mockUseAdminRegistrationsQuery.mockReturnValue({
      data: {
        pages: [
          {
            items: [],
            hasMore: false,
            nextCursor: null,
            totalCount: 0,
            totalPages: 1,
          },
        ],
      },
      hasNextPage: false,
      isFetchingNextPage: false,
      fetchNextPage: vi.fn(),
      isLoading: false,
      error: null,
    });

    renderWithRouter();

    const clearButton = screen.getByRole('button', { name: 'Clear' });
    expect(clearButton).toBeDisabled();

    fireEvent.change(screen.getByPlaceholderText(/Search by name/i), {
      target: { value: searchTerm },
    });

    act(() => {
      vi.advanceTimersByTime(400);
    });

    expect(clearButton).toBeEnabled();
    fireEvent.click(clearButton);
    expect((screen.getByPlaceholderText(/Search by name/i) as HTMLInputElement).value).toBe('');

    vi.useRealTimers();
  });

  it('renders load more button when hasNextPage is true and calls fetchNextPage when clicked', () => {
    const eventTitle = faker.lorem.words(2);
    const fetchNextPage = vi.fn();

    mockUseAdminEventQuery.mockReturnValue({
      data: { id: testEventId, title: eventTitle, status: 'published' },
      isLoading: false,
      error: null,
    });
    mockUseAdminRegistrationsQuery.mockReturnValue({
      data: {
        pages: [
          {
            items: [{ member_id: 'WC-001' }],
            hasMore: true,
            nextCursor: '25',
            totalCount: 50,
            totalPages: 2,
          },
        ],
      },
      hasNextPage: true,
      isFetchingNextPage: false,
      fetchNextPage,
      isLoading: false,
      error: null,
    });

    renderWithRouter();

    expect(screen.getByText('Showing 1 of 50 registrations')).toBeInTheDocument();
    const loadMoreButton = screen.getByRole('button', { name: 'Load More' });
    expect(loadMoreButton).toBeInTheDocument();
    fireEvent.click(loadMoreButton);
    expect(fetchNextPage).toHaveBeenCalled();
  });

  it('renders mobile-stacked header action group and navigates to public registrations', () => {
    const eventTitle = faker.lorem.words(2);

    mockUseAdminEventQuery.mockReturnValue({
      data: { id: testEventId, title: eventTitle, status: 'published' },
      isLoading: false,
      error: null,
    });
    mockUseAdminRegistrationsQuery.mockReturnValue({
      data: {
        pages: [
          {
            items: [],
            hasMore: false,
            nextCursor: null,
            totalCount: 0,
            totalPages: 1,
          },
        ],
      },
      hasNextPage: false,
      isFetchingNextPage: false,
      fetchNextPage: vi.fn(),
      isLoading: false,
      error: null,
    });

    renderWithRouter();

    const publicRegistrationsButton = screen.getByRole('button', {
      name: 'View Public Registrations',
    });
    const headerActionsContainer = publicRegistrationsButton.parentElement;

    expect(headerActionsContainer).toHaveClass('flex-col');

    fireEvent.click(publicRegistrationsButton);
    expect(mockNavigate).toHaveBeenCalledWith(`/admin/events/${testEventId}/public-registrations`);
  });

  it('passes read-only mode to the registrations list for slod users', () => {
    mockUseAdminAuthQuery.mockReturnValue({
      data: {
        isAuthenticated: true,
        session: null,
        adminRole: 'slod',
        permissions: ['canReadAdminData', 'canExportAdminReports'],
      },
      isLoading: false,
    });

    mockUseAdminEventQuery.mockReturnValue({
      data: { id: testEventId, title: 'Event', status: 'published' },
      isLoading: false,
      error: null,
    });
    mockUseAdminRegistrationsQuery.mockReturnValue({
      data: {
        pages: [
          {
            items: [{ member_id: 'WC-001' }],
            hasMore: false,
            nextCursor: null,
            totalCount: 1,
            totalPages: 1,
          },
        ],
      },
      hasNextPage: false,
      isFetchingNextPage: false,
      fetchNextPage: vi.fn(),
      isLoading: false,
      error: null,
    });

    renderWithRouter();

    expect(screen.getByText('Registrations: WC-001:read')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Export as CSV' })).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'View Unregistered Members' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'View Public Registrations' })).toBeInTheDocument();
  });

  it('shows both registrations sub-actions for write-enabled admins', () => {
    mockUseAdminAuthQuery.mockReturnValue({
      data: {
        isAuthenticated: true,
        session: null,
        adminRole: 'admin',
        permissions: ['canWriteAdminData', 'canReadAdminData', 'canExportAdminReports'],
      },
      isLoading: false,
    });

    mockUseAdminEventQuery.mockReturnValue({
      data: { id: testEventId, title: 'Event', status: 'published' },
      isLoading: false,
      error: null,
    });
    mockUseAdminRegistrationsQuery.mockReturnValue({
      data: {
        pages: [
          {
            items: [{ member_id: 'WC-001' }],
            hasMore: false,
            nextCursor: null,
            totalCount: 1,
            totalPages: 1,
          },
        ],
      },
      hasNextPage: false,
      isFetchingNextPage: false,
      fetchNextPage: vi.fn(),
      isLoading: false,
      error: null,
    });

    renderWithRouter();

    expect(screen.getByRole('button', { name: 'View Unregistered Members' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'View Public Registrations' })).toBeInTheDocument();
  });

  it('disables copy and export actions when there are no registrations yet', () => {
    const eventTitle = faker.lorem.words(2);

    mockUseAdminEventQuery.mockReturnValue({
      data: { id: testEventId, title: eventTitle, status: 'published' },
      isLoading: false,
      error: null,
    });
    mockUseAdminRegistrationsQuery.mockReturnValue({
      data: {
        pages: [
          {
            items: [],
            hasMore: false,
            nextCursor: null,
            totalCount: 0,
            totalPages: 1,
          },
        ],
      },
      hasNextPage: false,
      isFetchingNextPage: false,
      fetchNextPage: vi.fn(),
      isLoading: false,
      error: null,
    });

    renderWithRouter();

    expect(screen.getByRole('button', { name: 'Copy Names' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Export as CSV' })).not.toBeInTheDocument();
  });

  it('invalidates member registrations query after debounce when realtime change fires', () => {
    vi.useFakeTimers();

    try {
      renderWithRouter();

      expect(mockUseRegistrationsRealtime).toHaveBeenCalledWith(
        testEventId,
        expect.objectContaining({ onRegistrationChange: expect.any(Function) }),
      );

      const options = mockUseRegistrationsRealtime.mock.calls[0][1] as {
        onRegistrationChange: () => void;
      };

      act(() => {
        options.onRegistrationChange();
      });

      expect(mockInvalidateQueries).not.toHaveBeenCalled();

      act(() => {
        vi.advanceTimersByTime(1000);
      });

      expect(mockInvalidateQueries).toHaveBeenCalledWith({
        queryKey: ['admin-registrations', testEventId],
      });
    } finally {
      vi.useRealTimers();
    }
  });
});
