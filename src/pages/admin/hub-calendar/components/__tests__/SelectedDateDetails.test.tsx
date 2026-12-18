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
import type { AdminMember, MemberAttendanceStats } from '@/lib/domain/members';

import { SelectedDateDetails } from '../SelectedDateDetails';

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

vi.mock('@/hooks/domain/hub-calendar', () => ({
  useRecommendStandInMutation: vi.fn(() => ({
    mutate: vi.fn(),
    isPending: false,
    isError: false,
    data: null,
  })),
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

describe('SelectedDateDetails', () => {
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

  it('correctly tags excused status only for the active service tab matching excused slots', () => {
    // Member 1 is only excused for 9AM on 2026-09-20
    // Member 2 is not excused
    const excusedMap: ExcusedMemberMap = new Map([
      ['2026-09-20', new Map([['mem-001', new Set<TimeSlot>(['9AM'])]])],
    ]);

    const { rerender } = render(
      <MemoryRouter>
        <SelectedDateDetails
          viewYear={2026}
          viewMonthIndex={8} // September
          selectedDayNumber={20}
          selectedMilestones={[]}
          selectedEntries={[entry1, entry2]}
          entriesByTimeSlot={entriesByTimeSlot}
          isCurrentSelectedSunday={true}
          excusedMap={excusedMap}
          activeTab="9AM"
          selectedRole={null}
          searchQuery=""
          onTabChange={vi.fn()}
          onRoleChange={vi.fn()}
          onSearchQueryChange={vi.fn()}
        />
      </MemoryRouter>,
    );

    // On 9AM tab: member 1 (entry1) is excused; member 2 (entry2) is not excused
    expect(
      screen.getByTitle('Excused: Submitted an approved excuse request for this service slot.'),
    ).toBeInTheDocument();
    expect(screen.getByText(mockMember1.full_name)).toBeInTheDocument();

    // Rerender with activeTab="12NN" where member 1 is scheduled but NOT excused for 12NN
    rerender(
      <MemoryRouter>
        <SelectedDateDetails
          viewYear={2026}
          viewMonthIndex={8}
          selectedDayNumber={20}
          selectedMilestones={[]}
          selectedEntries={[entry1, entry2]}
          entriesByTimeSlot={entriesByTimeSlot}
          isCurrentSelectedSunday={true}
          excusedMap={excusedMap}
          activeTab="12NN"
          selectedRole={null}
          searchQuery=""
          onTabChange={vi.fn()}
          onRoleChange={vi.fn()}
          onSearchQueryChange={vi.fn()}
        />
      </MemoryRouter>,
    );

    // Member 1 is present in 12NN but should NOT be marked excused!
    expect(
      screen.queryByTitle('Excused: Submitted an approved excuse request for this service slot.'),
    ).not.toBeInTheDocument();
    expect(screen.getByText(mockMember1.full_name)).toBeInTheDocument();
  });

  it('does not tag as excused if excused record date is for another year or month', () => {
    // Excused record for 2025-09-20 instead of 2026-09-20
    const excusedMap: ExcusedMemberMap = new Map([
      ['2025-09-20', new Map([['mem-001', new Set<TimeSlot>(['9AM'])]])],
    ]);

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
          excusedMap={excusedMap}
          activeTab="9AM"
          selectedRole={null}
          searchQuery=""
          onTabChange={vi.fn()}
          onRoleChange={vi.fn()}
          onSearchQueryChange={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(
      screen.queryByTitle('Excused: Submitted an approved excuse request for this service slot.'),
    ).not.toBeInTheDocument();
  });

  it('renders status/confidence pill filters on first line and role filters on second line', () => {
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
          selectedEntries={[entry1, entry2]}
          entriesByTimeSlot={entriesByTimeSlot}
          isCurrentSelectedSunday={true}
          excusedMap={excusedMap}
          activeTab="9AM"
          selectedRole={null}
          searchQuery=""
          onTabChange={vi.fn()}
          onRoleChange={vi.fn()}
          onSearchQueryChange={vi.fn()}
        />
      </MemoryRouter>,
    );

    // Status/Confidence filters (first line)
    expect(screen.getByRole('tab', { name: /Excused/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Regular/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Occasional/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Infrequent/i })).toBeInTheDocument();

    // Role filters (second line)
    expect(screen.getByRole('tab', { name: 'Usher' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Greeter' })).toBeInTheDocument();
  });

  it('filters member list by Excused status when clicking Excused pill on first line', () => {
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
          selectedEntries={[entry1, entry2]}
          entriesByTimeSlot={entriesByTimeSlot}
          isCurrentSelectedSunday={true}
          excusedMap={excusedMap}
          activeTab="9AM"
          selectedRole={null}
          searchQuery=""
          onTabChange={vi.fn()}
          onRoleChange={vi.fn()}
          onSearchQueryChange={vi.fn()}
        />
      </MemoryRouter>,
    );

    // Both members initially visible
    expect(screen.getByText(mockMember1.full_name)).toBeInTheDocument();
    expect(screen.getByText(mockMember2.full_name)).toBeInTheDocument();

    // Click Excused pill on line 1
    const excusedBtn = screen.getByRole('tab', { name: /Excused/i });
    fireEvent.click(excusedBtn);

    // Only excused member 1 should be visible
    expect(screen.getByText(mockMember1.full_name)).toBeInTheDocument();
    expect(screen.queryByText(mockMember2.full_name)).not.toBeInTheDocument();
  });

  it('renders slot confidence forecast banner on scheduled Sunday', () => {
    const statsMap = new Map([
      ['m1', { attendanceScore: 10, committed: 10, attended: 10, turnupRate: 1.0 }],
      ['m2', { attendanceScore: -2, committed: 10, attended: 2, turnupRate: 0.2 }],
    ]);

    render(
      <MemoryRouter>
        <SelectedDateDetails
          viewYear={2026}
          viewMonthIndex={8}
          selectedDayNumber={20}
          selectedMilestones={[]}
          selectedEntries={[entry1, entry2]}
          entriesByTimeSlot={entriesByTimeSlot}
          isCurrentSelectedSunday={true}
          attendanceScoreMap={statsMap}
          activeTab="9AM"
          selectedRole={null}
          searchQuery=""
          onTabChange={vi.fn()}
          onRoleChange={vi.fn()}
          onSearchQueryChange={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText(/Realistic Expected Turnup:/i)).toBeInTheDocument();
    expect(screen.getByText(/confidence/i)).toBeInTheDocument();
    expect(screen.getByText('Volunteer Staffing Forecast')).toBeInTheDocument();
  });

  it('combines confidence tier filter from first line and role filter from second line', () => {
    const statsMap = new Map([
      ['m1', { attendanceScore: 10, committed: 10, attended: 10, turnupRate: 1.0 }], // Solid, Usher
      ['m2', { attendanceScore: -2, committed: 10, attended: 2, turnupRate: 0.2 }], // At Risk, Greeter
    ]);
    const handleRoleChange = vi.fn();

    const { rerender } = render(
      <MemoryRouter>
        <SelectedDateDetails
          viewYear={2026}
          viewMonthIndex={8}
          selectedDayNumber={20}
          selectedMilestones={[]}
          selectedEntries={[entry1, entry2]}
          entriesByTimeSlot={entriesByTimeSlot}
          isCurrentSelectedSunday={true}
          attendanceScoreMap={statsMap}
          activeTab="9AM"
          selectedRole={null}
          searchQuery=""
          onTabChange={vi.fn()}
          onRoleChange={handleRoleChange}
          onSearchQueryChange={vi.fn()}
        />
      </MemoryRouter>,
    );

    // Both members initially visible
    expect(screen.getByText(mockMember1.full_name)).toBeInTheDocument();
    expect(screen.getByText(mockMember2.full_name)).toBeInTheDocument();

    // Click Regular filter pill on line 1
    const solidBtn = screen.getByRole('tab', { name: /Regular/i });
    fireEvent.click(solidBtn);

    // Only Solid member (m1, Usher) visible
    expect(screen.getByText(mockMember1.full_name)).toBeInTheDocument();
    expect(screen.queryByText(mockMember2.full_name)).not.toBeInTheDocument();

    // Click Greeter role on line 2
    const greeterBtn = screen.getByRole('tab', { name: 'Greeter' });
    fireEvent.click(greeterBtn);
    expect(handleRoleChange).toHaveBeenCalledWith('Greeter');

    // Rerender with selectedRole="Greeter" while Solid is active -> no matches (m1 is Usher, m2 is At Risk)
    rerender(
      <MemoryRouter>
        <SelectedDateDetails
          viewYear={2026}
          viewMonthIndex={8}
          selectedDayNumber={20}
          selectedMilestones={[]}
          selectedEntries={[entry1, entry2]}
          entriesByTimeSlot={entriesByTimeSlot}
          isCurrentSelectedSunday={true}
          attendanceScoreMap={statsMap}
          activeTab="9AM"
          selectedRole="Greeter"
          searchQuery=""
          onTabChange={vi.fn()}
          onRoleChange={handleRoleChange}
          onSearchQueryChange={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText(/No regular volunteers found for role "Greeter"/i)).toBeInTheDocument();
    expect(screen.queryByText(mockMember1.full_name)).not.toBeInTheDocument();
    expect(screen.queryByText(mockMember2.full_name)).not.toBeInTheDocument();
  });

  it('renders Share Schedule button on scheduled Sunday and opens dialog when clicked', () => {
    render(
      <MemoryRouter>
        <SelectedDateDetails
          viewYear={2026}
          viewMonthIndex={8}
          selectedDayNumber={20}
          selectedMilestones={[]}
          selectedEntries={[entry1, entry2]}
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

    const shareButton = screen.getByRole('button', { name: /Share Schedule/i });
    expect(shareButton).toBeInTheDocument();

    fireEvent.click(shareButton);
    expect(screen.getByRole('heading', { name: 'Share Sunday Schedule' })).toBeInTheDocument();
  });

  it('renders and supports clicking the All Sunday slot tab', () => {
    const handleTabChange = vi.fn();
    render(
      <MemoryRouter>
        <SelectedDateDetails
          viewYear={2026}
          viewMonthIndex={8}
          selectedDayNumber={20}
          selectedMilestones={[]}
          selectedEntries={[entry1, entry2]}
          entriesByTimeSlot={entriesByTimeSlot}
          isCurrentSelectedSunday={true}
          activeTab="ALL"
          selectedRole={null}
          searchQuery=""
          onTabChange={handleTabChange}
          onRoleChange={vi.fn()}
          onSearchQueryChange={vi.fn()}
        />
      </MemoryRouter>,
    );

    const allSundayBtn = screen.getByRole('button', { name: /All Sunday/i });
    expect(allSundayBtn).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /9:00 AM/i }));
    expect(handleTabChange).toHaveBeenCalledWith('9AM');

    // Both entry1 and entry2 are visible in ALL tab
    expect(screen.getByText(mockMember1.full_name)).toBeInTheDocument();
    expect(screen.getByText(mockMember2.full_name)).toBeInTheDocument();
  });

  it('renders Inactive badge on member with 0 attendance data joined > 30 days ago', () => {
    const oldMember: typeof mockMember1 = {
      ...mockMember1,
      id: 'old-mem',
      first_name: 'Test One',
      last_name: 'Sample Member',
      full_name: 'Test One Sample Member',
      created_at: '2023-01-01T00:00:00Z',
    };
    const oldEntry: MemberScheduleEntry = {
      member: oldMember,
      sundayKey: 'first_sunday',
      timeSlots: ['9AM'],
    };

    render(
      <MemoryRouter>
        <SelectedDateDetails
          viewYear={2026}
          viewMonthIndex={8}
          selectedDayNumber={20}
          selectedMilestones={[]}
          selectedEntries={[oldEntry]}
          entriesByTimeSlot={{ '9AM': [oldEntry], '12NN': [], '3PM': [] }}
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

    expect(screen.getByText('Test One Sample Member')).toBeInTheDocument();
    expect(screen.getAllByText('Inactive').length).toBeGreaterThanOrEqual(2);
  });

  it('renders Inactive badge on member with 0% turnout (attended 0 commitments)', () => {
    const zeroTurnoutMember: typeof mockMember1 = {
      ...mockMember1,
      id: 'zero-mem',
      first_name: 'Test Zero',
      last_name: 'Sample Turnout',
      full_name: 'Test Zero Sample Turnout',
      created_at: '2023-01-01T00:00:00Z',
    };
    const zeroEntry: MemberScheduleEntry = {
      member: zeroTurnoutMember,
      sundayKey: 'first_sunday',
      timeSlots: ['9AM'],
    };
    const zeroStatsMap = new Map<string, MemberAttendanceStats>([
      ['zero-mem', { attendanceScore: -5, committed: 5, attended: 0, turnupRate: 0 }],
    ]);

    render(
      <MemoryRouter>
        <SelectedDateDetails
          viewYear={2026}
          viewMonthIndex={8}
          selectedDayNumber={20}
          selectedMilestones={[]}
          selectedEntries={[zeroEntry]}
          entriesByTimeSlot={{ '9AM': [zeroEntry], '12NN': [], '3PM': [] }}
          isCurrentSelectedSunday={true}
          activeTab="9AM"
          selectedRole={null}
          searchQuery=""
          attendanceScoreMap={zeroStatsMap}
          onTabChange={vi.fn()}
          onRoleChange={vi.fn()}
          onSearchQueryChange={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText('Test Zero Sample Turnout')).toBeInTheDocument();
    expect(screen.getAllByText('Inactive').length).toBeGreaterThanOrEqual(2);
  });

  it('separates At Risk and Inactive when filtering by tier tab', () => {
    const atRiskMember: typeof mockMember1 = {
      ...mockMember1,
      id: 'risk-mem',
      first_name: 'Test Risk',
      last_name: 'Sample User',
      full_name: 'Test Risk Sample User',
      created_at: '2023-01-01T00:00:00Z',
    };
    const inactiveMember: typeof mockMember2 = {
      ...mockMember2,
      id: 'inact-mem',
      first_name: 'Test Inact',
      last_name: 'Sample User',
      full_name: 'Test Inact Sample User',
      created_at: '2023-01-01T00:00:00Z',
    };
    const riskEntry: MemberScheduleEntry = {
      member: atRiskMember,
      sundayKey: 'first_sunday',
      timeSlots: ['9AM'],
    };
    const inactEntry: MemberScheduleEntry = {
      member: inactiveMember,
      sundayKey: 'first_sunday',
      timeSlots: ['9AM'],
    };
    const statsMap = new Map<string, MemberAttendanceStats>([
      ['risk-mem', { attendanceScore: -2, committed: 10, attended: 2, turnupRate: 0.2 }], // At Risk (>0 attended)
      ['inact-mem', { attendanceScore: -5, committed: 5, attended: 0, turnupRate: 0 }], // Inactive (0 attended)
    ]);

    render(
      <MemoryRouter>
        <SelectedDateDetails
          viewYear={2026}
          viewMonthIndex={8}
          selectedDayNumber={20}
          selectedMilestones={[]}
          selectedEntries={[riskEntry, inactEntry]}
          entriesByTimeSlot={{ '9AM': [riskEntry, inactEntry], '12NN': [], '3PM': [] }}
          isCurrentSelectedSunday={true}
          activeTab="9AM"
          selectedRole={null}
          searchQuery=""
          attendanceScoreMap={statsMap}
          onTabChange={vi.fn()}
          onRoleChange={vi.fn()}
          onSearchQueryChange={vi.fn()}
        />
      </MemoryRouter>,
    );

    // Both visible initially
    expect(screen.getByText('Test Risk Sample User')).toBeInTheDocument();
    expect(screen.getByText('Test Inact Sample User')).toBeInTheDocument();

    // Click Inactive tab
    const inactTab = screen.getByRole('tab', { name: /Inactive/i });
    fireEvent.click(inactTab);

    // Only Inactive member visible
    expect(screen.queryByText('Test Risk Sample User')).not.toBeInTheDocument();
    expect(screen.getByText('Test Inact Sample User')).toBeInTheDocument();

    // Click Infrequent tab
    const atRiskTab = screen.getByRole('tab', { name: /Infrequent/i });
    fireEvent.click(atRiskTab);

    // Only At Risk member visible
    expect(screen.getByText('Test Risk Sample User')).toBeInTheDocument();
    expect(screen.queryByText('Test Inact Sample User')).not.toBeInTheDocument();
  });

  it('displays the filtered results count and provides a clear filters button when filtered', () => {
    const handleRoleChange = vi.fn();
    const handleSearchChange = vi.fn();

    render(
      <MemoryRouter>
        <SelectedDateDetails
          viewYear={2026}
          viewMonthIndex={8}
          selectedDayNumber={20}
          selectedMilestones={[]}
          selectedEntries={[entry1, entry2]}
          entriesByTimeSlot={entriesByTimeSlot}
          isCurrentSelectedSunday={true}
          activeTab="9AM"
          selectedRole="Usher"
          searchQuery=""
          onTabChange={vi.fn()}
          onRoleChange={handleRoleChange}
          onSearchQueryChange={handleSearchChange}
        />
      </MemoryRouter>,
    );

    // Should show filtered count from total
    expect(screen.getByText(/Showing/i)).toBeInTheDocument();
    expect(screen.getByText(/filtered from 2/i)).toBeInTheDocument();

    // Click Clear filters
    const clearBtn = screen.getByRole('button', { name: /Clear filters/i });
    fireEvent.click(clearBtn);

    expect(handleRoleChange).toHaveBeenCalledWith(null);
    expect(handleSearchChange).toHaveBeenCalledWith('');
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
});
