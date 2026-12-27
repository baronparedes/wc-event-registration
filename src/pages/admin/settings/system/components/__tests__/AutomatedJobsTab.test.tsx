import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DEFAULT_APP_SETTINGS } from '@/lib/domain/app-settings';

import { AutomatedJobsTab } from '../AutomatedJobsTab';

const mocks = vi.hoisted(() => ({
  updateMutateAsync: vi.fn(),
  updateIsPending: false,
  sendForecastMutateAsync: vi.fn(),
  sendForecastIsPending: false,
  sendRecruitmentRemindersMutateAsync: vi.fn(),
  sendRecruitmentRemindersIsPending: false,
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

vi.mock('@/hooks/domain/app-settings', () => ({
  useUpdateAppSettingMutation: () => ({
    mutateAsync: mocks.updateMutateAsync,
    isPending: mocks.updateIsPending,
  }),
}));

vi.mock('@/hooks/domain/auth', () => ({
  useRbacRolesQuery: () => ({
    data: undefined,
    isLoading: false,
    error: null,
  }),
}));

vi.mock('@/hooks/domain/hub-calendar', () => ({
  useSendUpcomingSundayForecastMutation: () => ({
    mutateAsync: mocks.sendForecastMutateAsync,
    isPending: mocks.sendForecastIsPending,
  }),
  useSendUpcomingRecruitmentRemindersMutation: () => ({
    mutateAsync: mocks.sendRecruitmentRemindersMutateAsync,
    isPending: mocks.sendRecruitmentRemindersIsPending,
  }),
}));

const baseForecastResponse = {
  success: true,
  forecast: {
    sundayDate: '2026-12-20',
    ordinalLabel: '3rd Sunday',
    overallTurnupRate: 84,
    totalScheduled: 30,
    totalExcused: 2,
    totalActivePool: 28,
    totalExpected: 24,
  },
  brief: { summary: 'All slots healthy.', keyHighlights: [], usedAi: true },
  recipientRoles: ['OIC'],
  broadcastId: 'notif-1',
  pushDeliveries: 2,
  emailDeliveries: 1,
};

describe('AutomatedJobsTab', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.updateIsPending = false;
    mocks.sendForecastIsPending = false;
    mocks.sendRecruitmentRemindersIsPending = false;
    mocks.updateMutateAsync.mockResolvedValue({});
    mocks.sendForecastMutateAsync.mockResolvedValue(baseForecastResponse);
    mocks.sendRecruitmentRemindersMutateAsync.mockResolvedValue({
      success: true,
      skipped: false,
      sundayDate: '2027-01-03',
      sundayLabel: 'Sunday, January 3, 2027',
      totalActivities: 3,
      unassignedCount: 1,
      recipientRoles: ['vmt', 'admin', 'super_admin'],
      applicantEmails: 3,
      coachEmails: 1,
      digestEmails: 2,
      emailDeliveries: 6,
      pushDeliveries: 2,
      digestBroadcastId: 'notif-rec-1',
    });
  });

  it('toggles debrief and forecast roles off, shows validation errors when empty, and re-enables valid submission', async () => {
    const user = userEvent.setup();
    render(<AutomatedJobsTab settings={DEFAULT_APP_SETTINGS} />);

    const debriefForm = screen
      .getByText('Weekly Sunday Executive Debrief Recipients')
      .closest('form')!;
    const forecastForm = screen
      .getByText('Upcoming Sunday Schedule & Forecast Recipients')
      .closest('form')!;

    // Uncheck the only selected role (OIC) on both forms to cover removal filter + validation error UI
    await user.click(within(debriefForm).getByLabelText('OIC'));
    await waitFor(() => {
      expect(within(debriefForm).getByText(/at least one/i)).toBeInTheDocument();
    });

    await user.click(within(forecastForm).getByLabelText('OIC'));
    await waitFor(() => {
      expect(within(forecastForm).getByText(/at least one/i)).toBeInTheDocument();
    });

    // Select Admin on both forms so forms become valid again
    await user.click(within(debriefForm).getByLabelText('Admin'));
    await user.click(within(debriefForm).getByRole('button', { name: /save changes/i }));
    await waitFor(() => {
      expect(mocks.updateMutateAsync).toHaveBeenCalledWith({
        key: 'weekly_debrief_config',
        value: { recipient_roles: ['admin'] },
      });
    });
    expect(toast.success).toHaveBeenCalledWith('Weekly Sunday debrief recipients saved');

    await user.click(within(forecastForm).getByLabelText('Admin'));
    await user.click(within(forecastForm).getByRole('button', { name: /save changes/i }));
    await waitFor(() => {
      expect(mocks.updateMutateAsync).toHaveBeenCalledWith({
        key: 'upcoming_sunday_forecast_config',
        value: { recipient_roles: ['admin'] },
      });
    });
    expect(toast.success).toHaveBeenCalledWith('Upcoming Sunday forecast recipients saved');
  });

  it('shows error toasts for Error and non-Error failures when saving settings', async () => {
    const user = userEvent.setup();
    render(<AutomatedJobsTab settings={DEFAULT_APP_SETTINGS} />);

    const debriefForm = screen
      .getByText('Weekly Sunday Executive Debrief Recipients')
      .closest('form')!;
    const forecastForm = screen
      .getByText('Upcoming Sunday Schedule & Forecast Recipients')
      .closest('form')!;

    // Debrief save Error instance
    mocks.updateMutateAsync.mockRejectedValueOnce(new Error('Debrief network failure'));
    await user.click(within(debriefForm).getByLabelText('Admin'));
    await user.click(within(debriefForm).getByRole('button', { name: /save changes/i }));
    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Debrief network failure');
    });

    // Debrief save non-Error fallback
    mocks.updateMutateAsync.mockRejectedValueOnce('unexpected');
    await user.click(within(debriefForm).getByRole('button', { name: /save changes/i }));
    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Failed to save automated job settings');
    });

    // Forecast save Error instance
    mocks.updateMutateAsync.mockRejectedValueOnce(new Error('Forecast network failure'));
    await user.click(within(forecastForm).getByLabelText('Admin'));
    await user.click(within(forecastForm).getByRole('button', { name: /save changes/i }));
    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Forecast network failure');
    });

    // Forecast save non-Error fallback
    mocks.updateMutateAsync.mockRejectedValueOnce('unexpected');
    await user.click(within(forecastForm).getByRole('button', { name: /save changes/i }));
    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Failed to save forecast recipient settings');
    });
  });

  it('supports cancelling manual forecast send, singular/plural delivery toasts, and error toasts', async () => {
    const user = userEvent.setup();
    render(<AutomatedJobsTab settings={DEFAULT_APP_SETTINGS} />);

    // Open and cancel confirm dialog
    await user.click(screen.getByRole('button', { name: /send forecast now/i }));
    expect(screen.getByText('Send Upcoming Sunday Forecast?')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /cancel/i }));
    await waitFor(() => {
      expect(screen.queryByText('Send Upcoming Sunday Forecast?')).not.toBeInTheDocument();
    });

    // Singular email count (emailDeliveries === 1)
    mocks.sendForecastMutateAsync.mockResolvedValueOnce({
      ...baseForecastResponse,
      emailDeliveries: 1,
      pushDeliveries: 2,
    });
    await user.click(screen.getByRole('button', { name: /send forecast now/i }));
    await user.click(screen.getByRole('button', { name: /^send forecast$/i }));
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith('Forecast sent for 2026-12-20 (1 email, 2 push)');
    });

    // Error instance on manual send
    mocks.sendForecastMutateAsync.mockRejectedValueOnce(new Error('Dispatch failed'));
    await user.click(screen.getByRole('button', { name: /send forecast now/i }));
    await user.click(screen.getByRole('button', { name: /^send forecast$/i }));
    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Dispatch failed');
    });

    // Non-Error fallback on manual send
    mocks.sendForecastMutateAsync.mockRejectedValueOnce('unknown');
    await user.click(screen.getByRole('button', { name: /^send forecast$/i }));
    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(
        'Failed to send upcoming Sunday forecast notification',
      );
    });
  });

  it('saves recruitment reminder settings and supports manual send reminders flow', async () => {
    const user = userEvent.setup();
    render(<AutomatedJobsTab settings={DEFAULT_APP_SETTINGS} />);

    const recruitmentForm = screen
      .getByText('Upcoming Recruitment Activities Reminders')
      .closest('form')!;

    await user.click(
      within(recruitmentForm).getByLabelText(/enable automated friday 9:00 am reminders/i),
    );
    await user.click(within(recruitmentForm).getByLabelText('OIC'));
    await user.click(within(recruitmentForm).getByLabelText('Admin'));
    await user.click(within(recruitmentForm).getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(mocks.updateMutateAsync).toHaveBeenCalledWith({
        key: 'upcoming_recruitment_reminders_config',
        value: {
          enabled: false,
          recipient_roles: ['vmt', 'super_admin', 'OIC'],
        },
      });
    });
    expect(toast.success).toHaveBeenCalledWith('Upcoming recruitment reminder settings saved');

    // Save error paths
    mocks.updateMutateAsync.mockRejectedValueOnce(new Error('Recruitment save failed'));
    await user.click(within(recruitmentForm).getByLabelText('Admin'));
    await user.click(within(recruitmentForm).getByRole('button', { name: /save changes/i }));
    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Recruitment save failed');
    });

    mocks.updateMutateAsync.mockRejectedValueOnce('unknown');
    await user.click(within(recruitmentForm).getByRole('button', { name: /save changes/i }));
    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(
        'Failed to save upcoming recruitment reminder settings',
      );
    });

    // Open and cancel confirm dialog
    await user.click(screen.getByRole('button', { name: /send reminders now/i }));
    expect(screen.getByText('Send Upcoming Recruitment Reminders?')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /cancel/i }));
    await waitFor(() => {
      expect(screen.queryByText('Send Upcoming Recruitment Reminders?')).not.toBeInTheDocument();
    });

    // Successful send
    await user.click(screen.getByRole('button', { name: /send reminders now/i }));
    await user.click(screen.getByRole('button', { name: /^send reminders$/i }));

    await waitFor(() => {
      expect(mocks.sendRecruitmentRemindersMutateAsync).toHaveBeenCalledWith({ force: true });
      expect(toast.success).toHaveBeenCalledWith(
        'Recruitment reminders sent for 2027-01-03 (3 sessions, 6 emails, 2 push)',
      );
    });

    // Skipped send (0 upcoming sessions)
    mocks.sendRecruitmentRemindersMutateAsync.mockResolvedValueOnce({
      success: true,
      skipped: true,
      reason: 'no_upcoming_activities',
      sundayDate: '2027-01-03',
      sundayLabel: 'Sunday, January 3, 2027',
      totalActivities: 0,
      unassignedCount: 0,
      recipientRoles: ['vmt'],
      applicantEmails: 0,
      coachEmails: 0,
      digestEmails: 0,
      emailDeliveries: 0,
      pushDeliveries: 0,
      digestBroadcastId: null,
    });
    await user.click(screen.getByRole('button', { name: /send reminders now/i }));
    await user.click(screen.getByRole('button', { name: /^send reminders$/i }));
    await waitFor(() => {
      expect(toast.info).toHaveBeenCalledWith(
        'No upcoming scheduled recruitment sessions found for 2027-01-03.',
      );
    });

    // Error paths on manual send
    mocks.sendRecruitmentRemindersMutateAsync.mockRejectedValueOnce(new Error('Reminder error'));
    await user.click(screen.getByRole('button', { name: /send reminders now/i }));
    await user.click(screen.getByRole('button', { name: /^send reminders$/i }));
    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Reminder error');
    });

    mocks.sendRecruitmentRemindersMutateAsync.mockRejectedValueOnce('unknown');
    await user.click(screen.getByRole('button', { name: /^send reminders$/i }));
    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Failed to send upcoming recruitment reminders');
    });
  });

  it('renders Saving... indicators while settings mutations are pending', () => {
    mocks.updateIsPending = true;
    render(<AutomatedJobsTab settings={DEFAULT_APP_SETTINGS} />);

    expect(screen.getAllByRole('button', { name: /saving\.\.\./i })).toHaveLength(3);
  });
});
