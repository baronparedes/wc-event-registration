import { describe, expect, it } from 'vitest';

import type { AttendeeSearchResult } from '@/lib/domain/attendance';

import { buildAttendeeView, collectDynamicFieldOptions, toDynamicFieldToken } from '../index';
import { defaultViewConfig, findField, makeAttendee } from './transforms.test-helpers';

describe('attendance-views transforms: grouping & sorting', () => {
  it('groups attendees by multiple dynamic fields in ordered levels', () => {
    const attendees: AttendeeSearchResult[] = [
      makeAttendee({
        registration_id: 'reg-1',
        full_name: 'Test Alpha Member',
        registration_answers: [
          {
            event_field_id: 'field-service',
            field_type: 'select',
            field_key: 'service',
            label: 'Service',
            answer_text: '9AM',
            answer_number: null,
          },
        ],
        attendance_answers: [
          {
            attendance_field_id: 'field-area',
            field_type: 'select',
            field_key: 'area',
            label: 'Area',
            answer_text: 'North',
            answer_number: null,
          },
        ],
      }),
      makeAttendee({
        registration_id: 'reg-2',
        full_name: 'Test Beta Member',
        registration_answers: [
          {
            event_field_id: 'field-service',
            field_type: 'select',
            field_key: 'service',
            label: 'Service',
            answer_text: '9AM',
            answer_number: null,
          },
        ],
        attendance_answers: [
          {
            attendance_field_id: 'field-area',
            field_type: 'select',
            field_key: 'area',
            label: 'Area',
            answer_text: 'South',
            answer_number: null,
          },
        ],
      }),
    ];

    const fields = collectDynamicFieldOptions(attendees);
    const primary = findField(fields, 'attendance', 'area');
    const secondary = findField(fields, 'registration', 'service');

    const result = buildAttendeeView(attendees, {
      ...defaultViewConfig,
      groupBy: [primary, secondary],
    });

    const labels = result.groups.map((group) => group.label);
    const keys = result.groups.map((group) => group.key);

    expect(labels).toEqual(['North / 9AM', 'South / 9AM']);
    expect(keys).toEqual([`${'North'}|||${'9AM'}`, `${'South'}|||${'9AM'}`]);
    expect(toDynamicFieldToken(primary)).toBe('attendance:area');
  });

  it('applies category/check-in filters and keeps grouped registrants sorted by nickname then last name', () => {
    const attendees: AttendeeSearchResult[] = [
      makeAttendee({
        registration_id: 'reg-1',
        nickname: 'Test Zulu',
        last_name: 'Test Alpha',
        full_name: 'Test Alpha Zulu',
        category: 'Adult',
        check_in_status: 'checked_in',
        attendance_answers: [
          {
            attendance_field_id: 'field-area',
            field_type: 'select',
            field_key: 'area',
            label: 'Area',
            answer_text: 'North',
            answer_number: null,
          },
        ],
      }),
      makeAttendee({
        registration_id: 'reg-2',
        nickname: 'Test Alpha',
        last_name: 'Test Zulu',
        full_name: 'Test Zulu Alpha',
        category: 'Adult',
        check_in_status: 'checked_in',
        attendance_answers: [
          {
            attendance_field_id: 'field-area',
            field_type: 'select',
            field_key: 'area',
            label: 'Area',
            answer_text: 'North',
            answer_number: null,
          },
        ],
      }),
      makeAttendee({
        registration_id: 'reg-3',
        full_name: 'Test Filtered Member',
        category: 'Youth',
        check_in_status: 'not_checked_in',
        attendance_answers: [
          {
            attendance_field_id: 'field-area',
            field_type: 'select',
            field_key: 'area',
            label: 'Area',
            answer_text: 'North',
            answer_number: null,
          },
        ],
      }),
    ];

    const fields = collectDynamicFieldOptions(attendees);
    const areaField = findField(fields, 'attendance', 'area');

    const result = buildAttendeeView(attendees, {
      ...defaultViewConfig,
      category: 'Adult',
      checkInStatus: 'checked_in',
      groupBy: [areaField],
    });

    expect(result.filteredAttendees.map((item) => item.registration_id)).toEqual([
      'reg-1',
      'reg-2',
    ]);
    expect(result.groups).toHaveLength(1);
    expect(result.groups[0].key).toBe('North');
    expect(result.groups[0].registrants.map((item) => item.registration_id)).toEqual([
      'reg-2',
      'reg-1',
    ]);
  });

  it('fans out multi-select grouping into separate subgroup buckets', () => {
    const attendees: AttendeeSearchResult[] = [
      makeAttendee({
        registration_id: 'reg-1',
        full_name: 'Test Alpha Member',
        registration_answers: [
          {
            event_field_id: 'field-service',
            field_type: 'multi_select',
            field_key: 'service',
            label: 'Service',
            answer_text: '["ushering","prayer","backroom"]',
            answer_number: null,
          },
        ],
      }),
      makeAttendee({
        registration_id: 'reg-2',
        full_name: 'Test Beta Member',
        registration_answers: [
          {
            event_field_id: 'field-service',
            field_type: 'multi_select',
            field_key: 'service',
            label: 'Service',
            answer_text: '["prayer","backroom","ushering"]',
            answer_number: null,
          },
        ],
      }),
    ];

    const fields = collectDynamicFieldOptions(attendees);
    const serviceField = findField(fields, 'registration', 'service');
    const grouped = buildAttendeeView(attendees, {
      ...defaultViewConfig,
      groupBy: [serviceField],
    });

    expect(grouped.groups.map((group) => group.label)).toEqual(['backroom', 'prayer', 'ushering']);
    expect(
      grouped.groups.map((group) => group.registrants.map((item) => item.registration_id)),
    ).toEqual([
      ['reg-1', 'reg-2'],
      ['reg-1', 'reg-2'],
      ['reg-1', 'reg-2'],
    ]);
  });

  it('shows only matching subgroup when filtering and grouping on the same multi-select field', () => {
    const attendees: AttendeeSearchResult[] = [
      makeAttendee({
        registration_id: 'reg-1',
        full_name: 'Test Alpha Member',
        registration_answers: [
          {
            event_field_id: 'field-service',
            field_type: 'multi_select',
            field_key: 'service',
            label: 'Service',
            answer_text: '["ushering","prayer","backroom"]',
            answer_number: null,
          },
        ],
      }),
      makeAttendee({
        registration_id: 'reg-2',
        full_name: 'Test Beta Member',
        registration_answers: [
          {
            event_field_id: 'field-service',
            field_type: 'multi_select',
            field_key: 'service',
            label: 'Service',
            answer_text: '["prayer","backroom","ushering"]',
            answer_number: null,
          },
        ],
      }),
    ];

    const fields = collectDynamicFieldOptions(attendees);
    const serviceField = findField(fields, 'registration', 'service');
    const grouped = buildAttendeeView(attendees, {
      ...defaultViewConfig,
      dynamicFilters: [{ field: serviceField, value: 'prayer' }],
      groupBy: [serviceField],
    });

    expect(grouped.groups.map((group) => group.label)).toEqual(['prayer']);
    expect(
      grouped.groups.map((group) => group.registrants.map((item) => item.registration_id)),
    ).toEqual([['reg-1', 'reg-2']]);
  });

  it('drops attendees with missing static group values when grouping by role/category', () => {
    const attendees: AttendeeSearchResult[] = [
      makeAttendee({
        registration_id: 'reg-1',
        role: 'Member',
        category: 'Adult',
      }),
      makeAttendee({
        registration_id: 'reg-2',
        role: null,
        category: 'Adult',
      }),
      makeAttendee({
        registration_id: 'reg-3',
        role: 'Member',
        category: null,
      }),
    ];

    const groupedByRole = buildAttendeeView(attendees, {
      ...defaultViewConfig,
      groupBy: [{ source: 'role', fieldKey: 'role', label: 'Role' }],
    });

    const groupedByCategory = buildAttendeeView(attendees, {
      ...defaultViewConfig,
      groupBy: [{ source: 'category', fieldKey: 'category', label: 'Category' }],
    });

    expect(
      groupedByRole.groups.map((group) => group.registrants.map((item) => item.registration_id)),
    ).toEqual([['reg-1', 'reg-3']]);
    expect(
      groupedByCategory.groups.map((group) =>
        group.registrants.map((item) => item.registration_id),
      ),
    ).toEqual([['reg-1', 'reg-2']]);
  });

  it('fans out multi-select-toggle grouping into true-key subgroup buckets', () => {
    const attendees: AttendeeSearchResult[] = [
      makeAttendee({
        registration_id: 'reg-1',
        registration_answers: [
          {
            event_field_id: 'field-slot',
            field_type: 'multi_select_toggle',
            field_key: 'slot_choice',
            label: 'Slots',
            answer_text: '{"12NN":true,"3PM":true,"9AM":true}',
            answer_number: null,
          },
        ],
      }),
      makeAttendee({
        registration_id: 'reg-2',
        registration_answers: [
          {
            event_field_id: 'field-slot',
            field_type: 'multi_select_toggle',
            field_key: 'slot_choice',
            label: 'Slots',
            answer_text: '{"12NN":true,"9AM":true}',
            answer_number: null,
          },
        ],
      }),
    ];

    const fields = collectDynamicFieldOptions(attendees);
    const slotField = findField(fields, 'registration', 'slot_choice');
    const grouped = buildAttendeeView(attendees, {
      ...defaultViewConfig,
      groupBy: [slotField],
    });

    expect(grouped.groups.map((group) => group.label)).toEqual(['12NN', '3PM', '9AM']);
    expect(
      grouped.groups.map((group) => group.registrants.map((item) => item.registration_id)),
    ).toEqual([['reg-1', 'reg-2'], ['reg-1'], ['reg-1', 'reg-2']]);
  });

  it('sorts service-like time groups chronologically when groupSort is time_asc', () => {
    const attendees: AttendeeSearchResult[] = [
      makeAttendee({
        registration_id: 'reg-1',
        registration_answers: [
          {
            event_field_id: 'field-slot',
            field_type: 'multi_select_toggle',
            field_key: 'slot_choice',
            label: 'Slots',
            answer_text: '{"12NN":true,"3PM":true,"9AM":true}',
            answer_number: null,
          },
        ],
      }),
    ];

    const fields = collectDynamicFieldOptions(attendees);
    const slotField = findField(fields, 'registration', 'slot_choice');
    const grouped = buildAttendeeView(attendees, {
      ...defaultViewConfig,
      groupBy: [{ ...slotField, groupSort: 'time_asc' }],
    });

    expect(grouped.groups.map((group) => group.label)).toEqual(['9AM', '12NN', '3PM']);
  });

  it('sorts actual date-time group labels chronologically when groupSort is time_asc', () => {
    const attendees: AttendeeSearchResult[] = [
      makeAttendee({
        registration_id: 'reg-1',
        registration_answers: [
          {
            event_field_id: 'field-slot',
            field_type: 'multi_select_toggle',
            field_key: 'service_datetime',
            label: 'Service DateTime',
            answer_text:
              '{"2026-07-27 12:00 PM":true,"2026-07-27 3:00 PM":true,"2026-07-27 9:00 AM":true}',
            answer_number: null,
          },
        ],
      }),
    ];

    const fields = collectDynamicFieldOptions(attendees);
    const slotField = findField(fields, 'registration', 'service_datetime');
    const grouped = buildAttendeeView(attendees, {
      ...defaultViewConfig,
      groupBy: [{ ...slotField, groupSort: 'time_asc' }],
    });

    expect(grouped.groups.map((group) => group.label)).toEqual([
      '2026-07-27 9:00 AM',
      '2026-07-27 12:00 PM',
      '2026-07-27 3:00 PM',
    ]);
  });

  it('keeps public attendees grouped by selected toggle keys regardless of boolean value', () => {
    const attendees: AttendeeSearchResult[] = [
      makeAttendee({
        attendee_kind: 'public',
        registration_id: 'public-reg-1',
        public_registration_id: 'public-reg-1',
        member_id: null,
        registration_answers: [
          {
            event_field_id: 'field-slot',
            field_type: 'multi_select_toggle',
            field_key: 'slot_choice',
            label: 'Slots',
            answer_text: '{"3PM": false}',
            answer_number: null,
          },
        ],
      }),
    ];

    const fields = collectDynamicFieldOptions(attendees);
    const slotField = findField(fields, 'registration', 'slot_choice');

    const grouped = buildAttendeeView(attendees, {
      ...defaultViewConfig,
      dynamicFilters: [{ field: slotField, value: '3PM' }],
      groupBy: [slotField],
    });

    expect(grouped.filteredAttendees.map((attendee) => attendee.registration_id)).toEqual([
      'public-reg-1',
    ]);
    expect(grouped.groups.map((group) => group.label)).toEqual(['3PM']);
    expect(grouped.groups[0].registrants.map((item) => item.public_registration_id)).toEqual([
      'public-reg-1',
    ]);
  });

  it('excludes malformed toggle grouping values while preserving valid deduped selected keys', () => {
    const attendees: AttendeeSearchResult[] = [
      makeAttendee({
        registration_id: 'reg-1',
        registration_answers: [
          {
            event_field_id: 'field-slot',
            field_type: 'multi_select_toggle',
            field_key: 'slot_choice',
            label: 'Slots',
            answer_text: null,
            answer_number: null,
          },
        ],
      }),
      makeAttendee({
        registration_id: 'reg-2',
        registration_answers: [
          {
            event_field_id: 'field-slot',
            field_type: 'multi_select_toggle',
            field_key: 'slot_choice',
            label: 'Slots',
            answer_text: '["not-an-object"]',
            answer_number: null,
          },
        ],
      }),
      makeAttendee({
        registration_id: 'reg-3',
        registration_answers: [
          {
            event_field_id: 'field-slot',
            field_type: 'multi_select_toggle',
            field_key: 'slot_choice',
            label: 'Slots',
            answer_text: '{"bad"',
            answer_number: null,
          },
        ],
      }),
      makeAttendee({
        registration_id: 'reg-4',
        registration_answers: [
          {
            event_field_id: 'field-slot',
            field_type: 'multi_select_toggle',
            field_key: 'slot_choice',
            label: 'Slots',
            answer_text: '{" 9AM ":true,"9am":true,"12NN":false}',
            answer_number: null,
          },
        ],
      }),
    ];

    const fields = collectDynamicFieldOptions(attendees);
    const slotField = findField(fields, 'registration', 'slot_choice');

    const grouped = buildAttendeeView(attendees, {
      ...defaultViewConfig,
      groupBy: [slotField],
    });

    expect(grouped.filteredAttendees).toHaveLength(4);
    expect(grouped.groups.map((group) => group.label)).toEqual(['12NN', '9AM']);
    expect(
      grouped.groups.map((group) => group.registrants.map((item) => item.registration_id)),
    ).toEqual([['reg-4'], ['reg-4']]);
  });

  it('excludes attendees from grouped output when the grouped field answer is missing', () => {
    const attendees: AttendeeSearchResult[] = [
      makeAttendee({
        registration_id: 'reg-1',
        full_name: 'Test Has Area',
        attendance_answers: [
          {
            attendance_field_id: 'field-area',
            field_type: 'select',
            field_key: 'area',
            label: 'Area',
            answer_text: 'North',
            answer_number: null,
          },
        ],
      }),
      makeAttendee({
        registration_id: 'reg-2',
        full_name: 'Test No Area',
        attendance_answers: [],
      }),
    ];

    const fields = collectDynamicFieldOptions(attendees, [
      { source: 'attendance', fieldKey: 'area', label: 'Area' },
    ]);
    const areaField = findField(fields, 'attendance', 'area');

    const grouped = buildAttendeeView(attendees, {
      ...defaultViewConfig,
      groupBy: [areaField],
    });

    expect(grouped.filteredAttendees).toHaveLength(2);
    expect(grouped.groups).toHaveLength(1);
    expect(grouped.groups[0].label).toBe('North');
    expect(grouped.groups[0].registrants.map((item) => item.registration_id)).toEqual(['reg-1']);
  });
});
