import { faker } from '@faker-js/faker';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { MemberScheduleEntry } from '@/hooks/domain/members';
import { type ScheduledRecruitmentEntry, getMonthWeekRanges } from '@/lib/domain/hub-calendar';
import type { AdminMember } from '@/lib/domain/members';

import { AdminHubCalendarPage } from '../index';

const {
  mockUseAdminMembersSchedulesQuery,
  mockUseAdminMembersMilestonesQuery,
  mockUseMembersAttendanceScoresQuery,
  mockUseHubCalendarRecruitmentsQuery,
  mockUseAdminAuthQuery,
  mockUseIsMobileViewport,
} = vi.hoisted(() => ({
  mockUseAdminMembersSchedulesQuery: vi.fn(),
  mockUseAdminMembersMilestonesQuery: vi.fn(),
  mockUseMembersAttendanceScoresQuery: vi.fn(),
  mockUseHubCalendarRecruitmentsQuery: vi.fn(),
  mockUseAdminAuthQuery: vi.fn(),
  mockUseIsMobileViewport: vi.fn(),
}));

vi.mock('@/hooks/domain/auth', () => ({
  useAdminAuthQuery: () => mockUseAdminAuthQuery(),
}));

vi.mock('@/hooks/domain/hub-calendar', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/hooks/domain/hub-calendar')>();
  return {
    ...actual,
    useHubCalendarRecruitmentsQuery: (...args: unknown[]) =>
      mockUseHubCalendarRecruitmentsQuery(...args),
  };
});

vi.mock('@/hooks/domain/members', () => ({
  useAdminMembersSchedulesQuery: () => mockUseAdminMembersSchedulesQuery(),
  useAdminMembersMilestonesQuery: () => mockUseAdminMembersMilestonesQuery(),
  useMembersAttendanceScoresQuery: () => mockUseMembersAttendanceScoresQuery(),
  useMemberAvatarQuery: () => ({ data: null }),
  useGetExcusedMembers: () => ({ data: [] }),
}));

vi.mock('@/hooks/utils', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/hooks/utils')>();
  return {
    ...actual,
    useIsMobileViewport: () => mockUseIsMobileViewport(),
  };
});

const now = new Date();
const currentMonthStr = String(now.getMonth() + 1).padStart(2, '0');

const firstName = faker.person.firstName();
const lastName = faker.person.lastName();

const sampleMember: AdminMember = {
  id: 'm1',
  member_id: 'MEM-001',
  avatar_object_key: null,
  is_active: true,
  first_name: firstName,
  last_name: lastName,
  nickname: faker.person.firstName(),
  full_name: `${firstName} ${lastName}`,
  email: faker.internet.exampleEmail({ firstName, lastName }),
  phone: '123-456',
  date_of_birth: `1990-${currentMonthStr}-15`,
  role: 'Usher',
  category: 'adult',
  created_at: '2025-01-01',
  updated_at: '2025-01-01',
  notes: [],
  extra_metadata: {
    wedding_anniversary_date: `2015-${currentMonthStr}-20`,
  },
};

const sampleSchedule: MemberScheduleEntry = {
  member: sampleMember,
  sundayKey: 'first_sunday',
  timeSlots: ['9AM', '12NN'],
};

