import { faker } from '@faker-js/faker';
import { render, screen } from '@testing-library/react';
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

  describe('Field Response Formatting', () => {
    it('formats multi_select_toggle field responses with object structure', () => {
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
        fieldResponses: [
          {
            field_id: 'f1',
            field_name: 'preferences',
            field_label: 'Preferences',
            field_type: 'multi_select_toggle',
            answer: { coffee: true, tea: false, juice: 'maybe' },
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

      expect(screen.getByText('coffee: Yes, tea: No, juice: maybe')).toBeInTheDocument();
    });

    it('formats boolean field responses', () => {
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
        fieldResponses: [
          {
            field_id: 'f1',
            field_name: 'attend',
            field_label: 'Will Attend',
            field_type: 'boolean',
            answer: true,
          },
          {
            field_id: 'f2',
            field_name: 'paid',
            field_label: 'Already Paid',
            field_type: 'boolean',
            answer: false,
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

      const yesTexts = screen.getAllByText('Yes');
      const noTexts = screen.getAllByText('No');
      expect(yesTexts.length).toBeGreaterThan(0);
      expect(noTexts.length).toBeGreaterThan(0);
    });

    it('formats multi_select and checkbox field responses as comma-separated lists', () => {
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
        fieldResponses: [
          {
            field_id: 'f1',
            field_name: 'sports',
            field_label: 'Sports',
            field_type: 'multi_select',
            answer: ['Soccer', 'Basketball', 'Tennis'],
          },
          {
            field_id: 'f2',
            field_name: 'toppings',
            field_label: 'Pizza Toppings',
            field_type: 'checkbox',
            answer: ['Pepperoni', 'Mushrooms'],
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

      expect(screen.getByText('Soccer, Basketball, Tennis')).toBeInTheDocument();
      expect(screen.getByText('Pepperoni, Mushrooms')).toBeInTheDocument();
    });

    it('handles null and undefined field responses', () => {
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
        fieldResponses: [
          {
            field_id: 'f1',
            field_name: 'optional',
            field_label: 'Optional Field',
            field_type: 'text',
            answer: null,
          },
          {
            field_id: 'f2',
            field_name: 'undefined_field',
            field_label: 'Undefined Field',
            field_type: 'text',
            answer: undefined,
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

      const dashElements = screen.getAllByText('—');
      expect(dashElements.length).toBeGreaterThanOrEqual(2);
    });
  });

  describe('formatAnswer edge cases', () => {
    function setupWithFieldResponses(fieldResponses: object[]) {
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
        fieldResponses,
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
    }

    it('formats multi_select_toggle with non-object answer as plain string', () => {
      setupWithFieldResponses([
        {
          field_id: 'f1',
          field_name: 'toggle',
          field_label: 'Toggle Field',
          field_type: 'multi_select_toggle',
          answer: 'raw string value',
        },
      ]);

      expect(screen.getByText('raw string value')).toBeInTheDocument();
    });

    it('renders default status badge for unknown registration status', () => {
      const registrationData = {
        registration: {
          id: testRegistrationId,
          event_id: testEventId,
          first_name: attendeeFirstName,
          last_name: attendeeLastName,
          email: attendeeEmail,
          phone: null,
          nickname: null,
          status: 'pending',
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

      // The default badge renders the raw status string
      expect(screen.getByText('pending')).toBeInTheDocument();
    });

    it('hides write actions for slod users', () => {
      mockUseAdminAuthQuery.mockReturnValue({
        data: {
          isAuthenticated: true,
          session: null,
          adminRole: 'slod',
          permissions: ['canReadAdminData'],
        },
        isLoading: false,
      });

      mockUseAdminEventQuery.mockReturnValue({
        data: { id: testEventId, title: 'Event', status: 'published' },
        isLoading: false,
        error: null,
      });

      mockUsePublicRegistrationDetailQuery.mockReturnValue({
        data: {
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
        },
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

      expect(screen.queryByRole('button', { name: 'Cancel Registration' })).not.toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: 'Reactivate Registration' }),
      ).not.toBeInTheDocument();
    });
  });
});
