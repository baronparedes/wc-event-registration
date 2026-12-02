import type { AttendeeSearchResult } from '@/lib/domain/attendance';

import {
  type AttendeeViewConfig,
  type DynamicFieldRef,
  collectDynamicFieldOptions,
} from '../index';

export function makeAttendee(overrides: Partial<AttendeeSearchResult>): AttendeeSearchResult {
  return {
    attendee_kind: 'registered',
    registration_id: 'reg-1',
    public_registration_id: null,
    user_id: 'user-1',
    member_id: 'M-001',
    nickname: 'Test Alpha',
    last_name: 'Test Member',
    full_name: 'Test Alpha Member',
    email: 'alpha@example.com',
    role: 'Member',
    category: 'Adult',
    registration_status: 'submitted',
    submitted_at: '2026-07-18T10:00:00.000Z',
    check_in_status: 'not_checked_in',
    official_check_in_time: null,
    registration_answers: [],
    attendance_answers: [],
    ...overrides,
  };
}

export function findField(
  fields: ReturnType<typeof collectDynamicFieldOptions>,
  source: DynamicFieldRef['source'],
  fieldKey: string,
): DynamicFieldRef {
  const field = fields.find((item) => item.source === source && item.fieldKey === fieldKey);
  if (!field) {
    throw new Error(`Missing dynamic field ${source}:${fieldKey}`);
  }
  return field;
}

export const defaultViewConfig: AttendeeViewConfig = {
  nameOrMemberQuery: '',
  role: [],
  category: 'all',
  checkInStatus: 'all',
  dynamicFilters: [],
  groupBy: [],
  visibleFields: [],
};
