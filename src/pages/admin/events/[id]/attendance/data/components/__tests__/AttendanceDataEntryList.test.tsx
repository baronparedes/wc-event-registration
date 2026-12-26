import { faker } from '@faker-js/faker';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { RegistrantAttendanceRow } from '@/lib/domain/attendance';
import type { AttendanceField } from '@/lib/domain/attendance-fields';
import { AttendanceDataEntryList } from '@/pages/admin/events/[id]/attendance/data/components/AttendanceDataEntryList';

vi.mock('@/pages/admin/events/[id]/attendance/data/components/AttendanceDataEntryPanel', () => ({
  AttendanceDataEntryPanel: ({ registrant }: { registrant: { full_name: string } }) => (
    <div>Panel for {registrant.full_name}</div>
  ),
}));

vi.mock('@/components/ui/Avatar', () => ({
  Avatar: ({ name }: { name: string }) => <div aria-label={name} />,
}));

const baseFields: AttendanceField[] = [
  {
    id: 'field-1',
    event_id: 'event-1',
    field_key: 'table',
    label: 'Table Number',
    field_type: 'text',
    is_required: false,
    is_active: true,
    display_order: 0,
    options: [],
    validation_rules: {},
    created_at: '2026-07-01T00:00:00Z',
    updated_at: '2026-07-01T00:00:00Z',
  },
  {
    id: 'field-2',
    event_id: 'event-1',
    field_key: 'area',
    label: 'Area',
    field_type: 'text',
    is_required: false,
    is_active: true,
    display_order: 1,
    options: [],
    validation_rules: {},
    created_at: '2026-07-01T00:00:00Z',
    updated_at: '2026-07-01T00:00:00Z',
  },
  {
    id: 'field-3',
    event_id: 'event-1',
    field_key: 'notes',
    label: 'Notes',
    field_type: 'textarea',
    is_required: false,
    is_active: true,
    display_order: 2,
    options: [],
    validation_rules: {},
    created_at: '2026-07-01T00:00:00Z',
    updated_at: '2026-07-01T00:00:00Z',
  },
  {
    id: 'field-4',
    event_id: 'event-1',
    field_key: 'section',
    label: 'Section',
    field_type: 'text',
    is_required: false,
    is_active: true,
    display_order: 3,
    options: [],
    validation_rules: {},
    created_at: '2026-07-01T00:00:00Z',
    updated_at: '2026-07-01T00:00:00Z',
  },
];