function renderComponent() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <AdminHubCalendarPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('AdminHubCalendarPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    mockUseIsMobileViewport.mockReturnValue(false);
    mockUseAdminAuthQuery.mockReturnValue({
      can: (permission: string | readonly string[]) =>
        Array.isArray(permission)
          ? permission.includes('canReviewRecruitment') ||
            permission.includes('canManageRecruitment')
          : permission === 'canReviewRecruitment' || permission === 'canManageRecruitment',
    });
    mockUseHubCalendarRecruitmentsQuery.mockReturnValue({
      data: [],
      isLoading: false,
      error: null,
    });
    mockUseMembersAttendanceScoresQuery.mockReturnValue({
      data: new Map(),
      isLoading: false,
      error: null,
    });
  });

  it('renders loading state and error state correctly', () => {
    mockUseAdminMembersSchedulesQuery.mockReturnValue({
      data: undefined,
      isLoading: true,
      error: null,
    });
    mockUseAdminMembersMilestonesQuery.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: null,
    });

    const { unmount } = renderComponent();
    expect(screen.getByText('Loading calendar data...')).toBeInTheDocument();

    unmount();

    mockUseAdminMembersSchedulesQuery.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: new Error('Failed to load schedules'),
    });
    mockUseAdminMembersMilestonesQuery.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: null,
    });

    renderComponent();
    expect(
      screen.getByText('Failed to load calendar schedules and milestones. Please refresh.'),
    ).toBeInTheDocument();
  });

  it('renders Hub Calendar header and milestone month stats bar', () => {
    mockUseAdminMembersSchedulesQuery.mockReturnValue({
      data: [sampleSchedule],
      isLoading: false,
      error: null,
    });
    mockUseAdminMembersMilestonesQuery.mockReturnValue({
      data: [sampleMember],
      isLoading: false,
      error: null,
    });

    renderComponent();
    expect(screen.getAllByText('Hub Calendar').length).toBeGreaterThan(0);
    expect(screen.getByText('Birthdays this month')).toBeInTheDocument();
    expect(screen.getByText('Wedding Anniversaries')).toBeInTheDocument();
    expect(screen.getByText('Export Month Milestones CSV')).toBeInTheDocument();
  });

  it('allows month navigation and Today button click', () => {
    mockUseAdminMembersSchedulesQuery.mockReturnValue({
      data: [sampleSchedule],
      isLoading: false,
      error: null,
    });
    mockUseAdminMembersMilestonesQuery.mockReturnValue({
      data: [sampleMember],
      isLoading: false,
      error: null,
    });

    renderComponent();

    const nextMonthButton = screen.getByLabelText('Next month');
    fireEvent.click(nextMonthButton);

    const prevMonthButton = screen.getByLabelText('Previous month');
    fireEvent.click(prevMonthButton);

    const todayButton = screen.getByRole('button', { name: 'Today' });
    if (!todayButton.hasAttribute('disabled')) {
      fireEvent.click(todayButton);
    }
  });

  it('renders time slot tabs and role filters for scheduled Sunday', () => {
    mockUseAdminMembersSchedulesQuery.mockReturnValue({
      data: [
        sampleSchedule,
        {
          member: {
            ...sampleMember,
            id: 'm2',
            full_name: faker.person.fullName(),
            role: 'Greeter',
          },
          sundayKey: 'first_sunday',
          timeSlots: ['9AM'],
        },
      ],
      isLoading: false,
      error: null,
    });
    mockUseAdminMembersMilestonesQuery.mockReturnValue({
      data: [sampleMember],
      isLoading: false,
      error: null,
    });

    renderComponent();

    // Find the first Sunday in the current month
    const now = new Date();
    let firstSunday = 1;
    while (new Date(now.getFullYear(), now.getMonth(), firstSunday).getDay() !== 0) {
      firstSunday++;
    }

    const dayButtons = screen.getAllByRole('button');
    const sundayBtn = dayButtons.find((btn) => btn.textContent?.includes(String(firstSunday)));
    if (sundayBtn) {
      fireEvent.click(sundayBtn);
    }

    expect(screen.getByRole('button', { name: 'Export Schedules CSV' })).toBeInTheDocument();

    // Select tab 12NN
    const tab12nn = screen.getByRole('tab', { name: /12:00 NN/i });
    fireEvent.click(tab12nn);

    // Select tab 3PM
    const tab3pm = screen.getByRole('tab', { name: /3:00 PM/i });
    fireEvent.click(tab3pm);

    // Switch back to 9AM
    const tab9am = screen.getByRole('tab', { name: /9:00 AM/i });
    fireEvent.click(tab9am);

    // Role filter
    const roleFilter = screen.getByRole('tab', { name: 'Usher' });
    fireEvent.click(roleFilter);
    // Toggle role filter off
    fireEvent.click(roleFilter);

    const allRolesFilter = screen.getByRole('tab', { name: 'All Roles' });
    fireEvent.click(allRolesFilter);

    // Click member card
    const memberCard = screen.getByText(sampleMember.full_name);
    fireEvent.click(memberCard);
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    // Click second Sunday (which has no schedules)
    const secondSunday = firstSunday + 7;
    const secondSundayBtn = dayButtons.find((btn) =>
      btn.textContent?.includes(String(secondSunday)),
    );
    if (secondSundayBtn) {
      fireEvent.click(secondSundayBtn);
      expect(screen.getByText('No schedules on this Sunday')).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: 'Export Schedules CSV' }),
      ).not.toBeInTheDocument();
    }
  });

  it('displays selected date details for Sundays and weekdays with milestones', () => {
    mockUseAdminMembersSchedulesQuery.mockReturnValue({
      data: [sampleSchedule],
      isLoading: false,
      error: null,
    });
    mockUseAdminMembersMilestonesQuery.mockReturnValue({
      data: [sampleMember],
      isLoading: false,
      error: null,
    });

    renderComponent();

    const dayButtons = screen.getAllByRole('button');
    const day15Button = dayButtons.find((btn) => btn.textContent?.includes('15'));
    if (day15Button) {
      fireEvent.click(day15Button);
    }

    expect(screen.getByText('Selected Date Details')).toBeInTheDocument();
    expect(screen.getByText('Birthdays & Wedding Anniversaries')).toBeInTheDocument();

    const birthdayBadge = screen.getByText('Birthday');
    fireEvent.click(birthdayBadge);
  });

  it('renders in mobile viewport and allows selecting weeks', () => {
    mockUseIsMobileViewport.mockReturnValue(true);
    mockUseAdminMembersSchedulesQuery.mockReturnValue({
      data: [sampleSchedule],
      isLoading: false,
      error: null,
    });
    mockUseAdminMembersMilestonesQuery.mockReturnValue({
      data: [sampleMember],
      isLoading: false,
      error: null,
    });

    renderComponent();

    const week2Btn = screen.queryByLabelText('Go to week 2');
    if (week2Btn && !week2Btn.hasAttribute('disabled')) {
      fireEvent.click(week2Btn);
    }
  });

  it('excludes dates from adjacent months in mobile week view', () => {
    mockUseIsMobileViewport.mockReturnValue(true);
    mockUseAdminMembersSchedulesQuery.mockReturnValue({
      data: [sampleSchedule],
      isLoading: false,
      error: null,
    });
    mockUseAdminMembersMilestonesQuery.mockReturnValue({
      data: [sampleMember],
      isLoading: false,
      error: null,
    });

    renderComponent();

    const week1Btn = screen.getByLabelText('Go to week 1');
    fireEvent.click(week1Btn);

    const currentMonthName = new Date().toLocaleDateString(undefined, { month: 'short' });
    const dayButtons = screen.getAllByRole('button');
    const mobileDayButtons = dayButtons.filter((btn) =>
      btn.textContent?.includes(currentMonthName),
    );
    expect(mobileDayButtons.length).toBeGreaterThan(0);

    const prevMonthDate = new Date();
    prevMonthDate.setMonth(prevMonthDate.getMonth() - 1);
    const prevMonthName = prevMonthDate.toLocaleDateString(undefined, { month: 'short' });
    if (prevMonthName !== currentMonthName) {
      expect(screen.queryByText(new RegExp(`^${prevMonthName}\\s+\\d+$`))).not.toBeInTheDocument();
    }
  });

  it('renders attendance score ring indicator on member avatar in selected date details', () => {
    mockUseMembersAttendanceScoresQuery.mockReturnValue({
      data: new Map([
        [sampleMember.id, { attendanceScore: 8.5, committed: 10, attended: 10, turnupRate: 1.0 }],
      ]),
      isLoading: false,
      error: null,
    });
    mockUseAdminMembersSchedulesQuery.mockReturnValue({
      data: [sampleSchedule],
      isLoading: false,
      error: null,
    });
    mockUseAdminMembersMilestonesQuery.mockReturnValue({
      data: [sampleMember],
      isLoading: false,
      error: null,
    });

    renderComponent();

    const now = new Date();
    let firstSunday = 1;
    while (new Date(now.getFullYear(), now.getMonth(), firstSunday).getDay() !== 0) {
      firstSunday++;
    }

    const dayButtons = screen.getAllByRole('button');
    const sundayBtn = dayButtons.find((btn) => btn.textContent?.includes(String(firstSunday)));
    if (sundayBtn) {
      fireEvent.click(sundayBtn);
    }

    const avatarElements = screen.getAllByTitle(sampleMember.full_name);
    const hasRingEmerald = avatarElements.some((el) => el.classList.contains('ring-emerald-500'));
    expect(hasRingEmerald).toBe(true);
  });
  it('displays scheduled recruitments in calendar cells, stats bar, and selected date details for recruitment reviewers', () => {
    const todayIso = `${now.getFullYear()}-${currentMonthStr}-${String(now.getDate()).padStart(2, '0')}`;
    const sampleRecruitment: ScheduledRecruitmentEntry = {
      transactionId: 'tx-rec-1',
      applicationId: 'app-rec-1',
      stepNumber: 3,
      stepKey: 'orientation',
      attemptNumber: 1,
      status: 'scheduled',
      scheduledAt: `${todayIso}T10:00:00+08:00`,
      isoDate: todayIso,
      assignedReviewerName: 'Coach Ana',
      fullName: 'Test Applicant Pedro',
      nickname: 'Test Pedro',
      avatarObjectKey: null,
      desiredRole: 'Usher',
      confirmedRole: null,
      applicationStatus: 'active',
      createdAt: `${todayIso}T08:00:00+08:00`,
    };

    mockUseAdminMembersSchedulesQuery.mockReturnValue({
      data: [sampleSchedule],
      isLoading: false,
      error: null,
    });
    mockUseAdminMembersMilestonesQuery.mockReturnValue({
      data: [sampleMember],
      isLoading: false,
      error: null,
    });
    mockUseHubCalendarRecruitmentsQuery.mockReturnValue({
      data: [sampleRecruitment],
      isLoading: false,
      error: null,
    });

    renderComponent();

    expect(mockUseHubCalendarRecruitmentsQuery).toHaveBeenCalledWith(
      now.getFullYear(),
      now.getMonth(),
      { enabled: true },
    );
    expect(screen.getByText('1 recruit')).toBeInTheDocument();
    expect(screen.getAllByText('Scheduled Recruitments').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('Test Applicant Pedro')).toBeInTheDocument();
    expect(screen.getByText('Step 3: Orientation')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Test Applicant Pedro/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('hides recruitment UI and disables recruitment query when user lacks canReviewRecruitment', () => {
    mockUseAdminAuthQuery.mockReturnValue({
      can: () => false,
    });
    mockUseAdminMembersSchedulesQuery.mockReturnValue({
      data: [sampleSchedule],
      isLoading: false,
      error: null,
    });
    mockUseAdminMembersMilestonesQuery.mockReturnValue({
      data: [sampleMember],
      isLoading: false,
      error: null,
    });

    renderComponent();

    expect(mockUseHubCalendarRecruitmentsQuery).toHaveBeenCalledWith(
      now.getFullYear(),
      now.getMonth(),
      { enabled: false },
    );
    expect(screen.queryByText('Scheduled Recruitments')).not.toBeInTheDocument();
  });
});

describe('getMonthWeekRanges', () => {
  it('ensures every week starts on a Monday and ends on a Sunday with 7 days', () => {
    // Check across all months in 2026
    for (let month = 0; month < 12; month++) {
      const weeks = getMonthWeekRanges(2026, month);
      expect(weeks.length).toBeGreaterThanOrEqual(4);
      expect(weeks.length).toBeLessThanOrEqual(6);

      weeks.forEach((w, index) => {
        expect(w.weekNumber).toBe(index + 1);
        expect(w.days).toHaveLength(7);
        // First day of week must be Monday (1)
        expect(w.days[0].getDay()).toBe(1);
        // Last day of week must always be Sunday (0)
        expect(w.days[6].getDay()).toBe(0);
        expect(w.endDate.getDay()).toBe(0);
      });
    }
  });

  it('correctly calculates 4 weeks for a month starting on Monday with 28 days', () => {
    // Feb 2021 starts on Monday and has 28 days
    const weeks = getMonthWeekRanges(2021, 1);
    expect(weeks).toHaveLength(4);
    expect(weeks[0].startDate.getDate()).toBe(1);
    expect(weeks[3].endDate.getDate()).toBe(28);
    expect(weeks[3].endDate.getDay()).toBe(0); // Sunday
  });

  it('correctly pads month days so September 2026 starts with Aug 31 and ends with Oct 4', () => {
    // Sep 2026 starts on Tuesday (Sep 1) and ends on Wednesday (Sep 30)
    const weeks = getMonthWeekRanges(2026, 8);
    expect(weeks).toHaveLength(5);
    // Week 1 starts on Monday Aug 31 and ends on Sunday Sep 6
    expect(weeks[0].startDate.getMonth()).toBe(7); // August
    expect(weeks[0].startDate.getDate()).toBe(31);
    expect(weeks[0].endDate.getMonth()).toBe(8); // September
    expect(weeks[0].endDate.getDate()).toBe(6);
    expect(weeks[0].endDate.getDay()).toBe(0);

    // Week 5 ends on Sunday Oct 4
    expect(weeks[4].endDate.getMonth()).toBe(9); // October
    expect(weeks[4].endDate.getDate()).toBe(4);
    expect(weeks[4].endDate.getDay()).toBe(0);
  });
});
