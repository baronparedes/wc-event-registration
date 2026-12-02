import { describe, expect, it } from 'vitest';

import type { AttendeeSearchResult } from '@/lib/domain/attendance';

import { buildAttendeeView, collectDynamicFieldOptions } from '../index';
import { defaultViewConfig, findField, makeAttendee } from './transforms.test-helpers';

describe('attendance-views transforms: dynamic filters & expressions', () => {
  it('collects individual options from multi-select answers and filters by contained value', () => {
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
            answer_text: '["music"]',
            answer_number: null,
          },
        ],
      }),
    ];

    const fields = collectDynamicFieldOptions(attendees);
    const service = fields.find(
      (item) => item.source === 'registration' && item.fieldKey === 'service',
    );
    expect(service?.values).toEqual(['backroom', 'music', 'prayer', 'ushering']);

    const serviceField = findField(fields, 'registration', 'service');
    const filtered = buildAttendeeView(attendees, {
      ...defaultViewConfig,
      dynamicFilters: [{ field: serviceField, value: 'prayer' }],
    });

    expect(filtered.filteredAttendees.map((attendee) => attendee.registration_id)).toEqual([
      'reg-1',
    ]);
  });

  it('treats same-field dynamic filters as OR while keeping different fields as AND', () => {
    const attendees: AttendeeSearchResult[] = [
      makeAttendee({
        registration_id: 'reg-1',
        role: 'Member',
        registration_answers: [
          {
            event_field_id: 'field-service',
            field_type: 'multi_select',
            field_key: 'service',
            label: 'Service',
            answer_text: '["ushering"]',
            answer_number: null,
          },
        ],
      }),
      makeAttendee({
        registration_id: 'reg-2',
        role: 'Member',
        registration_answers: [
          {
            event_field_id: 'field-service',
            field_type: 'multi_select',
            field_key: 'service',
            label: 'Service',
            answer_text: '["prayer"]',
            answer_number: null,
          },
        ],
      }),
      makeAttendee({
        registration_id: 'reg-3',
        role: 'Volunteer',
        registration_answers: [
          {
            event_field_id: 'field-service',
            field_type: 'multi_select',
            field_key: 'service',
            label: 'Service',
            answer_text: '["prayer"]',
            answer_number: null,
          },
        ],
      }),
    ];

    const fields = collectDynamicFieldOptions(attendees);
    const serviceField = findField(fields, 'registration', 'service');

    const result = buildAttendeeView(attendees, {
      ...defaultViewConfig,
      role: ['Member'],
      dynamicFilters: [
        { field: serviceField, value: 'ushering' },
        { field: serviceField, value: 'prayer' },
      ],
    });

    expect(result.filteredAttendees.map((attendee) => attendee.registration_id)).toEqual([
      'reg-1',
      'reg-2',
    ]);
  });

  it('supports OR matching across different fields when dynamicFilterCombination is set to or', () => {
    const attendees: AttendeeSearchResult[] = [
      makeAttendee({
        registration_id: 'reg-1',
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
            answer_text: 'West',
            answer_number: null,
          },
        ],
      }),
      makeAttendee({
        registration_id: 'reg-2',
        registration_answers: [
          {
            event_field_id: 'field-service',
            field_type: 'select',
            field_key: 'service',
            label: 'Service',
            answer_text: '12NN',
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
        registration_id: 'reg-3',
        registration_answers: [
          {
            event_field_id: 'field-service',
            field_type: 'select',
            field_key: 'service',
            label: 'Service',
            answer_text: '7AM',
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
    const serviceField = findField(fields, 'registration', 'service');
    const areaField = findField(fields, 'attendance', 'area');

    const result = buildAttendeeView(attendees, {
      ...defaultViewConfig,
      dynamicFilterCombination: 'or',
      dynamicFilters: [
        { field: serviceField, value: '9AM' },
        { field: areaField, value: 'North' },
      ],
    });

    expect(result.filteredAttendees.map((attendee) => attendee.registration_id)).toEqual([
      'reg-1',
      'reg-2',
    ]);
  });

  it('matches multi-select-toggle filters when the key exists regardless of toggle boolean', () => {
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
            answer_text: '{"12NN":false,"9AM":true}',
            answer_number: null,
          },
        ],
      }),
    ];

    const fields = collectDynamicFieldOptions(attendees);
    const slotField = findField(fields, 'registration', 'slot_choice');

    const keyExistsMatch = buildAttendeeView(attendees, {
      ...defaultViewConfig,
      dynamicFilters: [
        {
          field: slotField,
          value: '12NN',
        },
      ],
    });

    const missingKeyMatch = buildAttendeeView(attendees, {
      ...defaultViewConfig,
      dynamicFilters: [
        {
          field: slotField,
          value: '6PM',
        },
      ],
    });

    expect(keyExistsMatch.filteredAttendees.map((attendee) => attendee.registration_id)).toEqual([
      'reg-1',
      'reg-2',
    ]);
    expect(missingKeyMatch.filteredAttendees).toHaveLength(0);
  });

  it('supports multi-select-toggle key boolean filters (key, key=true, key=false)', () => {
    const attendees: AttendeeSearchResult[] = [
      makeAttendee({
        registration_id: 'reg-1',
        registration_answers: [
          {
            event_field_id: 'field-slot',
            field_type: 'multi_select_toggle',
            field_key: 'slot_choice',
            label: 'Slots',
            answer_text: '{"9AM":true,"12NN":false}',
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
            answer_text: '{"9AM":false,"12NN":true}',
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
            answer_text: '{"12NN":true}',
            answer_number: null,
          },
        ],
      }),
    ];

    const fields = collectDynamicFieldOptions(attendees);
    const slotField = findField(fields, 'registration', 'slot_choice');

    const byKeyOnly = buildAttendeeView(attendees, {
      ...defaultViewConfig,
      dynamicFilters: [{ field: slotField, value: '9AM' }],
    });

    const byTrue = buildAttendeeView(attendees, {
      ...defaultViewConfig,
      dynamicFilters: [{ field: slotField, value: '9AM=true' }],
    });

    const byFalse = buildAttendeeView(attendees, {
      ...defaultViewConfig,
      dynamicFilters: [{ field: slotField, value: '9AM=false' }],
    });

    expect(byKeyOnly.filteredAttendees.map((attendee) => attendee.registration_id)).toEqual([
      'reg-1',
      'reg-2',
    ]);
    expect(byTrue.filteredAttendees.map((attendee) => attendee.registration_id)).toEqual(['reg-1']);
    expect(byFalse.filteredAttendees.map((attendee) => attendee.registration_id)).toEqual([
      'reg-2',
    ]);
  });

  it('rejects invalid multi-select-toggle equals syntax with empty key', () => {
    const attendees: AttendeeSearchResult[] = [
      makeAttendee({
        registration_id: 'reg-1',
        registration_answers: [
          {
            event_field_id: 'field-slot',
            field_type: 'multi_select_toggle',
            field_key: 'slot_choice',
            label: 'Slots',
            answer_text: '{"9AM":true}',
            answer_number: null,
          },
        ],
      }),
    ];

    const fields = collectDynamicFieldOptions(attendees);
    const slotField = findField(fields, 'registration', 'slot_choice');
    const invalidFilterResult = buildAttendeeView(attendees, {
      ...defaultViewConfig,
      dynamicFilters: [{ field: slotField, value: '=true' }],
    });

    expect(invalidFilterResult.filteredAttendees).toHaveLength(0);
  });

  it('does not treat key=true syntax specially for non-multi-select-toggle fields', () => {
    const attendees: AttendeeSearchResult[] = [
      makeAttendee({
        registration_id: 'reg-1',
        registration_answers: [
          {
            event_field_id: 'field-service',
            field_type: 'multi_select',
            field_key: 'service',
            label: 'Service',
            answer_text: '["9AM"]',
            answer_number: null,
          },
        ],
      }),
    ];

    const fields = collectDynamicFieldOptions(attendees);
    const serviceField = findField(fields, 'registration', 'service');

    const exactValueMatch = buildAttendeeView(attendees, {
      ...defaultViewConfig,
      dynamicFilters: [{ field: serviceField, value: '9AM' }],
    });

    const equalsSyntaxShouldNotMatch = buildAttendeeView(attendees, {
      ...defaultViewConfig,
      dynamicFilters: [{ field: serviceField, value: '9AM=true' }],
    });

    expect(exactValueMatch.filteredAttendees.map((attendee) => attendee.registration_id)).toEqual([
      'reg-1',
    ]);
    expect(equalsSyntaxShouldNotMatch.filteredAttendees).toHaveLength(0);
  });

  it('supports nested dynamicFilterExpression with group and not operators', () => {
    const attendees: AttendeeSearchResult[] = [
      makeAttendee({
        registration_id: 'reg-1',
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
            answer_text: 'West',
            answer_number: null,
          },
        ],
      }),
      makeAttendee({
        registration_id: 'reg-3',
        registration_answers: [
          {
            event_field_id: 'field-service',
            field_type: 'select',
            field_key: 'service',
            label: 'Service',
            answer_text: '12NN',
            answer_number: null,
          },
        ],
        attendance_answers: [
          {
            attendance_field_id: 'field-area',
            field_type: 'select',
            field_key: 'area',
            label: 'Area',
            answer_text: 'West',
            answer_number: null,
          },
        ],
      }),
    ];

    const fields = collectDynamicFieldOptions(attendees);
    const serviceField = findField(fields, 'registration', 'service');
    const areaField = findField(fields, 'attendance', 'area');

    const result = buildAttendeeView(attendees, {
      ...defaultViewConfig,
      dynamicFilterExpression: {
        type: 'group',
        op: 'and',
        children: [
          {
            type: 'condition',
            filter: { field: serviceField, value: '9AM' },
          },
          {
            type: 'not',
            child: {
              type: 'condition',
              filter: { field: areaField, value: 'North' },
            },
          },
        ],
      },
    });

    expect(result.filteredAttendees.map((attendee) => attendee.registration_id)).toEqual(['reg-2']);
  });
});
