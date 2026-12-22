import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AdminEventField } from '@/lib/domain/event-fields';
import type { AdminEvent } from '@/lib/domain/events';
import { AdminEventPreviewPage } from '@/pages/admin/events/[id]/preview';

const {
  mockUseParams,
  mockUseAdminAuthQuery,
  mockUseAdminEventQuery,
  mockUseAdminEventFieldsQuery,
  mockUseEventSlotAvailabilityQuery,
} = vi.hoisted(() => ({
  mockUseParams: vi.fn(),
  mockUseAdminAuthQuery: vi.fn(),
  mockUseAdminEventQuery: vi.fn(),
  mockUseAdminEventFieldsQuery: vi.fn(),
  mockUseEventSlotAvailabilityQuery: vi.fn(),
}));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useParams: () => mockUseParams(),
  };
});

vi.mock('@/hooks/domain/auth', () => ({
  useAdminAuthQuery: () => mockUseAdminAuthQuery(),
}));

vi.mock('@/hooks/domain/events', () => ({
  useAdminEventQuery: (...args: unknown[]) => mockUseAdminEventQuery(...args),
}));

vi.mock('@/hooks/domain/event-fields', () => ({
  useAdminEventFieldsQuery: (...args: unknown[]) => mockUseAdminEventFieldsQuery(...args),
  useEventSlotAvailabilityQuery: (...args: unknown[]) => mockUseEventSlotAvailabilityQuery(...args),
}));

vi.mock('@/pages/admin/events/components', () => ({
  EventNavigationLinks: () => <nav data-testid="event-nav-links">Event Nav</nav>,
}));

const draftEvent: AdminEvent = {
  id: 'event-1',
  slug: 'sunday-conference',
  title: 'Sunday Conference',
  description: 'Annual conference',
  location: 'Main Hall',
  starts_at: '2026-06-01T08:00:00Z',
  ends_at: '2026-06-01T17:00:00Z',
  registration_opens_at: null,
  registration_closes_at: null,
  status: 'draft',
  duplicate_policy: 'block',
  require_id_lookup: true,
  registration_mode: 'open',
  allow_public_registrations: true,
  metadata: { public_registration_access: 'members_and_public' },
  created_by_admin_id: 'admin-1',
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

const eventFields: AdminEventField[] = [
  {
    id: 'ef-1',
    event_id: 'event-1',
    field_key: 'session_slot',
    label: 'Preferred Session',
    field_type: 'radio',
    applicability: 'members',
    is_required: true,
    is_active: true,
    placeholder: null,
    help_text: null,
    options: [
      { label: 'Morning Session', value: 'morning' },
      { label: 'Afternoon Session', value: 'afternoon' },
    ],
    validation_rules: {
      max_slots_role_allotments: {
        morning: [{ role: 'Prayer Coach', alloted_slots: 5 }],
        afternoon: [{ role: 'Prayer Coach', alloted_slots: 10 }],
      },
    },
    display_order: 1,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
  {
    id: 'ef-2',
    event_id: 'event-1',
    field_key: 'guest_referral',
    label: 'Who Invited You?',
    field_type: 'text',
    applicability: 'guests',
    is_required: true,
    is_active: true,
    placeholder: null,
    help_text: null,
    options: [],
    validation_rules: {},
    display_order: 2,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
];

describe('AdminEventPreviewPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseParams.mockReturnValue({ id: 'event-1' });
    mockUseAdminAuthQuery.mockReturnValue({
      can: (permission: string) =>
        permission === 'canReadAdminData' || permission === 'canWriteAdminData',
    });
    mockUseAdminEventQuery.mockReturnValue({
      data: draftEvent,
      isLoading: false,
      isError: false,
    });
    mockUseAdminEventFieldsQuery.mockReturnValue({
      data: eventFields,
      isLoading: false,
    });
    mockUseEventSlotAvailabilityQuery.mockReturnValue({
      data: undefined,
      isLoading: false,
    });
  });

  it('renders draft event preview with role simulator, slot counts, and audience toggle', async () => {
    render(
      <MemoryRouter>
        <AdminEventPreviewPage />
      </MemoryRouter>,
    );

    expect(screen.getByText(/Preview Mode — No event data will be saved/i)).toBeInTheDocument();
    expect(screen.getByText(/Status: Draft/i)).toBeInTheDocument();
    expect(screen.getByText('Simulated Member Role')).toBeInTheDocument();
    expect(screen.getByText(/Preferred Session/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/Who Invited You/i)).not.toBeInTheDocument();

    // Select an option and validate
    fireEvent.click(screen.getByLabelText(/Morning Session/i));
    fireEvent.click(screen.getByRole('button', { name: 'Test Submit & Validate' }));

    await waitFor(() => {
      expect(screen.getByText('Validation Passed (Preview Only — Not Saved)')).toBeInTheDocument();
    });
    expect(screen.getByText('Morning Session')).toBeInTheDocument();

    // Switch to Guests / Public
    fireEvent.click(screen.getByRole('button', { name: /Guests \/ Public/i }));
    expect(screen.queryByText('Simulated Member Role')).not.toBeInTheDocument();
    expect(screen.getByLabelText(/Who Invited You/i)).toBeInTheDocument();
  });

  it('shows notices for archived, closed, opens-soon, open published, and not-found events', () => {
    mockUseAdminEventQuery.mockReturnValue({
      data: { ...draftEvent, status: 'archived', allow_public_registrations: false, metadata: {} },
      isLoading: false,
      isError: false,
    });

    const { rerender } = render(
      <MemoryRouter>
        <AdminEventPreviewPage />
      </MemoryRouter>,
    );
    expect(screen.getByText(/Status: Archived/i)).toBeInTheDocument();
    expect(screen.getByText('Members Only')).toBeInTheDocument();

    mockUseAdminEventQuery.mockReturnValue({
      data: { ...draftEvent, status: 'published', registration_mode: 'closed' },
      isLoading: false,
      isError: false,
    });
    rerender(
      <MemoryRouter>
        <AdminEventPreviewPage />
      </MemoryRouter>,
    );
    expect(screen.getByText(/Status: Published \(Registration Closed\)/i)).toBeInTheDocument();

    mockUseAdminEventQuery.mockReturnValue({
      data: {
        ...draftEvent,
        status: 'published',
        registration_mode: 'open',
        registration_opens_at: '2099-01-01T00:00:00Z',
      },
      isLoading: false,
      isError: false,
    });
    rerender(
      <MemoryRouter>
        <AdminEventPreviewPage />
      </MemoryRouter>,
    );
    expect(screen.getByText(/Status: Published \(Opens Soon\)/i)).toBeInTheDocument();

    mockUseAdminEventQuery.mockReturnValue({
      data: {
        ...draftEvent,
        status: 'published',
        registration_mode: 'open',
        registration_opens_at: null,
        registration_closes_at: null,
      },
      isLoading: false,
      isError: false,
    });
    rerender(
      <MemoryRouter>
        <AdminEventPreviewPage />
      </MemoryRouter>,
    );
    expect(screen.getByText(/Status: Published & Open/i)).toBeInTheDocument();

    mockUseAdminEventQuery.mockReturnValue({
      data: null,
      isLoading: false,
      isError: true,
    });
    rerender(
      <MemoryRouter>
        <AdminEventPreviewPage />
      </MemoryRouter>,
    );
    expect(screen.getByText(/Event not found/i)).toBeInTheDocument();
  });
});
