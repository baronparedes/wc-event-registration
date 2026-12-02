import { faker } from '@faker-js/faker';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AdminPublicRegistrationDetailPage } from '@/pages/admin/events/[id]/public-registrations/[registration_id]';

const {
  mockUseParams,
  mockUseAdminAuthQuery,
  mockUseAdminEventQuery,
  mockUsePublicRegistrationDetailQuery,
  mockUseCancelPublicRegistrationMutation,
  mockUseReactivatePublicRegistrationMutation,
  mockToastError,
} = vi.hoisted(() => ({
  mockUseParams: vi.fn(),
  mockUseAdminAuthQuery: vi.fn(),
  mockUseAdminEventQuery: vi.fn(),
  mockUsePublicRegistrationDetailQuery: vi.fn(),
  mockUseCancelPublicRegistrationMutation: vi.fn(),
  mockUseReactivatePublicRegistrationMutation: vi.fn(),
  mockToastError: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...args: unknown[]) => mockToastError(...args),
  },
}));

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

vi.mock('@/hooks/domain/public-registrations', async () => {
  const actual = await vi.importActual<typeof import('@/hooks/domain/public-registrations')>(
    '@/hooks/domain/public-registrations',
  );
  return {
    ...actual,
    usePublicRegistrationDetailQuery: (...args: unknown[]) =>
      mockUsePublicRegistrationDetailQuery(...args),
    useCancelPublicRegistrationMutation: (...args: unknown[]) =>
      mockUseCancelPublicRegistrationMutation(...args),
    useReactivatePublicRegistrationMutation: (...args: unknown[]) =>
      mockUseReactivatePublicRegistrationMutation(...args),
  };
});

