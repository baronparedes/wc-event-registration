import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { MemberScheduleEntry } from '@/hooks/domain/members';
import type { AdminMember, MemberAttendanceStats } from '@/lib/domain/members';

import { VolunteerStaffingModeler } from '../VolunteerStaffingModeler';

vi.mock('@/hooks/domain/auth', () => ({
  useAdminAuthQuery: () => ({
    can: () => true,
  }),
}));

function createMockMember(id: string, name: string, role: string): AdminMember {
  return {
    id,
    member_id: `MEM-${id}`,
    avatar_object_key: null,
    is_active: true,
    first_name: name,
    last_name: 'Test',
    nickname: name,
    full_name: `${name} Test`,
    email: `${name.toLowerCase()}@test.com`,
    phone: null,
    date_of_birth: '1990-01-01',
    role,
    category: 'adult',
    created_at: '2025-01-01',
    updated_at: '2025-01-01',
    extra_metadata: {},
    notes: [],
  };
}

function createScheduleEntry(member: AdminMember, timeSlots = ['9AM']): MemberScheduleEntry {
  return {
    member,
    sundayKey: 'first_sunday',
    timeSlots: timeSlots as ('9AM' | '12NN' | '3PM')[],
  };
}

describe('VolunteerStaffingModeler', () => {
  const defaultTargets = {
    '9AM': {
      Usher: 25,
      'Backroom Support': 10,
      'Prayer Coach': 50,
      'IMT Support': 4,
      'VMT Support': 2,
    },
    '12NN': {
      Usher: 25,
      'Backroom Support': 10,
      'Prayer Coach': 50,
      'IMT Support': 4,
      'VMT Support': 2,
    },
    '3PM': {
      Usher: 25,
      'Backroom Support': 10,
      'Prayer Coach': 50,
      'IMT Support': 4,
      'VMT Support': 2,
    },
  };

  const onSaveTargetsMock = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders overall staffing summary and role breakdown', () => {
    const m1 = createMockMember('1', 'Alice', 'Usher');
    const m2 = createMockMember('2', 'Bob', 'Prayer Coach');

    const entriesBySlot = {
      '9AM': [createScheduleEntry(m1, ['9AM']), createScheduleEntry(m2, ['9AM'])],
      '12NN': [],
      '3PM': [],
    };

    const statsMap = new Map<string, MemberAttendanceStats>([
      ['1', { attendanceScore: 10, committed: 10, attended: 10, turnupRate: 1.0 }],
      ['2', { attendanceScore: 10, committed: 10, attended: 10, turnupRate: 1.0 }],
    ]);

    render(
      <VolunteerStaffingModeler
        entriesByTimeSlot={entriesBySlot}
        activeSlot="9AM"
        isoDateKey="2026-10-04"
        targets={defaultTargets}
        onSaveTargets={onSaveTargetsMock}
        attendanceScoreMap={statsMap}
      />,
    );

    expect(screen.getByText('Volunteer Staffing Forecast')).toBeInTheDocument();
    expect(screen.getByText(/Total Target:/i)).toBeInTheDocument();
    expect(screen.getByText('91')).toBeInTheDocument();

    // 2 turnup vs 91 target -> 89 needed
    expect(screen.getByText('89 Still Needed')).toBeInTheDocument();

    // Check role cards
    expect(screen.getByText('Need 24')).toBeInTheDocument(); // Usher (25 - 1)
    expect(screen.getByText('Need 49')).toBeInTheDocument(); // Prayer Coach (50 - 1)
  });

  it('renders all Sunday forecast when activeSlot is ALL', () => {
    const m1 = createMockMember('1', 'Alice', 'Usher');
    const m2 = createMockMember('2', 'Bob', 'Usher');

    const entriesBySlot = {
      '9AM': [createScheduleEntry(m1, ['9AM'])],
      '12NN': [createScheduleEntry(m2, ['12NN'])],
      '3PM': [],
    };

    render(
      <VolunteerStaffingModeler
        entriesByTimeSlot={entriesBySlot}
        activeSlot="ALL"
        isoDateKey="2026-10-04"
        targets={defaultTargets}
        onSaveTargets={onSaveTargetsMock}
      />,
    );

    // Target across all 3 slots is 91 * 3 = 273
    expect(screen.getByText('273')).toBeInTheDocument();
  });

  it('opens target configuration modal from the header action', () => {
    render(
      <VolunteerStaffingModeler
        entriesByTimeSlot={{ '9AM': [], '12NN': [], '3PM': [] }}
        activeSlot="9AM"
        isoDateKey="2026-10-04"
        targets={defaultTargets}
        onSaveTargets={onSaveTargetsMock}
      />,
    );

    const configTargetsBtn = screen.getByRole('button', { name: /Configure Targets/i });
    fireEvent.click(configTargetsBtn);

    expect(
      screen.getByRole('heading', { name: /Configure Volunteer Targets & Thresholds/i }),
    ).toBeInTheDocument();
  });

  it('uses custom confidence thresholds when provided', () => {
    // 2 unrated volunteers with default 80% baseline -> round(1.6) = 2 turnup
    // With custom baseline of 40% (0.4) -> round(0.8) = 1 turnup
    const m1 = createMockMember('1', 'Alice', 'Usher');
    const m2 = createMockMember('2', 'Bob', 'Usher');

    const entriesBySlot = {
      '9AM': [createScheduleEntry(m1, ['9AM']), createScheduleEntry(m2, ['9AM'])],
      '12NN': [],
      '3PM': [],
    };

    render(
      <VolunteerStaffingModeler
        entriesByTimeSlot={entriesBySlot}
        activeSlot="9AM"
        isoDateKey="2026-10-04"
        targets={defaultTargets}
        onSaveTargets={onSaveTargetsMock}
        thresholds={{ solid: 0.7, moderate: 0.4, defaultTurnupRate: 0.4 }}
      />,
    );

    // Expected turnup should be ~1
    expect(screen.getByText('~1')).toBeInTheDocument();
  });

  it('triggers onOpenStandIn when View Recommendations button is clicked on deficit card', () => {
    const onOpenStandInMock = vi.fn();
    const entriesBySlot = {
      '9AM': [],
      '12NN': [],
      '3PM': [],
    };

    render(
      <VolunteerStaffingModeler
        entriesByTimeSlot={entriesBySlot}
        activeSlot="9AM"
        isoDateKey="2026-10-04"
        targets={defaultTargets}
        onSaveTargets={onSaveTargetsMock}
        onOpenStandIn={onOpenStandInMock}
      />,
    );

    const standInButtons = screen.getAllByRole('button', { name: /View Recommendations/i });
    expect(standInButtons.length).toBeGreaterThan(0);

    fireEvent.click(standInButtons[0]);
    expect(onOpenStandInMock).toHaveBeenCalledWith('Usher', '9AM', 25);
  });

  it('renders Target Met badge and Filled/No Target role badges when targets are met', () => {
    const m1 = createMockMember('1', 'Alice', 'Usher');
    const entriesBySlot = {
      '9AM': [createScheduleEntry(m1, ['9AM'])],
      '12NN': [],
      '3PM': [],
    };

    const statsMap = new Map<string, MemberAttendanceStats>([
      ['1', { attendanceScore: 10, committed: 10, attended: 10, turnupRate: 1.0 }],
    ]);

    const zeroTargets = {
      '9AM': {
        Usher: 1, // Filled
        'Backroom Support': 0, // No Target
        'Prayer Coach': 0,
        'IMT Support': 0,
        'VMT Support': 0,
      },
      '12NN': {
        Usher: 0,
        'Backroom Support': 0,
        'Prayer Coach': 0,
        'IMT Support': 0,
        'VMT Support': 0,
      },
      '3PM': {
        Usher: 0,
        'Backroom Support': 0,
        'Prayer Coach': 0,
        'IMT Support': 0,
        'VMT Support': 0,
      },
    };

    render(
      <VolunteerStaffingModeler
        entriesByTimeSlot={entriesBySlot}
        activeSlot="9AM"
        isoDateKey="2026-10-04"
        targets={zeroTargets}
        onSaveTargets={onSaveTargetsMock}
        attendanceScoreMap={statsMap}
      />,
    );

    expect(screen.getByText('Target Met')).toBeInTheDocument();
    expect(screen.getByText('Filled')).toBeInTheDocument();
    expect(screen.getAllByText('No Target').length).toBeGreaterThan(0);
  });

  it('displays excused counts in summary and role card when excused volunteers exist', () => {
    const m1 = createMockMember('1', 'Alice', 'Usher');
    const entriesBySlot = {
      '9AM': [createScheduleEntry(m1, ['9AM'])],
      '12NN': [],
      '3PM': [],
    };

    const excusedMap = new Map([['2026-10-04', new Map([['1', new Set<'9AM'>(['9AM'])]])]]);

    render(
      <VolunteerStaffingModeler
        entriesByTimeSlot={entriesBySlot}
        activeSlot="9AM"
        isoDateKey="2026-10-04"
        targets={defaultTargets}
        onSaveTargets={onSaveTargetsMock}
        excusedMap={excusedMap}
      />,
    );

    expect(screen.getByText(/\(1 scheduled, 1 excused\)/i)).toBeInTheDocument();
    expect(screen.getByText(/1 scheduled • 1 excused/i)).toBeInTheDocument();
  });

  it('passes 9AM slot fallback when View Recommendations is clicked with activeSlot ALL', () => {
    const onOpenStandInMock = vi.fn();
    const entriesBySlot = {
      '9AM': [],
      '12NN': [],
      '3PM': [],
    };

    render(
      <VolunteerStaffingModeler
        entriesByTimeSlot={entriesBySlot}
        activeSlot="ALL"
        isoDateKey="2026-10-04"
        targets={defaultTargets}
        onSaveTargets={onSaveTargetsMock}
        onOpenStandIn={onOpenStandInMock}
      />,
    );

    const standInButtons = screen.getAllByRole('button', { name: /View Recommendations/i });
    fireEvent.click(standInButtons[0]);

    expect(onOpenStandInMock).toHaveBeenCalledWith('Usher', '9AM', expect.any(Number));
  });

  it('closes configuration modal when cancel is clicked', () => {
    render(
      <VolunteerStaffingModeler
        entriesByTimeSlot={{ '9AM': [], '12NN': [], '3PM': [] }}
        activeSlot="9AM"
        isoDateKey="2026-10-04"
        targets={defaultTargets}
        onSaveTargets={onSaveTargetsMock}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Configure Targets/i }));
    expect(
      screen.getByRole('heading', { name: /Configure Volunteer Targets & Thresholds/i }),
    ).toBeInTheDocument();

    const cancelBtn = screen.getByRole('button', { name: /Cancel/i });
    fireEvent.click(cancelBtn);

    expect(
      screen.queryByRole('heading', { name: /Configure Volunteer Targets & Thresholds/i }),
    ).not.toBeInTheDocument();
  });
});
