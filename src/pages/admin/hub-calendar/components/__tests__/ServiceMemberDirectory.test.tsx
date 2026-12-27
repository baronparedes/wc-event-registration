import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { MemberScheduleEntry, TimeSlot } from '@/hooks/domain/members';
import type { AdminMember } from '@/lib/domain/members';

import { ServiceMemberDirectory } from '../selected-date-details/ServiceMemberDirectory';

vi.mock('@/hooks/domain/members', () => ({
  useMemberAvatarQuery: () => ({ data: null }),
}));

const sampleThresholds = {
  solid: 75,
  moderate: 45,
  defaultTurnupRate: 50,
};

const sampleMemberA: AdminMember = {
  id: 'member-a',
  member_id: 'WC-001',
  first_name: 'Test Alice',
  last_name: 'Test Santos',
  full_name: 'Test Alice Test Santos',
  nickname: 'Test Ali',
  email: 'alice@example.com',
  phone: '09171112222',
  role: 'Usher',
  is_active: true,
  date_of_birth: null,
  category: 'Women',
  extra_metadata: {},
  notes: [],
  avatar_object_key: null,
  created_at: '2025-01-01T00:00:00Z',
  updated_at: '2025-01-01T00:00:00Z',
};

const sampleMemberB: AdminMember = {
  ...sampleMemberA,
  id: 'member-b',
  member_id: 'WC-002',
  first_name: 'Test Bob',
  last_name: 'Test Reyes',
  full_name: 'Test Bob Test Reyes',
  nickname: 'Test Bobby',
  role: 'Prayer Coach',
};

const sampleEntries: MemberScheduleEntry[] = [
  { member: sampleMemberA, sundayKey: 'first_sunday', timeSlots: ['9AM'] },
  { member: sampleMemberB, sundayKey: 'first_sunday', timeSlots: ['9AM'] },
];

const slotEntries: Record<TimeSlot, MemberScheduleEntry[]> = {
  '9AM': sampleEntries,
  '12NN': [],
  '3PM': [],
};

describe('ServiceMemberDirectory', () => {
  it('renders empty state when there are no scheduled entries', () => {
    render(
      <ServiceMemberDirectory
        slot="9AM"
        selectedEntries={[]}
        entriesByTimeSlot={{ '9AM': [], '12NN': [], '3PM': [] }}
        isoDateKey="2026-12-27"
        confidenceThresholds={sampleThresholds}
        effectiveConfidence={null}
        selectedRole={null}
        searchQuery=""
        onConfidenceChange={vi.fn()}
        onRoleChange={vi.fn()}
        onSearchQueryChange={vi.fn()}
        onSelectMember={vi.fn()}
      />,
    );

    expect(screen.getByText('No members scheduled for this service.')).toBeInTheDocument();
  });

  it('handles mobile tier/role select changes and clear filters', () => {
    const onConfidenceChange = vi.fn();
    const onRoleChange = vi.fn();
    const onSearchQueryChange = vi.fn();

    render(
      <ServiceMemberDirectory
        slot="ALL"
        selectedEntries={sampleEntries}
        entriesByTimeSlot={slotEntries}
        isoDateKey="2026-12-27"
        confidenceThresholds={sampleThresholds}
        effectiveConfidence="solid"
        selectedRole="Usher"
        searchQuery="Ali"
        onConfidenceChange={onConfidenceChange}
        onRoleChange={onRoleChange}
        onSearchQueryChange={onSearchQueryChange}
        onSelectMember={vi.fn()}
      />,
    );

    const tierSelect = screen.getByLabelText('Reliability Tier');
    fireEvent.click(tierSelect);
    fireEvent.click(screen.getByRole('option', { name: 'Occasional' }));
    expect(onConfidenceChange).toHaveBeenCalledWith('moderate');

    fireEvent.click(tierSelect);
    fireEvent.click(screen.getByRole('option', { name: 'All Tiers' }));
    expect(onConfidenceChange).toHaveBeenCalledWith(null);

    const roleSelect = screen.getByLabelText('Role');
    fireEvent.click(roleSelect);
    fireEvent.click(screen.getByRole('option', { name: 'Prayer Coach' }));
    expect(onRoleChange).toHaveBeenCalledWith('Prayer Coach');

    fireEvent.click(roleSelect);
    fireEvent.click(screen.getByRole('option', { name: 'All Roles' }));
    expect(onRoleChange).toHaveBeenCalledWith(null);

    fireEvent.click(screen.getByRole('button', { name: /clear filters/i }));
    expect(onConfidenceChange).toHaveBeenCalledWith(null);
    expect(onRoleChange).toHaveBeenCalledWith(null);
    expect(onSearchQueryChange).toHaveBeenCalledWith('');
  });

  it('activates member card via Enter and Space keys and supports search input changes', () => {
    const onSelectMember = vi.fn();
    const onSearchQueryChange = vi.fn();

    render(
      <ServiceMemberDirectory
        slot="9AM"
        selectedEntries={sampleEntries}
        entriesByTimeSlot={slotEntries}
        isoDateKey="2026-12-27"
        confidenceThresholds={sampleThresholds}
        effectiveConfidence={null}
        selectedRole={null}
        searchQuery="Test Alice"
        onConfidenceChange={vi.fn()}
        onRoleChange={vi.fn()}
        onSearchQueryChange={onSearchQueryChange}
        onSelectMember={onSelectMember}
      />,
    );

    const card = screen.getByRole('button', { name: /Test Alice Test Santos/i });
    fireEvent.keyDown(card, { key: 'Enter' });
    fireEvent.keyDown(card, { key: ' ' });
    expect(onSelectMember).toHaveBeenCalledTimes(2);
    expect(onSelectMember).toHaveBeenCalledWith(sampleMemberA);

    const searchInput = screen.getByPlaceholderText(/search by name or nickname/i);
    fireEvent.change(searchInput, { target: { value: 'Bob' } });
    expect(onSearchQueryChange).toHaveBeenCalledWith('Bob');
  });

  it('renders appropriate empty messages when filters exclude all volunteers', () => {
    const { rerender } = render(
      <ServiceMemberDirectory
        slot="9AM"
        selectedEntries={sampleEntries}
        entriesByTimeSlot={slotEntries}
        isoDateKey="2026-12-27"
        confidenceThresholds={sampleThresholds}
        effectiveConfidence={null}
        selectedRole={null}
        searchQuery="NobodyMatches"
        onConfidenceChange={vi.fn()}
        onRoleChange={vi.fn()}
        onSearchQueryChange={vi.fn()}
        onSelectMember={vi.fn()}
      />,
    );
    expect(screen.getByText('No members match your search criteria.')).toBeInTheDocument();

    rerender(
      <ServiceMemberDirectory
        slot="9AM"
        selectedEntries={sampleEntries}
        entriesByTimeSlot={slotEntries}
        isoDateKey="2026-12-27"
        confidenceThresholds={sampleThresholds}
        effectiveConfidence="excused"
        selectedRole={null}
        searchQuery=""
        onConfidenceChange={vi.fn()}
        onRoleChange={vi.fn()}
        onSearchQueryChange={vi.fn()}
        onSelectMember={vi.fn()}
      />,
    );
    expect(screen.getByText('No excused volunteers for this service.')).toBeInTheDocument();
  });
});
