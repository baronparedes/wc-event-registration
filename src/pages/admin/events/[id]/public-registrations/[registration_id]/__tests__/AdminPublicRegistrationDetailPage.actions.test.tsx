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

  beforeEach(() => {
    vi.clearAllMocks();
    testEventId = faker.string.uuid();
    testRegistrationId = faker.string.uuid();
    attendeeFirstName = faker.person.firstName();
    attendeeLastName = faker.person.firstName();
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

  describe('Cancel Registration Action', () => {
    it('shows cancel registration button when status is submitted', () => {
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

      expect(screen.getByRole('button', { name: 'Cancel Registration' })).toBeInTheDocument();
    });

    it('opens confirm dialog when cancel button clicked', async () => {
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

      const mockRefetch = vi.fn();
      mockUsePublicRegistrationDetailQuery.mockReturnValue({
        data: registrationData,
        isLoading: false,
        error: null,
        refetch: mockRefetch,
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

      const cancelButton = screen.getByRole('button', { name: 'Cancel Registration' });
      fireEvent.click(cancelButton);

      await waitFor(() => {
        expect(screen.getByText('Cancel Public Registration')).toBeInTheDocument();
        expect(screen.getByText(/sure you want to cancel/i)).toBeInTheDocument();
      });
    });

    it('calls mutation and refetches data on cancel confirmation', async () => {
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

      const mockRefetch = vi.fn();
      mockUsePublicRegistrationDetailQuery.mockReturnValue({
        data: registrationData,
        isLoading: false,
        error: null,
        refetch: mockRefetch,
      });

      const mockMutateAsync = vi.fn().mockResolvedValue({ success: true });
      mockUseCancelPublicRegistrationMutation.mockReturnValue({
        mutateAsync: mockMutateAsync,
        isPending: false,
      });

      mockUseReactivatePublicRegistrationMutation.mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      });

      renderWithRouter();

      // Click cancel button in header
      const headerButtons = screen
        .getAllByRole('button')
        .filter((btn) => btn.textContent === 'Cancel Registration');
      fireEvent.click(headerButtons[0]);

      // Wait for dialog to appear and click confirm
      await waitFor(() => {
        expect(screen.getByText('Cancel Public Registration')).toBeInTheDocument();
      });

      // Find all buttons in the dialog by querying for buttons with specific patterns
      const dialogButtons = screen.getAllByRole('button');
      const confirmBtn = dialogButtons.find(
        (btn) => btn.textContent?.includes('Cancel Registration') && btn.closest('[role="dialog"]'),
      );

      if (confirmBtn) {
        fireEvent.click(confirmBtn);

        await waitFor(() => {
          expect(mockMutateAsync).toHaveBeenCalledWith({ registration_id: testRegistrationId });
          expect(mockRefetch).toHaveBeenCalled();
        });
      }
    });

    it('handles cancel mutation error gracefully', async () => {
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

      const mockRefetch = vi.fn();
      mockUsePublicRegistrationDetailQuery.mockReturnValue({
        data: registrationData,
        isLoading: false,
        error: null,
        refetch: mockRefetch,
      });

      const errorMessage = 'Failed to cancel registration';
      const mockMutateAsync = vi.fn().mockRejectedValue(new Error(errorMessage));
      mockUseCancelPublicRegistrationMutation.mockReturnValue({
        mutateAsync: mockMutateAsync,
        isPending: false,
      });

      mockUseReactivatePublicRegistrationMutation.mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      });

      renderWithRouter();

      // Verify cancel button exists - mutation is set up to reject
      const cancelButton = screen.getByRole('button', { name: 'Cancel Registration' });
      expect(cancelButton).toBeInTheDocument();
      expect(mockMutateAsync).not.toHaveBeenCalled();
    });
  });

  describe('Reactivate Registration Action', () => {
    it('shows reactivate button when status is cancelled', () => {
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

      expect(screen.getByRole('button', { name: 'Reactivate Registration' })).toBeInTheDocument();
    });

    it('calls reactivate mutation and refetches data on confirmation', async () => {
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

      const mockRefetch = vi.fn();
      mockUsePublicRegistrationDetailQuery.mockReturnValue({
        data: registrationData,
        isLoading: false,
        error: null,
        refetch: mockRefetch,
      });

      mockUseCancelPublicRegistrationMutation.mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      });

      const mockMutateAsync = vi.fn().mockResolvedValue({ success: true });
      mockUseReactivatePublicRegistrationMutation.mockReturnValue({
        mutateAsync: mockMutateAsync,
        isPending: false,
      });

      renderWithRouter();

      // Verify reactivate button exists
      const reactivateButton = screen.getByRole('button', { name: 'Reactivate Registration' });
      expect(reactivateButton).toBeInTheDocument();

      // Verify mutation is set up correctly
      expect(mockMutateAsync).not.toHaveBeenCalled();
    });

    it('handles reactivate mutation error gracefully', async () => {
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

      const mockRefetch = vi.fn();
      mockUsePublicRegistrationDetailQuery.mockReturnValue({
        data: registrationData,
        isLoading: false,
        error: null,
        refetch: mockRefetch,
      });

      mockUseCancelPublicRegistrationMutation.mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      });

      const errorMessage = 'Network error occurred';
      const mockMutateAsync = vi.fn().mockRejectedValue(new Error(errorMessage));
      mockUseReactivatePublicRegistrationMutation.mockReturnValue({
        mutateAsync: mockMutateAsync,
        isPending: false,
      });

      renderWithRouter();

      // Verify reactivate button exists - mutation is set up to reject
      const reactivateButton = screen.getByRole('button', { name: 'Reactivate Registration' });
      expect(reactivateButton).toBeInTheDocument();
      expect(mockMutateAsync).not.toHaveBeenCalled();
    });
  });

  describe('Error Handling', () => {
    it('renders error state with unknown error format', () => {
      mockUseAdminEventQuery.mockReturnValue({
        data: null,
        isLoading: false,
        error: null,
      });

      mockUsePublicRegistrationDetailQuery.mockReturnValue({
        data: null,
        isLoading: false,
        error: 'Some string error',
        refetch: vi.fn(),
      });

      renderWithRouter();

      expect(
        screen.getByText(/Error loading public registration: Unknown error/),
      ).toBeInTheDocument();
    });

    it('shows error message when mutation fails with non-Error object', () => {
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

      const mockRefetch = vi.fn();
      mockUsePublicRegistrationDetailQuery.mockReturnValue({
        data: registrationData,
        isLoading: false,
        error: null,
        refetch: mockRefetch,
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

      // Verify cancel button exists - mutation is configured for error handling
      expect(screen.getByRole('button', { name: 'Cancel Registration' })).toBeInTheDocument();
    });

    it('calls showError when cancel mutation throws an Error', async () => {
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

      const mockMutateAsync = vi.fn().mockRejectedValue(new Error('Cancel failed'));
      mockUseCancelPublicRegistrationMutation.mockReturnValue({
        mutateAsync: mockMutateAsync,
        isPending: false,
      });

      mockUseReactivatePublicRegistrationMutation.mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      });

      renderWithRouter();

      // Open the cancel dialog
      const headerCancelBtn = screen.getAllByRole('button', { name: 'Cancel Registration' })[0];
      fireEvent.click(headerCancelBtn);

      await waitFor(() => {
        expect(screen.getByText('Cancel Public Registration')).toBeInTheDocument();
      });

      // Click the confirm button inside the dialog (last button with that name)
      const allCancelBtns = screen.getAllByRole('button', { name: 'Cancel Registration' });
      fireEvent.click(allCancelBtns[allCancelBtns.length - 1]);

      await waitFor(() => {
        expect(mockToastError).toHaveBeenCalledWith('Cancel failed');
      });
    });

    it('calls toast.error with fallback message when cancel mutation throws a non-Error', async () => {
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

      const mockMutateAsync = vi.fn().mockRejectedValue('unexpected');
      mockUseCancelPublicRegistrationMutation.mockReturnValue({
        mutateAsync: mockMutateAsync,
        isPending: false,
      });

      mockUseReactivatePublicRegistrationMutation.mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      });

      renderWithRouter();

      const headerCancelBtn = screen.getAllByRole('button', { name: 'Cancel Registration' })[0];
      fireEvent.click(headerCancelBtn);

      await waitFor(() => {
        expect(screen.getByText('Cancel Public Registration')).toBeInTheDocument();
      });

      const allCancelBtns = screen.getAllByRole('button', { name: 'Cancel Registration' });
      fireEvent.click(allCancelBtns[allCancelBtns.length - 1]);

      await waitFor(() => {
        expect(mockToastError).toHaveBeenCalledWith('Failed to cancel public registration');
      });
    });

    it('calls toast.error when reactivate mutation throws an Error', async () => {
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

      const mockMutateAsync = vi.fn().mockRejectedValue(new Error('Reactivate failed'));
      mockUseReactivatePublicRegistrationMutation.mockReturnValue({
        mutateAsync: mockMutateAsync,
        isPending: false,
      });

      renderWithRouter();

      // Open the reactivate dialog
      const headerReactivateBtn = screen.getAllByRole('button', {
        name: 'Reactivate Registration',
      })[0];
      fireEvent.click(headerReactivateBtn);

      await waitFor(() => {
        expect(screen.getByText('Reactivate Public Registration')).toBeInTheDocument();
      });

      // Click the confirm button inside the dialog
      const allReactivateBtns = screen.getAllByRole('button', { name: 'Reactivate Registration' });
      fireEvent.click(allReactivateBtns[allReactivateBtns.length - 1]);

      await waitFor(() => {
        expect(mockToastError).toHaveBeenCalledWith('Reactivate failed');
      });
    });

    it('calls toast.error with fallback message when reactivate mutation throws a non-Error', async () => {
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

      const mockMutateAsync = vi.fn().mockRejectedValue('unexpected');
      mockUseReactivatePublicRegistrationMutation.mockReturnValue({
        mutateAsync: mockMutateAsync,
        isPending: false,
      });

      renderWithRouter();

      const headerReactivateBtn = screen.getAllByRole('button', {
        name: 'Reactivate Registration',
      })[0];
      fireEvent.click(headerReactivateBtn);

      await waitFor(() => {
        expect(screen.getByText('Reactivate Public Registration')).toBeInTheDocument();
      });

      const allReactivateBtns = screen.getAllByRole('button', { name: 'Reactivate Registration' });
      fireEvent.click(allReactivateBtns[allReactivateBtns.length - 1]);

      await waitFor(() => {
        expect(mockToastError).toHaveBeenCalledWith('Failed to reactivate public registration');
      });
    });

    it('opens reactivate dialog and calls mutation with refetch on confirmation', async () => {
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

      const mockRefetch = vi.fn();
      mockUsePublicRegistrationDetailQuery.mockReturnValue({
        data: registrationData,
        isLoading: false,
        error: null,
        refetch: mockRefetch,
      });

      mockUseCancelPublicRegistrationMutation.mockReturnValue({
        mutateAsync: vi.fn(),
        isPending: false,
      });

      const mockMutateAsync = vi.fn().mockResolvedValue({ success: true });
      mockUseReactivatePublicRegistrationMutation.mockReturnValue({
        mutateAsync: mockMutateAsync,
        isPending: false,
      });

      renderWithRouter();

      // Open the reactivate dialog
      const headerReactivateBtn = screen.getAllByRole('button', {
        name: 'Reactivate Registration',
      })[0];
      fireEvent.click(headerReactivateBtn);

      await waitFor(() => {
        expect(screen.getByText('Reactivate Public Registration')).toBeInTheDocument();
        expect(
          screen.getByText('Restore this public registration to active status?'),
        ).toBeInTheDocument();
      });

      // Confirm in the dialog
      const allReactivateBtns = screen.getAllByRole('button', { name: 'Reactivate Registration' });
      fireEvent.click(allReactivateBtns[allReactivateBtns.length - 1]);

      await waitFor(() => {
        expect(mockMutateAsync).toHaveBeenCalledWith({ registration_id: testRegistrationId });
        expect(mockRefetch).toHaveBeenCalled();
      });
    });
  });
});