describe('AttendanceDataEntryList', () => {
  it('renders empty state when there are no registrants', () => {
    render(
      <AttendanceDataEntryList
        eventId="event-1"
        registrants={[]}
        fields={baseFields}
        allAttendees={[]}
        registrationFields={[]}
      />,
    );

    expect(screen.getByText('No matching attendees')).toBeInTheDocument();
    expect(
      screen.getByText('Try adjusting your role, dynamic field, or grouping filters.'),
    ).toBeInTheDocument();
  });

  it('renders default core columns and hides attendance field columns', () => {
    const nickname = faker.person.firstName();
    const lastName = faker.person.lastName();
    const email = faker.internet.exampleEmail();
    const registrants: RegistrantAttendanceRow[] = [
      {
        attendee_kind: 'registered',
        registration_id: 'reg-1',
        public_registration_id: null,
        member_id: 'MID-001',
        nickname,
        last_name: lastName,
        full_name: `${nickname} ${lastName}`,
        email,
        role: 'Volunteer',
        category: 'North Team',
        check_in_status: 'checked_in',
        answers: [
          {
            id: 'ans-1',
            registration_id: 'reg-1',
            public_registration_id: null,
            attendance_field_id: 'field-1',
            answer_text: '50',
            answer_number: null,
            created_at: '2026-07-01T00:00:00Z',
            updated_at: '2026-07-01T00:00:00Z',
          },
          {
            id: 'ans-2',
            registration_id: 'reg-1',
            public_registration_id: null,
            attendance_field_id: 'field-2',
            answer_text: null,
            answer_number: 2,
            created_at: '2026-07-01T00:00:00Z',
            updated_at: '2026-07-01T00:00:00Z',
          },
        ],
      },
    ];

    render(
      <AttendanceDataEntryList
        eventId="event-1"
        registrants={registrants}
        fields={baseFields}
        allAttendees={[
          {
            attendee_kind: 'registered',
            registration_id: 'reg-1',
            public_registration_id: null,
            user_id: 'user-1',
            member_id: 'MID-001',
            nickname,
            last_name: lastName,
            full_name: `${nickname} ${lastName}`,
            email,
            role: 'Volunteer',
            category: 'North Team',
            registration_status: 'submitted',
            submitted_at: '2026-07-01T00:00:00Z',
            check_in_status: 'checked_in',
            official_check_in_time: null,
            registration_answers: [],
            attendance_answers: [],
          },
        ]}
        registrationFields={[]}
      />,
    );

    expect(screen.queryByText('Table Number')).not.toBeInTheDocument();
    expect(screen.queryByText('Area')).not.toBeInTheDocument();
    expect(screen.queryByText('Notes')).not.toBeInTheDocument();

    expect(screen.queryByText(email)).not.toBeInTheDocument();
    expect(screen.getByText('Volunteer')).toBeInTheDocument();
    expect(screen.getByText('North Team')).toBeInTheDocument();
    expect(screen.getByText('MID-001')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit attendance details' })).toBeInTheDocument();
  });

  it('renders selected registration and attendance fields as columns', () => {
    const registrants: RegistrantAttendanceRow[] = [
      {
        attendee_kind: 'registered',
        registration_id: 'reg-6',
        public_registration_id: null,
        member_id: 'MID-006',
        nickname: 'Test Visible',
        last_name: 'Test Fields User',
        full_name: 'Test Visible Fields User',
        email: 'visible@example.com',
        role: 'Member',
        category: 'Adult',
        check_in_status: 'checked_in',
        answers: [],
      },
    ];

    render(
      <AttendanceDataEntryList
        eventId="event-1"
        registrants={registrants}
        fields={baseFields}
        allAttendees={[
          {
            attendee_kind: 'registered',
            registration_id: 'reg-6',
            public_registration_id: null,
            user_id: 'user-6',
            member_id: 'MID-006',
            nickname: 'Test Visible',
            last_name: 'Test Fields User',
            full_name: 'Test Visible Fields User',
            email: 'visible@example.com',
            role: 'Member',
            category: 'Adult',
            registration_status: 'submitted',
            submitted_at: '2026-07-01T00:00:00Z',
            check_in_status: 'checked_in',
            official_check_in_time: null,
            registration_answers: [
              {
                event_field_id: 'event-field-1',
                field_type: 'select',
                field_key: 'service',
                label: 'Service',
                answer_text: '9AM',
                answer_number: null,
              },
            ],
            attendance_answers: [
              {
                attendance_field_id: 'attendance-field-1',
                field_type: 'text',
                field_key: 'area',
                label: 'Area',
                answer_text: 'North',
                answer_number: null,
              },
            ],
          },
        ]}
        registrationFields={[]}
        visibleFields={[
          { source: 'registration', fieldKey: 'service', label: 'Service' },
          { source: 'attendance', fieldKey: 'area', label: 'Area' },
        ]}
      />,
    );

    expect(screen.getByText('Service')).toBeInTheDocument();
    expect(screen.getByText('Area')).toBeInTheDocument();
    expect(screen.getByText('9AM')).toBeInTheDocument();
    expect(screen.getByText('North')).toBeInTheDocument();
  });

  it('opens panel on row click and shows fallback values for missing optional columns', () => {
    const nickname = faker.person.firstName();
    const lastName = faker.person.lastName();
    const fullName = `${nickname} ${lastName}`;
    const registrants: RegistrantAttendanceRow[] = [
      {
        attendee_kind: 'registered',
        registration_id: 'reg-2',
        public_registration_id: null,
        member_id: 'MID-002',
        full_name: fullName,
        last_name: lastName,
        nickname,
        email: null,
        answers: [],
      },
    ];

    render(
      <AttendanceDataEntryList
        eventId="event-1"
        registrants={registrants}
        fields={[]}
        allAttendees={[]}
        registrationFields={[]}
      />,
    );

    expect(screen.queryByText('MID-002')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Fill in attendance details' })).toBeInTheDocument();

    fireEvent.click(screen.getByText(fullName));

    expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument();
  });

  it('renders public attendees by full name in attendee column', () => {
    const nickname = faker.person.firstName();
    const lastName = faker.person.lastName();
    const fullName = `${nickname} ${lastName}`;
    const registrants: RegistrantAttendanceRow[] = [
      {
        attendee_kind: 'public',
        registration_id: null,
        public_registration_id: 'pub-1',
        member_id: null,
        nickname,
        last_name: lastName,
        full_name: fullName,
        email: 'guest@example.com',
        role: null,
        category: null,
        check_in_status: 'not_checked_in',
        answers: [],
      },
    ];

    render(
      <AttendanceDataEntryList
        eventId="event-1"
        registrants={registrants}
        fields={[]}
        allAttendees={[]}
        registrationFields={[]}
      />,
    );

    expect(screen.getByText(fullName)).toBeInTheDocument();
  });

  it('shows "Edit" button when attendance answers are filled', () => {
    const registrants: RegistrantAttendanceRow[] = [
      {
        attendee_kind: 'registered',
        registration_id: 'reg-3',
        public_registration_id: null,
        member_id: 'MID-003',
        nickname: faker.person.firstName(),
        last_name: faker.person.lastName(),
        full_name: faker.person.fullName(),
        email: faker.internet.exampleEmail(),
        role: 'Staff',
        category: 'Team Lead',
        check_in_status: 'checked_in',
        answers: [
          {
            id: 'ans-3',
            registration_id: 'reg-3',
            public_registration_id: null,
            attendance_field_id: 'field-1',
            answer_text: '12',
            answer_number: null,
            created_at: '2026-07-01T00:00:00Z',
            updated_at: '2026-07-01T00:00:00Z',
          },
          {
            id: 'ans-4',
            registration_id: 'reg-3',
            public_registration_id: null,
            attendance_field_id: 'field-2',
            answer_text: 'North',
            answer_number: null,
            created_at: '2026-07-01T00:00:00Z',
            updated_at: '2026-07-01T00:00:00Z',
          },
        ],
      },
    ];

    render(
      <AttendanceDataEntryList
        eventId="event-1"
        registrants={registrants}
        fields={baseFields}
        allAttendees={[]}
        registrationFields={[]}
      />,
    );

    expect(screen.getByRole('button', { name: 'Edit attendance details' })).toBeInTheDocument();
  });

  it('renders groups with labels and attendee counts', () => {
    const registrants: RegistrantAttendanceRow[] = [
      {
        attendee_kind: 'registered',
        registration_id: 'reg-4',
        public_registration_id: null,
        member_id: 'MID-004',
        nickname: faker.person.firstName(),
        last_name: faker.person.lastName(),
        full_name: faker.person.fullName(),
        email: faker.internet.exampleEmail(),
        role: 'Volunteer',
        category: 'Team A',
        check_in_status: 'checked_in',
        answers: [],
      },
      {
        attendee_kind: 'registered',
        registration_id: 'reg-5',
        public_registration_id: null,
        member_id: 'MID-005',
        nickname: faker.person.firstName(),
        last_name: faker.person.lastName(),
        full_name: faker.person.fullName(),
        email: faker.internet.exampleEmail(),
        role: 'Volunteer',
        category: 'Team B',
        check_in_status: 'not_checked_in',
        answers: [],
      },
    ];

    const groups = [
      {
        key: 'team-a',
        label: 'Team A Group',
        registrants: [registrants[0]],
      },
      {
        key: 'team-b',
        label: 'Team B Group',
        registrants: [registrants[1]],
      },
    ];

    render(
      <AttendanceDataEntryList
        eventId="event-1"
        registrants={[]}
        groups={groups}
        fields={baseFields}
        allAttendees={[]}
        registrationFields={[]}
      />,
    );

    expect(screen.getByText('Team A Group')).toBeInTheDocument();
    expect(screen.getByText('Team B Group')).toBeInTheDocument();
    expect(screen.getAllByText('1 attendee')).toHaveLength(2);
  });

  it('toggles desktop view mode between grid and table', () => {
    const registrants: RegistrantAttendanceRow[] = [
      {
        attendee_kind: 'registered',
        registration_id: 'reg-toggle',
        public_registration_id: null,
        nickname: 'Test Toggle',
        last_name: 'Test User',
        member_id: 'MID-100',
        full_name: 'Test Toggle User',
        email: 'toggle@example.com',
        role: 'Admin',
        category: 'Management',
        check_in_status: 'checked_in',
        answers: [],
      },
    ];

    render(
      <AttendanceDataEntryList
        eventId="event-1"
        registrants={registrants}
        fields={baseFields}
        allAttendees={[]}
        registrationFields={[]}
      />,
    );

    const viewGroup = screen.getByRole('group', { name: 'Desktop view mode' });
    expect(viewGroup).toBeInTheDocument();
    const tableBtn = screen.getByRole('button', { name: 'Table' });
    fireEvent.click(tableBtn);
    expect(localStorage.getItem('wc:attendance-data:desktop-view-mode')).toBe('table');
  });

  it('opens edit panel when Edit button is clicked', () => {
    const fullName = faker.person.fullName();
    const registrants: RegistrantAttendanceRow[] = [
      {
        attendee_kind: 'registered',
        registration_id: 'reg-6',
        public_registration_id: null,
        nickname: faker.person.firstName(),
        last_name: faker.person.lastName(),
        member_id: 'MID-006',
        full_name: fullName,
        email: faker.internet.exampleEmail(),
        role: 'Admin',
        category: 'Management',
        check_in_status: 'checked_in',
        answers: [
          {
            id: 'ans-5',
            registration_id: 'reg-6',
            public_registration_id: null,
            attendance_field_id: 'field-1',
            answer_text: 'Area A',
            answer_number: null,
            created_at: '2026-07-01T00:00:00Z',
            updated_at: '2026-07-01T00:00:00Z',
          },
        ],
      },
    ];

    render(
      <AttendanceDataEntryList
        eventId="event-1"
        registrants={registrants}
        fields={baseFields}
        allAttendees={[]}
        registrationFields={[]}
      />,
    );

    const editButton = screen.getByRole('button', { name: 'Edit attendance details' });
    fireEvent.click(editButton);

    expect(screen.getByText(`Panel for ${fullName}`)).toBeInTheDocument();
  });
});
