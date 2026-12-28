import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DEFAULT_APP_SETTINGS } from '@/lib/domain/app-settings';

import { AdminSystemSettingsPage } from '../index';

const mockMutateAsync = vi.fn();
const mockSendForecastMutateAsync = vi.fn();

const mockAppSettingsQueryState: {
  data: typeof DEFAULT_APP_SETTINGS | undefined;
  isLoading: boolean;
  isError: boolean;
  error: Error | null;
} = {
  data: DEFAULT_APP_SETTINGS,
  isLoading: false,
  isError: false,
  error: null,
};

vi.mock('@/hooks/domain/app-settings', () => ({
  useAppSettingsQuery: () => mockAppSettingsQueryState,
  useUpdateAppSettingMutation: () => ({
    mutateAsync: mockMutateAsync,
    isPending: false,
  }),
}));

vi.mock('@/hooks/domain/hub-calendar', () => ({
  useSendUpcomingSundayForecastMutation: () => ({
    mutateAsync: mockSendForecastMutateAsync,
    isPending: false,
  }),
  useSendUpcomingRecruitmentRemindersMutation: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
  }),
}));

vi.mock('@/hooks/domain/auth', () => ({
  useAdminAuthQuery: () => ({
    role: 'admin',
    permissions: ['canWriteAdminData'],
    can: () => true,
  }),
  useRbacRolesQuery: () => ({
    data: undefined,
    isLoading: false,
    error: null,
  }),
}));

describe('AdminSystemSettingsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAppSettingsQueryState.data = DEFAULT_APP_SETTINGS;
    mockAppSettingsQueryState.isLoading = false;
    mockAppSettingsQueryState.isError = false;
    mockAppSettingsQueryState.error = null;
    mockMutateAsync.mockResolvedValue({});
    mockSendForecastMutateAsync.mockResolvedValue({
      success: true,
      forecast: {
        sundayDate: '2026-12-20',
        ordinalLabel: '3rd Sunday',
        overallTurnupRate: 80,
        totalScheduled: 100,
        totalExcused: 5,
        totalActivePool: 95,
        totalExpected: 76,
      },
      brief: { summary: 'Ready', keyHighlights: [], usedAi: true },
      recipientRoles: ['OIC'],
      broadcastId: 'notif-1',
      pushDeliveries: 2,
      emailDeliveries: 4,
    });
  });

  it('renders staffing & forecast tab by default and switches between tabs', async () => {
    const user = userEvent.setup();

    render(
      <MemoryRouter>
        <AdminSystemSettingsPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: 'System & Service Settings' })).toBeInTheDocument();
    expect(screen.getByText('Volunteer Staffing Targets by Service Slot')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Scoring & Leave Policy' }));
    expect(screen.getByText('Attendance Commitment Scoring Weights')).toBeInTheDocument();
    expect(screen.getByText('Volunteer Long Leave Policy')).toBeInTheDocument();
    expect(screen.getByText('Long Leave Notification Recipients')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Roles & Time Slots' }));
    expect(screen.getByText('Sunday Service Time Slots')).toBeInTheDocument();
    expect(screen.getByText('Volunteer Ministry Roles')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Automated Jobs' }));
    expect(screen.getByText('Weekly Sunday Executive Debrief Recipients')).toBeInTheDocument();
    expect(screen.getByText('Upcoming Sunday Schedule & Forecast Recipients')).toBeInTheDocument();
  });

  it('submits updated weekly debrief recipient roles from Automated Jobs tab', async () => {
    const user = userEvent.setup();

    render(
      <MemoryRouter>
        <AdminSystemSettingsPage />
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('tab', { name: 'Automated Jobs' }));
    const debriefForm = screen
      .getByText('Weekly Sunday Executive Debrief Recipients')
      .closest('form')!;
    await user.click(within(debriefForm).getByLabelText('Admin'));
    await user.click(within(debriefForm).getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(mockMutateAsync).toHaveBeenCalledWith({
        key: 'weekly_debrief_config',
        value: { recipient_roles: ['OIC', 'admin'] },
      });
    });
  });

  it('submits updated upcoming Sunday forecast recipients and triggers manual send', async () => {
    const user = userEvent.setup();

    render(
      <MemoryRouter>
        <AdminSystemSettingsPage />
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('tab', { name: 'Automated Jobs' }));
    const forecastForm = screen
      .getByText('Upcoming Sunday Schedule & Forecast Recipients')
      .closest('form')!;
    await user.click(within(forecastForm).getByLabelText('Admin'));
    await user.click(within(forecastForm).getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(mockMutateAsync).toHaveBeenCalledWith({
        key: 'upcoming_sunday_forecast_config',
        value: { recipient_roles: ['OIC', 'admin'] },
      });
    });

    await user.click(within(forecastForm).getByRole('button', { name: /send forecast now/i }));
    await user.click(screen.getByRole('button', { name: /^send forecast$/i }));

    await waitFor(() => {
      expect(mockSendForecastMutateAsync).toHaveBeenCalledWith({});
    });
  });

  it('submits updated scoring weights and long leave policy from Scoring & Leave tab', async () => {
    const user = userEvent.setup();

    render(
      <MemoryRouter>
        <AdminSystemSettingsPage />
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('tab', { name: 'Scoring & Leave Policy' }));
    const minWeeksInput = screen.getByLabelText('Minimum Leave Duration (Weeks)');
    fireEvent.change(minWeeksInput, { target: { value: '5' } });
    await user.click(screen.getByLabelText('Admin'));
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(mockMutateAsync).toHaveBeenCalledWith({
        key: 'long_leave_policy',
        value: {
          min_weeks: 5,
          min_days: 35,
          require_sunday_dates: true,
          notification_recipient_roles: ['OIC', 'admin'],
        },
      });
    });
  });

  it('archives and restores a time slot in the Roles & Time Slots tab', async () => {
    const user = userEvent.setup();

    render(
      <MemoryRouter>
        <AdminSystemSettingsPage />
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('tab', { name: 'Roles & Time Slots' }));
    await user.click(screen.getByRole('button', { name: 'Archive time slot 3PM' }));

    const archivedToggle = screen.getByRole('button', { name: /Archived Time Slots \(1\)/i });
    expect(archivedToggle).toBeInTheDocument();

    await user.click(archivedToggle);
    expect(screen.getByRole('button', { name: 'Restore time slot 3PM' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Restore time slot 3PM' }));
    expect(screen.queryByRole('button', { name: /Archived Time Slots/i })).not.toBeInTheDocument();
  });

  it('renders loading and error states cleanly', () => {
    mockAppSettingsQueryState.data = undefined;
    mockAppSettingsQueryState.isLoading = true;
    const { rerender } = render(
      <MemoryRouter>
        <AdminSystemSettingsPage />
      </MemoryRouter>,
    );
    expect(
      screen.queryByText('Volunteer Staffing Targets by Service Slot'),
    ).not.toBeInTheDocument();

    mockAppSettingsQueryState.isLoading = false;
    mockAppSettingsQueryState.isError = true;
    mockAppSettingsQueryState.error = new Error('Database unreachable');
    rerender(
      <MemoryRouter>
        <AdminSystemSettingsPage />
      </MemoryRouter>,
    );
    expect(screen.getByText('Failed to load system settings')).toBeInTheDocument();
    expect(screen.getByText('Database unreachable')).toBeInTheDocument();
  });
});
