import { faker } from '@faker-js/faker';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useAppSettingsQuery } from '@/hooks/domain/app-settings';
import { useAdminAuthQuery } from '@/hooks/domain/auth';
import type { MemberScheduleEntry, TimeSlot } from '@/hooks/domain/members';
import { DEFAULT_APP_SETTINGS } from '@/lib/domain/app-settings';
import type { ExcusedMemberMap, MilestoneEntry } from '@/lib/domain/hub-calendar';
import type { AdminMember } from '@/lib/domain/members';
import {
  mockApplication,
  mockTransaction,
} from '@/pages/admin/recruitment/__tests__/testDetailDialogHelpers';

import { SelectedDateDetails } from '../SelectedDateDetails';

const mockFetchRecruitmentSettings = vi.fn();
const mockFetchAdminRecruitmentApplicationDetail = vi.fn();

vi.mock('@/lib/domain/recruitment', async () => {
  const actual = await vi.importActual<Record<string, unknown>>('@/lib/domain/recruitment');
  return {
    ...actual,
    fetchRecruitmentSettings: (...args: unknown[]) => mockFetchRecruitmentSettings(...args),
    fetchAdminRecruitmentApplicationDetail: (...args: unknown[]) =>
      mockFetchAdminRecruitmentApplicationDetail(...args),
  };
});

vi.mock('@/lib/infrastructure', async () => {
  const actual = await vi.importActual<Record<string, unknown>>('@/lib/infrastructure');
  return {
    ...actual,
    ensureResourcesReady: vi.fn(() => Promise.resolve()),
  };
});

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('@/hooks/domain/app-settings', () => ({
  useAppSettingsQuery: vi.fn(() => ({
    data: DEFAULT_APP_SETTINGS,
  })),
}));

vi.mock('@/hooks/domain/members', () => ({
  useMemberAvatarQuery: vi.fn(() => ({ data: null })),
}));

vi.mock('@/hooks/domain/auth', () => ({
  useAdminAuthQuery: vi.fn(() => ({
    role: 'admin',
    permissions: ['canWriteAdminData'],
    can: () => true,
  })),
}));

const mockSendForecastMutateAsync = vi.fn();
const mockSendRecruitmentRemindersMutateAsync = vi.fn();

vi.mock('@/hooks/domain/hub-calendar', () => ({
  useRecommendStandInQuery: vi.fn(() => ({
    data: null,
    isFetching: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
  })),
  useSendUpcomingSundayForecastMutation: vi.fn(() => ({
    mutateAsync: mockSendForecastMutateAsync,
    isPending: false,
  })),
  useSendUpcomingRecruitmentRemindersMutation: vi.fn(() => ({
    mutateAsync: mockSendRecruitmentRemindersMutateAsync,
    isPending: false,
  })),
}));

const firstName1 = faker.person.firstName();
const lastName1 = faker.person.lastName();
const firstName2 = faker.person.firstName();
const lastName2 = faker.person.lastName();

const mockMember1: AdminMember = {
  id: 'm1',
  member_id: 'MEM-001',
  avatar_object_key: null,
  is_active: true,
  first_name: firstName1,
  last_name: lastName1,
  nickname: faker.person.firstName(),
  full_name: `${firstName1} ${lastName1}`,
  email: faker.internet.exampleEmail({ firstName: firstName1, lastName: lastName1 }),
  phone: '123-456',
  date_of_birth: '1990-05-15',
  role: 'Usher',
  category: 'adult',
  created_at: '2025-01-01',
  updated_at: '2025-01-01',
  extra_metadata: {},
  notes: [],
};

const mockMember2: AdminMember = {
  id: 'm2',
  member_id: 'MEM-002',
  avatar_object_key: null,
  is_active: true,
  first_name: firstName2,
  last_name: lastName2,
  nickname: faker.person.firstName(),
  full_name: `${firstName2} ${lastName2}`,
  email: faker.internet.exampleEmail({ firstName: firstName2, lastName: lastName2 }),
  phone: '654-321',
  date_of_birth: '1992-08-20',
  role: 'Greeter',
  category: 'adult',
  created_at: '2025-01-01',
  updated_at: '2025-01-01',
  extra_metadata: {},
  notes: [],
};

