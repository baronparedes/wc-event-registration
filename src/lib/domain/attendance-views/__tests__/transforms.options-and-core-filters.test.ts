import { describe, expect, it, vi } from 'vitest';

import type { AttendeeSearchResult } from '@/lib/domain/attendance';

import { buildAttendeeView, collectDynamicFieldOptions, fromDynamicFieldToken } from '../index';
import { defaultViewConfig, findField, makeAttendee } from './transforms.test-helpers';

describe('attendance-views transforms: options & core filters', () => {
  it('collects dynamic field options and values from registration and attendance answers', () => {
    const attendees: AttendeeSearchResult[] = [
      makeAttendee({
        registration_answers: [
          {
            event_field_id: 'event-field-service',
            field_type: 'select',
            field_key: 'service',
            label: 'Service',
            answer_text: '9AM',
            answer_number: null,
          },
        ],
        attendance_answers: [
          {
            attendance_field_id: 'attendance-field-area',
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
            event_field_id: 'event-field-service',
            field_type: 'select',
            field_key: 'service',
            label: 'Service',
            answer_text: '12NN',
            answer_number: null,
          },
        ],
        attendance_answers: [
          {
            attendance_field_id: 'attendance-field-area',
            field_type: 'select',
            field_key: 'area',
            label: 'Area',
            answer_text: 'South',
            answer_number: null,
          },
        ],
      }),
    ];

    const options = collectDynamicFieldOptions(attendees);
    const service = options.find(
      (item) => item.source === 'registration' && item.fieldKey === 'service',
    );
    const area = options.find((item) => item.source === 'attendance' && item.fieldKey === 'area');

    expect(service?.values).toEqual(['12NN', '9AM']);
    expect(area?.values).toEqual(['North', 'South']);
  });

  it('filters attendees by role and dynamic field value', () => {
    const attendees: AttendeeSearchResult[] = [
      makeAttendee({
        registration_id: 'reg-1',
        role: 'Member',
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
        role: 'Volunteer',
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
      role: ['member'],
      dynamicFilters: [{ field: areaField, value: 'North' }],
    });

    expect(result.filteredAttendees).toHaveLength(1);
    expect(result.filteredAttendees[0].registration_id).toBe('reg-1');
  });

  it('excludes attendees without role when role filters are applied', () => {
    const attendees: AttendeeSearchResult[] = [
      makeAttendee({
        registration_id: 'reg-1',
        role: null,
      }),
      makeAttendee({
        registration_id: 'reg-2',
        role: 'Member',
      }),
    ];

    const result = buildAttendeeView(attendees, {
      ...defaultViewConfig,
      role: ['member'],
    });

    expect(result.filteredAttendees.map((attendee) => attendee.registration_id)).toEqual(['reg-2']);
  });

  it('filters attendees by name, nickname, or member ID query', () => {
    const attendees: AttendeeSearchResult[] = [
      makeAttendee({
        registration_id: 'reg-1',
        nickname: 'Test Al',
        full_name: 'Test Alpha',
        member_id: 'MID-100',
      }),
      makeAttendee({
        registration_id: 'reg-2',
        nickname: 'Test Bee',
        full_name: 'Test Bravo',
        member_id: 'MID-200',
      }),
    ];

    const byName = buildAttendeeView(attendees, {
      ...defaultViewConfig,
      nameOrMemberQuery: 'alpha',
    });
    expect(byName.filteredAttendees).toHaveLength(1);
    expect(byName.filteredAttendees[0].registration_id).toBe('reg-1');

    const byMemberId = buildAttendeeView(attendees, {
      ...defaultViewConfig,
      nameOrMemberQuery: 'mid-200',
    });
    expect(byMemberId.filteredAttendees).toHaveLength(1);
    expect(byMemberId.filteredAttendees[0].registration_id).toBe('reg-2');

    const byNickname = buildAttendeeView(attendees, {
      ...defaultViewConfig,
      nameOrMemberQuery: 'bee',
    });
    expect(byNickname.filteredAttendees).toHaveLength(1);
    expect(byNickname.filteredAttendees[0].registration_id).toBe('reg-2');
  });

  it('supports relative date literal filters for date and datetime fields', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-07-19T12:00:00.000Z'));

    try {
      const attendees: AttendeeSearchResult[] = [
        makeAttendee({
          registration_id: 'reg-1',
          full_name: 'Test Sunday Member',
          registration_answers: [
            {
              event_field_id: 'event-field-service-date',
              field_type: 'date',
              field_key: 'service_date',
              label: 'Service Date',
              answer_text: '2026-07-19',
              answer_number: null,
            },
          ],
        }),
        makeAttendee({
          registration_id: 'reg-2',
          full_name: 'Test Previous Week Member',
          registration_answers: [
            {
              event_field_id: 'event-field-service-date',
              field_type: 'date',
              field_key: 'service_date',
              label: 'Service Date',
              answer_text: '2026-07-05',
              answer_number: null,
            },
          ],
        }),
        makeAttendee({
          registration_id: 'reg-3',
          full_name: 'Test Previous Month Member',
          registration_answers: [
            {
              event_field_id: 'event-field-service-date',
              field_type: 'date',
              field_key: 'service_date',
              label: 'Service Date',
              answer_text: '2026-06-01',
              answer_number: null,
            },
          ],
        }),
        makeAttendee({
          registration_id: 'reg-4',
          full_name: 'Test Different Year Member',
          registration_answers: [
            {
              event_field_id: 'event-field-service-date',
              field_type: 'date',
              field_key: 'service_date',
              label: 'Service Date',
              answer_text: '2025-07-19',
              answer_number: null,
            },
          ],
        }),
        makeAttendee({
          registration_id: 'reg-5',
          full_name: 'Test DateTime Member',
          registration_answers: [
            {
              event_field_id: 'event-field-check-in-time',
              field_type: 'datetime',
              field_key: 'check_in_time',
              label: 'Check-in Time',
              answer_text: '2026-07-19T08:30:00.000Z',
              answer_number: null,
            },
          ],
        }),
      ];

      const fields = collectDynamicFieldOptions(attendees);
      const serviceDateField = findField(fields, 'registration', 'service_date');
      const checkInTimeField = findField(fields, 'registration', 'check_in_time');

      const upcomingSunday = buildAttendeeView(attendees, {
        ...defaultViewConfig,
        dynamicFilters: [{ field: serviceDateField, value: 'UPCOMING_SUNDAY' }],
      });
      expect(upcomingSunday.filteredAttendees.map((attendee) => attendee.registration_id)).toEqual([
        'reg-1',
      ]);

      const july = buildAttendeeView(attendees, {
        ...defaultViewConfig,
        dynamicFilters: [{ field: serviceDateField, value: 'MONTH_JULY' }],
      });
      expect(july.filteredAttendees.map((attendee) => attendee.registration_id)).toEqual([
        'reg-1',
        'reg-2',
        'reg-4',
      ]);

      const year2026 = buildAttendeeView(attendees, {
        ...defaultViewConfig,
        dynamicFilters: [{ field: serviceDateField, value: 'YEAR_2026' }],
      });
      expect(year2026.filteredAttendees.map((attendee) => attendee.registration_id)).toEqual([
        'reg-1',
        'reg-2',
        'reg-3',
      ]);

      const yearMonth2026July = buildAttendeeView(attendees, {
        ...defaultViewConfig,
        dynamicFilters: [{ field: serviceDateField, value: 'YEAR_MONTH_2026_JULY' }],
      });
      expect(
        yearMonth2026July.filteredAttendees.map((attendee) => attendee.registration_id),
      ).toEqual(['reg-1', 'reg-2']);

      const previous3Weeks = buildAttendeeView(attendees, {
        ...defaultViewConfig,
        dynamicFilters: [{ field: serviceDateField, value: 'PREVIOUS_3_WEEKS' }],
      });
      expect(previous3Weeks.filteredAttendees.map((attendee) => attendee.registration_id)).toEqual([
        'reg-1',
        'reg-2',
      ]);

      const datetimeRelative = buildAttendeeView(attendees, {
        ...defaultViewConfig,
        dynamicFilters: [{ field: checkInTimeField, value: 'UPCOMING_SUNDAY' }],
      });
      expect(
        datetimeRelative.filteredAttendees.map((attendee) => attendee.registration_id),
      ).toEqual(['reg-5']);
    } finally {
      vi.useRealTimers();
    }
  });

  it('includes seeded fields even when attendees have no answers yet', () => {
    const attendees: AttendeeSearchResult[] = [makeAttendee({})];

    const options = collectDynamicFieldOptions(attendees, [
      { source: 'registration', fieldKey: 'service', label: 'Service' },
      { source: 'attendance', fieldKey: 'area', label: 'Area' },
    ]);

    expect(options).toEqual([
      {
        source: 'registration',
        fieldKey: 'service',
        label: 'Service',
        token: 'registration:service',
        values: [],
      },
      {
        source: 'attendance',
        fieldKey: 'area',
        label: 'Area',
        token: 'attendance:area',
        values: [],
      },
    ]);

    expect(fromDynamicFieldToken('registration:service', options)).toMatchObject({
      source: 'registration',
      fieldKey: 'service',
    });
    expect(fromDynamicFieldToken('registration:missing', options)).toBeNull();
  });

  it('includes seeded member avatar options even without attendee answers', () => {
    const options = collectDynamicFieldOptions(
      [],
      [{ source: 'member', fieldKey: 'avatar', label: 'Avatar' }],
    );

    expect(options).toEqual([
      {
        source: 'member',
        fieldKey: 'avatar',
        label: 'Avatar',
        token: 'member:avatar',
        values: [],
      },
    ]);
  });

  it('sorts same-source seeded fields by label when sort order is not provided', () => {
    const options = collectDynamicFieldOptions(
      [],
      [
        { source: 'registration', fieldKey: 'zeta', label: 'Zeta' },
        { source: 'registration', fieldKey: 'alpha', label: 'Alpha' },
      ],
    );

    expect(options.map((field) => field.label)).toEqual(['Alpha', 'Zeta']);
  });

  it('handles numeric and empty answer values when collecting options and filtering', () => {
    const attendees: AttendeeSearchResult[] = [
      makeAttendee({
        registration_id: 'reg-1',
        registration_answers: [
          {
            event_field_id: 'event-field-rank',
            field_type: 'number',
            field_key: 'rank',
            label: 'Rank',
            answer_text: null,
            answer_number: 7,
          },
        ],
        attendance_answers: [
          {
            attendance_field_id: 'attendance-field-area',
            field_type: 'text',
            field_key: 'area',
            label: 'Area',
            answer_text: null,
            answer_number: null,
          },
        ],
      }),
    ];

    const options = collectDynamicFieldOptions(attendees);
    const rank = options.find(
      (field) => field.source === 'registration' && field.fieldKey === 'rank',
    );
    const area = options.find(
      (field) => field.source === 'attendance' && field.fieldKey === 'area',
    );

    expect(rank?.values).toEqual(['7']);
    expect(area?.values).toEqual([]);

    const rankField = findField(options, 'registration', 'rank');
    const filtered = buildAttendeeView(attendees, {
      ...defaultViewConfig,
      dynamicFilters: [{ field: rankField, value: '7' }],
    });

    expect(filtered.filteredAttendees).toHaveLength(1);
  });

  it('handles malformed and duplicate dynamic answer payloads without producing invalid filter values', () => {
    const attendees: AttendeeSearchResult[] = [
      makeAttendee({
        registration_id: 'reg-1',
        registration_answers: [
          {
            event_field_id: 'field-service',
            field_type: 'multi_select',
            field_key: 'service',
            label: 'Service',
            answer_text: null,
            answer_number: null,
          },
        ],
        attendance_answers: [
          {
            attendance_field_id: 'field-slot',
            field_type: 'multi_select_toggle',
            field_key: 'slot_choice',
            label: 'Slot Choice',
            answer_text: null,
            answer_number: null,
          },
        ],
      }),
      makeAttendee({
        registration_id: 'reg-2',
        registration_answers: [
          {
            event_field_id: 'field-service',
            field_type: 'multi_select',
            field_key: 'service',
            label: 'Service',
            answer_text: '{"not":"array"}',
            answer_number: null,
          },
        ],
        attendance_answers: [
          {
            attendance_field_id: 'field-slot',
            field_type: 'multi_select_toggle',
            field_key: 'slot_choice',
            label: 'Slot Choice',
            answer_text: '["bad"]',
            answer_number: null,
          },
        ],
      }),
      makeAttendee({
        registration_id: 'reg-3',
        registration_answers: [
          {
            event_field_id: 'field-service',
            field_type: 'multi_select',
            field_key: 'service',
            label: 'Service',
            answer_text: '[" Choir ","",1,"choir","Ushering"]',
            answer_number: null,
          },
        ],
        attendance_answers: [
          {
            attendance_field_id: 'field-slot',
            field_type: 'multi_select_toggle',
            field_key: 'slot_choice',
            label: 'Slot Choice',
            answer_text: '{" 9AM ":true,"9am":true,"12NN":false}',
            answer_number: null,
          },
        ],
      }),
      makeAttendee({
        registration_id: 'reg-4',
        registration_answers: [
          {
            event_field_id: 'field-service',
            field_type: 'multi_select',
            field_key: 'service',
            label: 'Service',
            answer_text: '{"bad"',
            answer_number: null,
          },
        ],
        attendance_answers: [
          {
            attendance_field_id: 'field-slot',
            field_type: 'multi_select_toggle',
            field_key: 'slot_choice',
            label: 'Slot Choice',
            answer_text: '{"bad"',
            answer_number: null,
          },
        ],
      }),
    ];

    const options = collectDynamicFieldOptions(attendees);
    const serviceField = options.find(
      (field) => field.source === 'registration' && field.fieldKey === 'service',
    );
    const slotField = options.find(
      (field) => field.source === 'attendance' && field.fieldKey === 'slot_choice',
    );

    expect(serviceField?.values).toEqual(['Choir', 'Ushering']);
    expect(slotField?.values).toEqual(['12NN', '9AM']);
  });

  it('returns no matches for missing or empty dynamic filter values and check-in mismatches', () => {
    const attendees: AttendeeSearchResult[] = [
      makeAttendee({
        registration_id: 'reg-1',
        check_in_status: 'checked_in',
        attendance_answers: [
          {
            attendance_field_id: 'field-area',
            field_type: 'text',
            field_key: 'area',
            label: 'Area',
            answer_text: null,
            answer_number: null,
          },
          {
            attendance_field_id: 'field-slot',
            field_type: 'multi_select_toggle',
            field_key: 'slot_choice',
            label: 'Slots',
            answer_text: '["bad-shape"]',
            answer_number: null,
          },
        ],
        registration_answers: [
          {
            event_field_id: 'field-service',
            field_type: 'multi_select',
            field_key: 'service',
            label: 'Service',
            answer_text: '{"not":"array"}',
            answer_number: null,
          },
        ],
      }),
    ];

    const fields = collectDynamicFieldOptions(attendees);
    const areaField = findField(fields, 'attendance', 'area');
    const slotField = findField(fields, 'attendance', 'slot_choice');
    const serviceField = findField(fields, 'registration', 'service');

    const noAnswerMatch = buildAttendeeView(attendees, {
      ...defaultViewConfig,
      dynamicFilters: [{ field: { ...areaField, fieldKey: 'missing_area' }, value: 'North' }],
    });
    expect(noAnswerMatch.filteredAttendees).toHaveLength(0);

    const checkInMismatch = buildAttendeeView(attendees, {
      ...defaultViewConfig,
      checkInStatus: 'not_checked_in',
    });
    expect(checkInMismatch.filteredAttendees).toHaveLength(0);

    const emptyTextValue = buildAttendeeView(attendees, {
      ...defaultViewConfig,
      dynamicFilters: [{ field: areaField, value: 'North' }],
    });
    expect(emptyTextValue.filteredAttendees).toHaveLength(0);

    const emptyMultiSelect = buildAttendeeView(attendees, {
      ...defaultViewConfig,
      dynamicFilters: [{ field: serviceField, value: 'ushering' }],
    });
    expect(emptyMultiSelect.filteredAttendees).toHaveLength(0);

    const emptyToggle = buildAttendeeView(attendees, {
      ...defaultViewConfig,
      dynamicFilters: [{ field: slotField, value: '9AM' }],
    });
    expect(emptyToggle.filteredAttendees).toHaveLength(0);
  });
});