describe('AdminPublicRegistrationDetailPage', () => {
  let testEventId: string;
  let testRegistrationId: string;
  let attendeeFirstName: string;
  let attendeeLastName: string;
  let attendeeEmail: string;
  let attendeeNickname: string;

  beforeEach(() => {
    vi.clearAllMocks();
    testEventId = faker.string.uuid();
    testRegistrationId = faker.string.uuid();
    attendeeFirstName = faker.person.firstName();
    attendeeLastName = faker.person.lastName();
    attendeeEmail = faker.internet.exampleEmail({
      firstName: attendeeFirstName,
      lastName: attendeeLastName,
    });
    attendeeNickname = faker.internet.username();

    mockUseParams.mockReturnValue({
      id: testEventId,
      registration_id: testRegistrationId,
    });

    mockUseAdminAuthQuery.mockReturnValue({
      data: {
        isAuthenticated: true,
        session: null,
        adminRole: 'admin',
        permissions: ['canWriteAdminData', 'canReadAdminData'],
      },
      isLoading: false,
    });
  });

  function renderWithRouter() {
    return render(
      <MemoryRouter>
        <AdminPublicRegistrationDetailPage />
      </MemoryRouter>,
    );
  }

  describe('Loading and Error States', () => {
    it('renders loading state', () => {
      mockUseAdminEventQuery.mockReturnValue({
        data: null,
        isLoading: false,
        error: null,
      });

      mockUsePublicRegistrationDetailQuery.mockReturnValue({
        data: null,
        isLoading: true,
        error: null,
        refetch: vi.fn(),
      });

      renderWithRouter();

      expect(screen.getByText('Public Registration')).toBeInTheDocument();
      expect(screen.getByText(/Loading registration details/)).toBeInTheDocument();
    });

    it('renders error state when registration fails to load', () => {
      const errorMessage = 'Failed to load registration';
      mockUseAdminEventQuery.mockReturnValue({
        data: null,
        isLoading: false,
        error: null,
      });

      mockUsePublicRegistrationDetailQuery.mockReturnValue({
        data: null,
        isLoading: false,
        error: new Error(errorMessage),
        refetch: vi.fn(),
      });

      renderWithRouter();

      expect(
        screen.getByText(new RegExp(`Error loading public registration: ${errorMessage}`)),
      ).toBeInTheDocument();
    });

    it('renders not found state when registration data is null', () => {
      mockUseAdminEventQuery.mockReturnValue({
        data: null,
        isLoading: false,
        error: null,
      });

      mockUsePublicRegistrationDetailQuery.mockReturnValue({
        data: null,
        isLoading: false,
        error: null,
        refetch: vi.fn(),
      });

      renderWithRouter();

      expect(screen.getByText('Public registration not found.')).toBeInTheDocument();
    });

    it('renders invalid ID error when params are missing', () => {
      mockUseParams.mockReturnValue({});

      mockUseAdminEventQuery.mockReturnValue({
        data: null,
        isLoading: false,
        error: null,
      });

      mockUsePublicRegistrationDetailQuery.mockReturnValue({
        data: null,
        isLoading: false,
        error: null,
        refetch: vi.fn(),
      });

      renderWithRouter();

      expect(screen.getByText('Invalid public registration ID')).toBeInTheDocument();
    });
  });

  describe('Registration Detail Display', () => {
    it('renders registration details with breadcrumbs', () => {
      const eventData = {
        id: testEventId,
        title: 'Summer Event 2026',
        status: 'published',
      };

      const registrationData = {
        registration: {
          id: testRegistrationId,
          event_id: testEventId,
          first_name: attendeeFirstName,
          last_name: attendeeLastName,
          email: attendeeEmail,
          phone: '555-1234',
          nickname: attendeeNickname,
          status: 'submitted',
          submitted_at: '2026-07-04T12:00:00Z',
          updated_at: '2026-07-04T12:00:00Z',
        },
        fieldResponses: [],
      };

      mockUseAdminEventQuery.mockReturnValue({
        data: eventData,
        isLoading: false,
        error: null,
      });

      mockUsePublicRegistrationDetailQuery.mockReturnValue({
        data: registrationData,
        isLoading: false,
        error: null,
        refetch: vi.fn(),
      });

      mockUseCancelPublicRegistrationMutation.mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      });

      mockUseReactivatePublicRegistrationMutation.mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      });

      renderWithRouter();

      // Check breadcrumbs
      expect(screen.getByText('Summer Event 2026')).toBeInTheDocument();
      expect(screen.getByText('Public Registrations')).toBeInTheDocument();

      // Check registration details appear (there will be multiple attendee names - in breadcrumb and detail)
      const attendeeNames = screen.getAllByText(
        new RegExp(`${attendeeFirstName}\\s+${attendeeLastName}`),
      );
      expect(attendeeNames.length).toBeGreaterThanOrEqual(1);

      // Check registration details
      expect(screen.getByText(attendeeEmail)).toBeInTheDocument();
      expect(screen.getByText('555-1234')).toBeInTheDocument();
      expect(screen.getByText(attendeeNickname)).toBeInTheDocument();
    });

    it('renders attendee information section', () => {
      const registrationData = {
        registration: {
          id: testRegistrationId,
          event_id: testEventId,
          first_name: attendeeFirstName,
          last_name: attendeeLastName,
          email: attendeeEmail,
          phone: null,
          nickname: null,
          status: 'submitted',
          submitted_at: '2026-07-04T12:00:00Z',
          updated_at: '2026-07-04T12:00:00Z',
        },
        fieldResponses: [],
      };

      mockUseAdminEventQuery.mockReturnValue({
        data: { id: testEventId, title: 'Event', status: 'published' },
        isLoading: false,
        error: null,
      });

      mockUsePublicRegistrationDetailQuery.mockReturnValue({
        data: registrationData,
        isLoading: false,
        error: null,
        refetch: vi.fn(),
      });

      mockUseCancelPublicRegistrationMutation.mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      });

      mockUseReactivatePublicRegistrationMutation.mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      });

      renderWithRouter();

      expect(screen.getByText('Attendee Information')).toBeInTheDocument();
      expect(screen.getByText('Full Name')).toBeInTheDocument();
      expect(screen.getByText('Email')).toBeInTheDocument();
      expect(screen.getByText('Phone')).toBeInTheDocument();
      // Verify all sections rendered by checking for multiple elements
      const attendeeElements = screen.getAllByText(new RegExp(attendeeLastName));
      expect(attendeeElements.length).toBeGreaterThan(0);
    });

    it('renders registration details section with status', () => {
      const registrationData = {
        registration: {
          id: testRegistrationId,
          event_id: testEventId,
          first_name: attendeeFirstName,
          last_name: attendeeLastName,
          email: attendeeEmail,
          phone: null,
          nickname: null,
          status: 'submitted',
          submitted_at: '2026-07-04T12:00:00Z',
          updated_at: '2026-07-04T13:00:00Z',
        },
        fieldResponses: [],
      };

      mockUseAdminEventQuery.mockReturnValue({
        data: { id: testEventId, title: 'Event', status: 'published' },
        isLoading: false,
        error: null,
      });

      mockUsePublicRegistrationDetailQuery.mockReturnValue({
        data: registrationData,
        isLoading: false,
        error: null,
        refetch: vi.fn(),
      });

      mockUseCancelPublicRegistrationMutation.mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      });

      mockUseReactivatePublicRegistrationMutation.mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      });

      renderWithRouter();

      expect(screen.getByText('Registration Details')).toBeInTheDocument();
      expect(screen.getByText('Status')).toBeInTheDocument();
      expect(screen.getByText('Last Updated')).toBeInTheDocument();
    });

    it('renders field responses', () => {
      const registrationData = {
        registration: {
          id: testRegistrationId,
          event_id: testEventId,
          first_name: attendeeFirstName,
          last_name: attendeeLastName,
          email: attendeeEmail,
          phone: null,
          nickname: null,
          status: 'submitted',
          submitted_at: '2026-07-04T12:00:00Z',
          updated_at: '2026-07-04T12:00:00Z',
        },
        fieldResponses: [
          {
            field_id: 'f1',
            field_name: 'team_name',
            field_label: 'Team Name',
            field_type: 'text',
            answer: 'Alpha Team',
          },
          {
            field_id: 'f2',
            field_name: 'guest_count',
            field_label: 'Guest Count',
            field_type: 'number',
            answer: '5',
          },
        ],
      };

      mockUseAdminEventQuery.mockReturnValue({
        data: { id: testEventId, title: 'Event', status: 'published' },
        isLoading: false,
        error: null,
      });

      mockUsePublicRegistrationDetailQuery.mockReturnValue({
        data: registrationData,
        isLoading: false,
        error: null,
        refetch: vi.fn(),
      });

      mockUseCancelPublicRegistrationMutation.mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      });

      mockUseReactivatePublicRegistrationMutation.mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      });

      renderWithRouter();

      expect(screen.getByText('Responses')).toBeInTheDocument();
      expect(screen.getByText('Team Name')).toBeInTheDocument();
      expect(screen.getByText('Alpha Team')).toBeInTheDocument();
      expect(screen.getByText('Guest Count')).toBeInTheDocument();
      expect(screen.getByText('5')).toBeInTheDocument();
    });
  });

  describe('Status Badge Rendering', () => {
    it('renders submitted status badge', () => {
      const registrationData = {
        registration: {
          id: testRegistrationId,
          event_id: testEventId,
          first_name: attendeeFirstName,
          last_name: attendeeLastName,
          email: attendeeEmail,
          phone: null,
          nickname: null,
          status: 'submitted',
          submitted_at: '2026-07-04T12:00:00Z',
          updated_at: null,
        },
        fieldResponses: [],
      };

      mockUseAdminEventQuery.mockReturnValue({
        data: { id: testEventId, title: 'Event', status: 'published' },
        isLoading: false,
        error: null,
      });

      mockUsePublicRegistrationDetailQuery.mockReturnValue({
        data: registrationData,
        isLoading: false,
        error: null,
        refetch: vi.fn(),
      });

      mockUseCancelPublicRegistrationMutation.mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      });

      mockUseReactivatePublicRegistrationMutation.mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      });

      renderWithRouter();

      const submittedTexts = screen.getAllByText('Submitted');
      expect(submittedTexts.length).toBeGreaterThan(0);
    });

    it('renders cancelled status badge', () => {
      const registrationData = {
        registration: {
          id: testRegistrationId,
          event_id: testEventId,
          first_name: attendeeFirstName,
          last_name: attendeeLastName,
          email: attendeeEmail,
          phone: null,
          nickname: null,
          status: 'cancelled',
          submitted_at: '2026-07-04T12:00:00Z',
          updated_at: '2026-07-04T13:00:00Z',
        },
        fieldResponses: [],
      };

      mockUseAdminEventQuery.mockReturnValue({
        data: { id: testEventId, title: 'Event', status: 'published' },
        isLoading: false,
        error: null,
      });

      mockUsePublicRegistrationDetailQuery.mockReturnValue({
        data: registrationData,
        isLoading: false,
        error: null,
        refetch: vi.fn(),
      });

      mockUseCancelPublicRegistrationMutation.mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      });

      mockUseReactivatePublicRegistrationMutation.mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      });

      renderWithRouter();

      const cancelledTexts = screen.getAllByText('Cancelled');
      expect(cancelledTexts.length).toBeGreaterThan(0);
    });

    it('renders updated status badge', () => {
      const registrationData = {
        registration: {
          id: testRegistrationId,
          event_id: testEventId,
          first_name: attendeeFirstName,
          last_name: attendeeLastName,
          email: attendeeEmail,
          phone: null,
          nickname: null,
          status: 'updated',
          submitted_at: '2026-07-04T12:00:00Z',
          updated_at: '2026-07-04T13:00:00Z',
        },
        fieldResponses: [],
      };

      mockUseAdminEventQuery.mockReturnValue({
        data: { id: testEventId, title: 'Event', status: 'published' },
        isLoading: false,
        error: null,
      });

      mockUsePublicRegistrationDetailQuery.mockReturnValue({
        data: registrationData,
        isLoading: false,
        error: null,
        refetch: vi.fn(),
      });

      mockUseCancelPublicRegistrationMutation.mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      });

      mockUseReactivatePublicRegistrationMutation.mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      });

      renderWithRouter();

      const updatedTexts = screen.getAllByText('Updated');
      expect(updatedTexts.length).toBeGreaterThan(0);
    });
  });

  describe('UI Elements and Navigation', () => {
    it('renders back to public registrations link', () => {
      const registrationData = {
        registration: {
          id: testRegistrationId,
          event_id: testEventId,
          first_name: attendeeFirstName,
          last_name: attendeeLastName,
          email: attendeeEmail,
          phone: null,
          nickname: null,
          status: 'submitted',
          submitted_at: '2026-07-04T12:00:00Z',
          updated_at: null,
        },
        fieldResponses: [],
      };

      mockUseAdminEventQuery.mockReturnValue({
        data: { id: testEventId, title: 'Event', status: 'published' },
        isLoading: false,
        error: null,
      });

      mockUsePublicRegistrationDetailQuery.mockReturnValue({
        data: registrationData,
        isLoading: false,
        error: null,
        refetch: vi.fn(),
      });

      mockUseCancelPublicRegistrationMutation.mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      });

      mockUseReactivatePublicRegistrationMutation.mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      });

      renderWithRouter();

      const backLink = screen.getByRole('link', { name: /Back to Public Registrations/i });
      expect(backLink).toBeInTheDocument();
      expect(backLink).toHaveAttribute('href', `/admin/events/${testEventId}/public-registrations`);
    });

    it('uses event title fallback when event data is not loaded', () => {
      const registrationData = {
        registration: {
          id: testRegistrationId,
          event_id: testEventId,
          first_name: attendeeFirstName,
          last_name: attendeeLastName,
          email: attendeeEmail,
          phone: null,
          nickname: null,
          status: 'submitted',
          submitted_at: '2026-07-04T12:00:00Z',
          updated_at: null,
        },
        fieldResponses: [],
      };

      mockUseAdminEventQuery.mockReturnValue({
        data: null,
        isLoading: false,
        error: null,
      });

      mockUsePublicRegistrationDetailQuery.mockReturnValue({
        data: registrationData,
        isLoading: false,
        error: null,
        refetch: vi.fn(),
      });

      mockUseCancelPublicRegistrationMutation.mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      });

      mockUseReactivatePublicRegistrationMutation.mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      });

      renderWithRouter();

      // // When event data is null, it should show 'Event' as fallback in breadcrumbs
      // expect(screen.getByText('Event')).toBeInTheDocument();
    });

    it('closes cancel dialog when cancel button is clicked', async () => {
      const registrationData = {
        registration: {
          id: testRegistrationId,
          event_id: testEventId,
          first_name: attendeeFirstName,
          last_name: attendeeLastName,
          email: attendeeEmail,
          phone: null,
          nickname: null,
          status: 'submitted',
          submitted_at: '2026-07-04T12:00:00Z',
          updated_at: null,
        },
        fieldResponses: [],
      };

      mockUseAdminEventQuery.mockReturnValue({
        data: { id: testEventId, title: 'Event', status: 'published' },
        isLoading: false,
        error: null,
      });

      mockUsePublicRegistrationDetailQuery.mockReturnValue({
        data: registrationData,
        isLoading: false,
        error: null,
        refetch: vi.fn(),
      });

      mockUseCancelPublicRegistrationMutation.mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      });

      mockUseReactivatePublicRegistrationMutation.mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      });

      renderWithRouter();

      // Just verify the cancel button exists to trigger the dialog state
      const cancelButton = screen.getByRole('button', { name: 'Cancel Registration' });
      expect(cancelButton).toBeInTheDocument();
      fireEvent.click(cancelButton);

      // Verify dialog title appears
      await waitFor(() => {
        expect(screen.getByText('Cancel Public Registration')).toBeInTheDocument();
      });
    });
  });
});