const entry1: MemberScheduleEntry = {
  member: mockMember1,
  sundayKey: 'third_sunday',
  timeSlots: ['9AM', '12NN'],
};

const entry2: MemberScheduleEntry = {
  member: mockMember2,
  sundayKey: 'third_sunday',
  timeSlots: ['9AM'],
};

const entriesByTimeSlot: Record<TimeSlot, MemberScheduleEntry[]> = {
  '9AM': [entry1, entry2],
  '12NN': [entry1],
  '3PM': [],
};

describe('SelectedDateDetails interactions & forecast', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useAppSettingsQuery).mockReturnValue({
      data: DEFAULT_APP_SETTINGS,
    } as ReturnType<typeof useAppSettingsQuery>);
    vi.mocked(useAdminAuthQuery).mockReturnValue({
      role: 'admin',
      permissions: ['canWriteAdminData'],
      can: () => true,
    } as unknown as ReturnType<typeof useAdminAuthQuery>);
  });

  it('opens MemberQuickViewDialog when a member card is clicked', () => {
    render(
      <MemoryRouter>
        <SelectedDateDetails
          viewYear={2026}
          viewMonthIndex={8}
          selectedDayNumber={20}
          selectedMilestones={[]}
          selectedEntries={[entry1]}
          entriesByTimeSlot={entriesByTimeSlot}
          isCurrentSelectedSunday={true}
          activeTab="9AM"
          selectedRole={null}
          searchQuery=""
          onTabChange={vi.fn()}
          onRoleChange={vi.fn()}
          onSearchQueryChange={vi.fn()}
        />
      </MemoryRouter>,
    );

    // Dialog should not be open initially
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Click on member card
    const memberCard = screen.getByText(mockMember1.full_name);
    fireEvent.click(memberCard);

    // Dialog should now be open
    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeInTheDocument();

    // Dialog should contain "Member Details", confidence card, and a button to view full profile
    expect(screen.getByText('Member Details')).toBeInTheDocument();
    expect(screen.getByTestId('member-confidence-card')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'View Full Profile' })).toBeInTheDocument();
  });

  it('renders excused calendar badge on milestone avatar when milestone member is excused on that date', () => {
    const milestone: MilestoneEntry = {
      id: 'm-001',
      type: 'birthday',
      member: mockMember1,
    };
    const excusedMap: ExcusedMemberMap = new Map([
      ['2026-09-20', new Map([['mem-001', new Set<TimeSlot>(['9AM'])]])],
    ]);

    render(
      <MemoryRouter>
        <SelectedDateDetails
          viewYear={2026}
          viewMonthIndex={8}
          selectedDayNumber={20}
          selectedMilestones={[milestone]}
          selectedEntries={[]}
          entriesByTimeSlot={{ '9AM': [], '12NN': [], '3PM': [] }}
          isCurrentSelectedSunday={true}
          excusedMap={excusedMap}
          activeTab="ALL"
          selectedRole={null}
          searchQuery=""
          onTabChange={vi.fn()}
          onRoleChange={vi.fn()}
          onSearchQueryChange={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(screen.getByTitle('Birthday')).toBeInTheDocument();
    expect(screen.getByTitle('Excused')).toBeInTheDocument();
  });

  it('does not render recommendation button on individual excused cards and opens StandInRecommenderModal from staffing modeler', () => {
    const excusedMap: ExcusedMemberMap = new Map([
      ['2026-09-20', new Map([['m1', new Set<TimeSlot>(['9AM'])]])],
    ]);

    render(
      <MemoryRouter>
        <SelectedDateDetails
          viewYear={2026}
          viewMonthIndex={8}
          selectedDayNumber={20}
          selectedMilestones={[]}
          selectedEntries={[entry1]}
          entriesByTimeSlot={{ '9AM': [entry1], '12NN': [], '3PM': [] }}
          isCurrentSelectedSunday={true}
          excusedMap={excusedMap}
          activeTab="9AM"
          selectedRole={null}
          searchQuery=""
          allMembers={[mockMember1]}
          allScheduleEntries={[entry1]}
          onTabChange={vi.fn()}
          onRoleChange={vi.fn()}
          onSearchQueryChange={vi.fn()}
        />
      </MemoryRouter>,
    );

    // Should not render recommendation button on individual member cards
    expect(screen.queryByRole('button', { name: /Find Walk-in/i })).not.toBeInTheDocument();

    // Recommendation is opened in one place: the staffing modeler's View Recommendations button
    const viewRecommendationsBtn = screen.getAllByRole('button', {
      name: /View Recommendations/i,
    })[0];
    expect(viewRecommendationsBtn).toBeInTheDocument();

    fireEvent.click(viewRecommendationsBtn);

    expect(screen.getByRole('heading', { name: /Walk-in Recommendations/i })).toBeInTheDocument();
  });

  it('renders primary role chips in standard ministry order, collapses composite roles, and matches members by primary role', () => {
    const memberPC1: AdminMember = {
      ...mockMember1,
      id: 'm-pc1',
      first_name: 'Test Alice',
      full_name: 'Test Alice Cooper',
      role: 'Prayer Coach / Backroom',
    };
    const memberPC2: AdminMember = {
      ...mockMember1,
      id: 'm-pc2',
      first_name: 'Test Bob',
      full_name: 'Test Bob Marley',
      role: 'Prayer Coach',
    };
    const memberUsher: AdminMember = {
      ...mockMember1,
      id: 'm-usher',
      first_name: 'Test Charlie',
      full_name: 'Test Charlie Brown',
      role: 'Usher / PC',
    };
    const memberVMT: AdminMember = {
      ...mockMember1,
      id: 'm-vmt',
      first_name: 'Test David',
      full_name: 'Test David Bowie',
      role: 'VMT Support / PC',
    };
    const memberBackroom: AdminMember = {
      ...mockMember1,
      id: 'm-bkrm',
      first_name: 'Test Eve',
      full_name: 'Test Eve Adams',
      role: 'Backroom Support',
    };
    const memberSpecial: AdminMember = {
      ...mockMember1,
      id: 'm-special',
      first_name: 'Test Frank',
      full_name: 'Test Frank Sinatra',
      role: 'Special Guest',
    };

    const entries: MemberScheduleEntry[] = [
      { member: memberPC1, sundayKey: 'third_sunday', timeSlots: ['9AM'] },
      { member: memberPC2, sundayKey: 'third_sunday', timeSlots: ['9AM'] },
      { member: memberUsher, sundayKey: 'third_sunday', timeSlots: ['9AM'] },
      { member: memberVMT, sundayKey: 'third_sunday', timeSlots: ['9AM'] },
      { member: memberBackroom, sundayKey: 'third_sunday', timeSlots: ['9AM'] },
      { member: memberSpecial, sundayKey: 'third_sunday', timeSlots: ['9AM'] },
    ];

    const { rerender } = render(
      <MemoryRouter>
        <SelectedDateDetails
          viewYear={2026}
          viewMonthIndex={8}
          selectedDayNumber={20}
          selectedMilestones={[]}
          selectedEntries={entries}
          entriesByTimeSlot={{ '9AM': entries, '12NN': [], '3PM': [] }}
          isCurrentSelectedSunday={true}
          activeTab="9AM"
          selectedRole={null}
          searchQuery=""
          onTabChange={vi.fn()}
          onRoleChange={vi.fn()}
          onSearchQueryChange={vi.fn()}
        />
      </MemoryRouter>,
    );

    // Primary role tabs are rendered
    expect(screen.getByRole('tab', { name: 'All Roles' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Usher' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Backroom Support' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Prayer Coach' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'VMT Support' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Special Guest' })).toBeInTheDocument();

    // Composite role strings must NOT be rendered as separate tabs
    expect(screen.queryByRole('tab', { name: 'Prayer Coach / Backroom' })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Usher / PC' })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'VMT Support / PC' })).not.toBeInTheDocument();

    // Verify ordering: Usher, Backroom Support, Prayer Coach, VMT Support, Special Guest
    const roleTabs = screen.getAllByRole('tab').map((t) => t.textContent?.trim());
    const roleTabSubset = roleTabs.filter((name) =>
      ['Usher', 'Backroom Support', 'Prayer Coach', 'VMT Support', 'Special Guest'].includes(
        name ?? '',
      ),
    );
    expect(roleTabSubset).toEqual([
      'Usher',
      'Backroom Support',
      'Prayer Coach',
      'VMT Support',
      'Special Guest',
    ]);

    // Member cards still display composite role strings
    expect(screen.getByText('Prayer Coach / Backroom')).toBeInTheDocument();
    expect(screen.getByText('Usher / PC')).toBeInTheDocument();
    expect(screen.getByText('VMT Support / PC')).toBeInTheDocument();

    // Filter by Prayer Coach: should match both Alice (Prayer Coach / Backroom) and Bob (Prayer Coach), but NOT Charlie (Usher / PC)
    rerender(
      <MemoryRouter>
        <SelectedDateDetails
          viewYear={2026}
          viewMonthIndex={8}
          selectedDayNumber={20}
          selectedMilestones={[]}
          selectedEntries={entries}
          entriesByTimeSlot={{ '9AM': entries, '12NN': [], '3PM': [] }}
          isCurrentSelectedSunday={true}
          activeTab="9AM"
          selectedRole="Prayer Coach"
          searchQuery=""
          onTabChange={vi.fn()}
          onRoleChange={vi.fn()}
          onSearchQueryChange={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText('Test Alice Cooper')).toBeInTheDocument();
    expect(screen.getByText('Test Bob Marley')).toBeInTheDocument();
    expect(screen.queryByText('Test Charlie Brown')).not.toBeInTheDocument();
    expect(screen.queryByText('Test David Bowie')).not.toBeInTheDocument();
    expect(screen.queryByText('Test Eve Adams')).not.toBeInTheDocument();
    expect(screen.queryByText('Test Frank Sinatra')).not.toBeInTheDocument();

    // Filter by Usher: should match Charlie (Usher / PC)
    rerender(
      <MemoryRouter>
        <SelectedDateDetails
          viewYear={2026}
          viewMonthIndex={8}
          selectedDayNumber={20}
          selectedMilestones={[]}
          selectedEntries={entries}
          entriesByTimeSlot={{ '9AM': entries, '12NN': [], '3PM': [] }}
          isCurrentSelectedSunday={true}
          activeTab="9AM"
          selectedRole="Usher"
          searchQuery=""
          onTabChange={vi.fn()}
          onRoleChange={vi.fn()}
          onSearchQueryChange={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText('Test Charlie Brown')).toBeInTheDocument();
    expect(screen.queryByText('Test Alice Cooper')).not.toBeInTheDocument();
    expect(screen.queryByText('Test Bob Marley')).not.toBeInTheDocument();
  });

  it('opens confirmation dialog and sends Sunday forecast for selected Sunday', async () => {
    mockSendForecastMutateAsync.mockReset();
    mockSendForecastMutateAsync.mockResolvedValue({
      success: true,
      forecast: {
        sundayDate: '2026-09-20',
        ordinalLabel: '3rd Sunday',
        overallTurnupRate: 80,
        totalScheduled: 1,
        totalExcused: 0,
        totalActivePool: 1,
        totalExpected: 0.8,
      },
      brief: { summary: 'Ready', keyHighlights: [], usedAi: true },
      recipientRoles: ['OIC'],
      broadcastId: 'notif-1',
      pushDeliveries: 1,
      emailDeliveries: 2,
    });

    render(
      <MemoryRouter>
        <SelectedDateDetails
          viewYear={2026}
          viewMonthIndex={8}
          selectedDayNumber={20}
          selectedMilestones={[]}
          selectedEntries={[entry1]}
          entriesByTimeSlot={{ '9AM': [entry1], '12NN': [], '3PM': [] }}
          isCurrentSelectedSunday={true}
          activeTab="9AM"
          selectedRole={null}
          searchQuery=""
          onTabChange={vi.fn()}
          onRoleChange={vi.fn()}
          onSearchQueryChange={vi.fn()}
        />
      </MemoryRouter>,
    );

    const triggerButton = screen.getByRole('button', { name: /send forecast/i });
    fireEvent.click(triggerButton);

    expect(screen.getByText('Send Sunday Forecast Notification?')).toBeInTheDocument();

    const confirmButtons = screen.getAllByRole('button', { name: /^send forecast$/i });
    fireEvent.click(confirmButtons[confirmButtons.length - 1]);

    await waitFor(() => {
      expect(mockSendForecastMutateAsync).toHaveBeenCalledWith({
        sunday_date: '2026-09-20',
      });
    });
  });

  it('cancels forecast confirmation dialog, formats singular email toast, and handles forecast errors', async () => {
    render(
      <MemoryRouter>
        <SelectedDateDetails
          viewYear={2026}
          viewMonthIndex={8}
          selectedDayNumber={20}
          selectedMilestones={[]}
          selectedEntries={[entry1]}
          entriesByTimeSlot={{ '9AM': [entry1], '12NN': [], '3PM': [] }}
          isCurrentSelectedSunday={true}
          activeTab="9AM"
          selectedRole={null}
          searchQuery=""
          onTabChange={vi.fn()}
          onRoleChange={vi.fn()}
          onSearchQueryChange={vi.fn()}
        />
      </MemoryRouter>,
    );

    // Open and cancel dialog
    fireEvent.click(screen.getByRole('button', { name: /send forecast/i }));
    expect(screen.getByText('Send Sunday Forecast Notification?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /cancel/i }));
    await waitFor(() => {
      expect(screen.queryByText('Send Sunday Forecast Notification?')).not.toBeInTheDocument();
    });
    expect(mockSendForecastMutateAsync).not.toHaveBeenCalled();

    // Singular email count (emailDeliveries === 1)
    mockSendForecastMutateAsync.mockResolvedValueOnce({
      success: true,
      forecast: {
        sundayDate: '2026-09-20',
        ordinalLabel: '3rd Sunday',
        overallTurnupRate: 80,
        totalScheduled: 1,
        totalExcused: 0,
        totalActivePool: 1,
        totalExpected: 0.8,
      },
      brief: { summary: 'Ready', keyHighlights: [], usedAi: true },
      recipientRoles: ['OIC'],
      broadcastId: 'notif-2',
      pushDeliveries: 2,
      emailDeliveries: 1,
    });

    fireEvent.click(screen.getByRole('button', { name: /send forecast/i }));
    const confirmButtons = screen.getAllByRole('button', { name: /^send forecast$/i });
    fireEvent.click(confirmButtons[confirmButtons.length - 1]);

    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith('Forecast sent for 2026-09-20 (1 email, 2 push)');
    });

    // Error instance failure
    mockSendForecastMutateAsync.mockRejectedValueOnce(new Error('Forecast service unavailable'));
    fireEvent.click(screen.getByRole('button', { name: /send forecast/i }));
    const retryConfirmButtons = screen.getAllByRole('button', { name: /^send forecast$/i });
    fireEvent.click(retryConfirmButtons[retryConfirmButtons.length - 1]);

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Forecast service unavailable');
    });

    // Non-Error failure fallback
    mockSendForecastMutateAsync.mockRejectedValueOnce('unexpected failure');
    const fallbackConfirmButtons = screen.getAllByRole('button', { name: /^send forecast$/i });
    fireEvent.click(fallbackConfirmButtons[fallbackConfirmButtons.length - 1]);

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Failed to send Sunday forecast notification');
    });
  });

  it('falls back to default staffing targets, thresholds, and recipient roles when appSettings are missing or partial', () => {
    vi.mocked(useAppSettingsQuery).mockReturnValue({
      data: undefined,
    } as ReturnType<typeof useAppSettingsQuery>);

    const { rerender } = render(
      <MemoryRouter>
        <SelectedDateDetails
          viewYear={2026}
          viewMonthIndex={8}
          selectedDayNumber={20}
          selectedMilestones={[]}
          selectedEntries={[entry1]}
          entriesByTimeSlot={{ '9AM': [entry1], '12NN': [], '3PM': [] }}
          isCurrentSelectedSunday={true}
          activeTab="9AM"
          selectedRole={null}
          searchQuery=""
          onTabChange={vi.fn()}
          onRoleChange={vi.fn()}
          onSearchQueryChange={vi.fn()}
        />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: /send forecast/i }));
    expect(screen.getByText(/configured roles \(OIC\)/i)).toBeInTheDocument();

    // Partial service_staffing_targets missing per-slot keys
    vi.mocked(useAppSettingsQuery).mockReturnValue({
      data: {
        ...DEFAULT_APP_SETTINGS,
        service_staffing_targets: {},
      },
    } as unknown as ReturnType<typeof useAppSettingsQuery>);

    rerender(
      <MemoryRouter>
        <SelectedDateDetails
          viewYear={2026}
          viewMonthIndex={8}
          selectedDayNumber={20}
          selectedMilestones={[]}
          selectedEntries={[entry1]}
          entriesByTimeSlot={{ '9AM': [entry1], '12NN': [], '3PM': [] }}
          isCurrentSelectedSunday={true}
          activeTab="9AM"
          selectedRole={null}
          searchQuery=""
          onTabChange={vi.fn()}
          onRoleChange={vi.fn()}
          onSearchQueryChange={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText('Volunteer Staffing Forecast')).toBeInTheDocument();
  });

  it('hides Send Forecast button for non-write admins and closes Share, QuickView (ALL tab), and StandIn dialogs', async () => {
    vi.mocked(useAdminAuthQuery).mockReturnValue({
      role: 'slod',
      permissions: [],
      can: () => false,
    } as unknown as ReturnType<typeof useAdminAuthQuery>);

    const excusedMap: ExcusedMemberMap = new Map([
      ['2026-09-20', new Map([['mem-001', new Set<TimeSlot>(['9AM'])]])],
    ]);

    render(
      <MemoryRouter>
        <SelectedDateDetails
          viewYear={2026}
          viewMonthIndex={8}
          selectedDayNumber={20}
          selectedMilestones={[]}
          selectedEntries={[entry1]}
          entriesByTimeSlot={{ '9AM': [entry1], '12NN': [], '3PM': [] }}
          isCurrentSelectedSunday={true}
          excusedMap={excusedMap}
          activeTab="ALL"
          selectedRole={null}
          searchQuery=""
          allMembers={[mockMember1]}
          allScheduleEntries={[entry1]}
          onTabChange={vi.fn()}
          onRoleChange={vi.fn()}
          onSearchQueryChange={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(screen.queryByRole('button', { name: /send forecast/i })).not.toBeInTheDocument();

    // Open and close ShareSundayScheduleDialog
    fireEvent.click(screen.getByRole('button', { name: /Share Schedule/i }));
    expect(screen.getByRole('heading', { name: 'Share Sunday Schedule' })).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: /close/i })[0]);
    await waitFor(() => {
      expect(
        screen.queryByRole('heading', { name: 'Share Sunday Schedule' }),
      ).not.toBeInTheDocument();
    });

    // Open MemberQuickViewDialog on ALL tab and close it
    fireEvent.click(screen.getByText(mockMember1.full_name));
    expect(screen.getByText('Member Details')).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: /close/i })[0]);
    await waitFor(() => {
      expect(screen.queryByText('Member Details')).not.toBeInTheDocument();
    });

    // Open and close StandInRecommenderModal
    const viewRecommendationsBtn = screen.getAllByRole('button', {
      name: /View Recommendations/i,
    })[0];
    fireEvent.click(viewRecommendationsBtn);
    expect(screen.getByRole('heading', { name: /Walk-in Recommendations/i })).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: /close/i })[0]);
    await waitFor(() => {
      expect(
        screen.queryByRole('heading', { name: /Walk-in Recommendations/i }),
      ).not.toBeInTheDocument();
    });
  });

  it('sends recruitment activity reminders from Scheduled Recruitments section', async () => {
    vi.mocked(useAdminAuthQuery).mockReturnValue({
      role: 'admin',
      permissions: ['canWriteAdminData', 'canManageRecruitment'],
      can: () => true,
    } as unknown as ReturnType<typeof useAdminAuthQuery>);

    mockSendRecruitmentRemindersMutateAsync.mockResolvedValueOnce({
      success: true,
      skipped: false,
      sundayDate: '2026-09-20',
      sundayLabel: 'Sunday, September 20, 2026',
      totalActivities: 1,
      unassignedCount: 0,
      recipientRoles: ['vmt'],
      applicantEmails: 1,
      coachEmails: 1,
      digestEmails: 1,
      emailDeliveries: 3,
      pushDeliveries: 1,
      digestBroadcastId: 'notif-rec-1',
    });

    render(
      <MemoryRouter>
        <SelectedDateDetails
          viewYear={2026}
          viewMonthIndex={8}
          selectedDayNumber={20}
          selectedMilestones={[]}
          showRecruitmentsSection
          selectedRecruitments={[
            {
              transactionId: 'tx-1',
              applicationId: 'app-1',
              stepNumber: 2,
              stepKey: 'interview',
              attemptNumber: 1,
              status: 'scheduled',
              scheduledAt: '2026-09-20T09:00:00+08:00',
              isoDate: '2026-09-20',
              assignedReviewerName: 'Test Coach',
              fullName: 'Test Applicant',
              nickname: 'Test App',
              avatarObjectKey: null,
              desiredRole: 'Usher',
              confirmedRole: null,
              applicationStatus: 'active',
              createdAt: '2026-09-15T08:00:00+08:00',
            },
          ]}
          selectedEntries={[entry1]}
          entriesByTimeSlot={{ '9AM': [entry1], '12NN': [], '3PM': [] }}
          isCurrentSelectedSunday={true}
          activeTab="9AM"
          selectedRole={null}
          searchQuery=""
          onTabChange={vi.fn()}
          onRoleChange={vi.fn()}
          onSearchQueryChange={vi.fn()}
        />
      </MemoryRouter>,
    );

    // Open and cancel
    fireEvent.click(screen.getByRole('button', { name: /send reminders/i }));
    expect(screen.getByText('Send Recruitment Activity Reminders?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /cancel/i }));
    await waitFor(() => {
      expect(screen.queryByText('Send Recruitment Activity Reminders?')).not.toBeInTheDocument();
    });

    // Confirm and send
    fireEvent.click(screen.getByRole('button', { name: /send reminders/i }));
    const confirmBtns = screen.getAllByRole('button', { name: /^send reminders$/i });
    fireEvent.click(confirmBtns[confirmBtns.length - 1]);

    await waitFor(() => {
      expect(mockSendRecruitmentRemindersMutateAsync).toHaveBeenCalledWith({
        sunday_date: '2026-09-20',
        force: true,
      });
    });

    // Skipped response
    mockSendRecruitmentRemindersMutateAsync.mockResolvedValueOnce({
      success: true,
      skipped: true,
      reason: 'no_upcoming_activities',
      sundayDate: '2026-09-20',
      sundayLabel: 'Sunday, September 20, 2026',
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
    fireEvent.click(screen.getByRole('button', { name: /send reminders/i }));
    const confirmBtns2 = screen.getAllByRole('button', { name: /^send reminders$/i });
    fireEvent.click(confirmBtns2[confirmBtns2.length - 1]);
    await waitFor(() => {
      expect(mockSendRecruitmentRemindersMutateAsync).toHaveBeenCalledTimes(2);
    });

    // Error response
    mockSendRecruitmentRemindersMutateAsync.mockRejectedValueOnce(new Error('Failed'));
    fireEvent.click(screen.getByRole('button', { name: /send reminders/i }));
    const confirmBtns3 = screen.getAllByRole('button', { name: /^send reminders$/i });
    fireEvent.click(confirmBtns3[confirmBtns3.length - 1]);
    await waitFor(() => {
      expect(mockSendRecruitmentRemindersMutateAsync).toHaveBeenCalledTimes(3);
    });
  });

  it('deduplicates applicants, prints all sheets, and handles fetch errors on Print All', async () => {
    const originalPrint = window.print;
    const printSpy = vi.fn();
    window.print = printSpy;

    mockFetchRecruitmentSettings.mockResolvedValue({ survey_questions: [] });
    mockFetchAdminRecruitmentApplicationDetail.mockResolvedValue({
      application: mockApplication,
      transactions: [mockTransaction],
      step_notes: [],
    });

    const entry1: MemberScheduleEntry = {
      member: mockMember1,
      sundayKey: 'third_sunday',
      timeSlots: ['9AM'],
    };

    try {
      render(
        <MemoryRouter>
          <SelectedDateDetails
            viewYear={2026}
            viewMonthIndex={8}
            selectedDayNumber={20}
            selectedMilestones={[]}
            showRecruitmentsSection
            selectedRecruitments={[
              {
                transactionId: 'tx-1',
                applicationId: 'app-1',
                stepNumber: 2,
                stepKey: 'interview',
                attemptNumber: 1,
                status: 'scheduled',
                scheduledAt: '2026-09-20T09:00:00+08:00',
                isoDate: '2026-09-20',
                assignedReviewerName: 'Test Coach',
                fullName: 'Test Applicant',
                nickname: 'Test App',
                avatarObjectKey: null,
                desiredRole: 'Usher',
                confirmedRole: null,
                applicationStatus: 'active',
                createdAt: '2026-09-15T08:00:00+08:00',
              },
              {
                transactionId: 'tx-2',
                applicationId: 'app-1',
                stepNumber: 3,
                stepKey: 'orientation',
                attemptNumber: 1,
                status: 'scheduled',
                scheduledAt: '2026-09-20T11:00:00+08:00',
                isoDate: '2026-09-20',
                assignedReviewerName: 'Test Coach',
                fullName: 'Test Applicant',
                nickname: 'Test App',
                avatarObjectKey: null,
                desiredRole: 'Usher',
                confirmedRole: null,
                applicationStatus: 'active',
                createdAt: '2026-09-15T08:00:00+08:00',
              },
            ]}
            selectedEntries={[entry1]}
            entriesByTimeSlot={{ '9AM': [entry1], '12NN': [], '3PM': [] }}
            isCurrentSelectedSunday={true}
            activeTab="9AM"
            selectedRole={null}
            searchQuery=""
            onTabChange={vi.fn()}
            onRoleChange={vi.fn()}
            onSearchQueryChange={vi.fn()}
          />
        </MemoryRouter>,
      );

      fireEvent.click(screen.getByRole('button', { name: /print all/i }));

      await waitFor(() => {
        expect(mockFetchAdminRecruitmentApplicationDetail).toHaveBeenCalledTimes(1);
        expect(mockFetchAdminRecruitmentApplicationDetail).toHaveBeenCalledWith('app-1');
        expect(printSpy).toHaveBeenCalledTimes(1);
      });

      window.dispatchEvent(new Event('afterprint'));

      // Error handling
      mockFetchRecruitmentSettings.mockRejectedValueOnce(new Error('Network error'));
      fireEvent.click(screen.getByRole('button', { name: /print all/i }));

      await waitFor(() => {
        expect(toast.error).toHaveBeenCalledWith('Network error');
      });
    } finally {
      window.print = originalPrint;
    }
  });
});
