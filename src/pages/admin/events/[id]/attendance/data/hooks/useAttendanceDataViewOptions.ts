import { useMemo } from 'react';

import type { AttendeeSearchResult } from '@/lib/domain/attendance';
import type { AttendanceField } from '@/lib/domain/attendance-fields';
import {
  type DynamicFieldOption,
  type DynamicFieldRef,
  collectDynamicFieldOptions,
} from '@/lib/domain/attendance-views';
import type { AdminEventField } from '@/lib/domain/event-fields';

type UseAttendanceDataViewOptionsParams = {
  attendees: AttendeeSearchResult[];
  attendanceFields: AttendanceField[];
  registrationFields: AdminEventField[];
};

type AttendanceDataViewOptions = {
  dynamicFieldOptions: DynamicFieldOption[];
  registrationDynamicFieldOptions: DynamicFieldOption[];
  attendanceDynamicFieldOptions: DynamicFieldOption[];
  memberDynamicFieldOptions: DynamicFieldOption[];
  roleOptions: string[];
  categoryOptions: string[];
};

const memberFieldDefinitions: DynamicFieldRef[] = [
  { source: 'member', fieldKey: 'member_id', label: 'RFID', sortOrder: 0 },
  { source: 'role', fieldKey: 'role', label: 'Role', sortOrder: 1 },
  { source: 'category', fieldKey: 'category', label: 'Category', sortOrder: 2 },
  { source: 'member', fieldKey: 'email', label: 'Email', sortOrder: 3 },
  { source: 'member', fieldKey: 'phone', label: 'Contact Number', sortOrder: 4 },
  { source: 'member', fieldKey: 'avatar', label: 'Avatar', sortOrder: 5 },
  { source: 'member', fieldKey: 'checked_in_slot', label: 'Checked In Slot', sortOrder: 6 },
  { source: 'member', fieldKey: 'check_in_status', label: 'Check-In Indicator', sortOrder: 7 },
];

function getUniqueValues(attendees: AttendeeSearchResult[], field: keyof AttendeeSearchResult) {
  return [
    ...new Set(
      attendees
        .map((attendee) => {
          const value = attendee[field];
          return typeof value === 'string' ? value.trim() : null;
        })
        .filter((value): value is string => Boolean(value)),
    ),
  ].sort((a, b) => a.localeCompare(b));
}

const MEMBER_UNIQUE_VALUE_FIELDS: Partial<Record<string, keyof AttendeeSearchResult>> = {
  member_id: 'member_id',
  role: 'role',
  category: 'category',
  email: 'email',
  phone: 'phone',
};

export function useAttendanceDataViewOptions({
  attendees,
  attendanceFields,
  registrationFields,
}: UseAttendanceDataViewOptionsParams): AttendanceDataViewOptions {
  const memberDynamicFieldOptions = useMemo(
    () =>
      memberFieldDefinitions.map((field) => {
        const attendeeKey = MEMBER_UNIQUE_VALUE_FIELDS[field.fieldKey];
        return {
          ...field,
          token: `${field.source}:${field.fieldKey}`,
          values: attendeeKey ? getUniqueValues(attendees, attendeeKey) : [],
        };
      }),
    [attendees],
  );

  const seededDynamicFields = useMemo(
    () => [
      ...registrationFields
        .filter((field) => field.is_active)
        .map((field) => ({
          source: 'registration' as const,
          fieldKey: field.field_key,
          label: field.label,
          sortOrder: field.display_order,
          fieldType: field.field_type,
        })),
      ...attendanceFields.map((field) => ({
        source: 'attendance' as const,
        fieldKey: field.field_key,
        label: field.label,
        sortOrder: field.display_order,
        fieldType: field.field_type,
      })),
      ...memberDynamicFieldOptions,
    ],
    [attendanceFields, memberDynamicFieldOptions, registrationFields],
  );

  const dynamicFieldOptions = useMemo(
    () => collectDynamicFieldOptions(attendees, seededDynamicFields),
    [attendees, seededDynamicFields],
  );

  return {
    dynamicFieldOptions,
    registrationDynamicFieldOptions: dynamicFieldOptions.filter(
      (field) => field.source === 'registration',
    ),
    attendanceDynamicFieldOptions: dynamicFieldOptions.filter(
      (field) => field.source === 'attendance',
    ),
    memberDynamicFieldOptions: dynamicFieldOptions.filter(
      (field) =>
        field.source === 'member' || field.source === 'role' || field.source === 'category',
    ),
    roleOptions: getUniqueValues(attendees, 'role'),
    categoryOptions: getUniqueValues(attendees, 'category'),
  };
}
