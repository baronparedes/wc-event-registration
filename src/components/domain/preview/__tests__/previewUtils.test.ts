import { describe, expect, it } from 'vitest';

import {
  buildPreviewSlotMaps,
  extractPreviewMemberRoles,
  filterActiveEventFieldsForPreview,
  filterActiveFormFieldsForPreview,
  findCapacityValidationErrors,
  formatPreviewAnswerValue,
  hasRoleAllotmentsConfigured,
} from '@/components/domain/preview';
import type { DynamicFieldLike } from '@/lib/domain/dynamic-fields';
import type { AdminEventField, EventSlotAvailabilityField } from '@/lib/domain/event-fields';
import type { FormField } from '@/lib/domain/forms';

const baseEventField: AdminEventField = {
  id: 'ef-1',
  event_id: 'event-1',
  field_key: 'session',
  label: 'Session',
  field_type: 'radio',
  applicability: 'both',
  is_required: true,
  is_active: true,
  placeholder: null,
  help_text: null,
  options: [
    { label: 'Morning', value: 'morning' },
    { label: 'Afternoon', value: 'afternoon' },
  ],
  validation_rules: {},
  display_order: 2,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

const baseFormField: FormField = {
  id: 'ff-1',
  form_id: 'form-1',
  field_key: 'note',
  label: 'Note',
  field_type: 'text',
  field_applicability: 'all',
  is_required: false,
  is_active: true,
  placeholder: null,
  help_text: null,
  options: [],
  validation_rules: {},
  display_order: 1,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

describe('previewUtils', () => {
  it('filters active form and event fields by audience and sorts by display_order', () => {
    const formFields: FormField[] = [
      { ...baseFormField, id: '1', field_key: 'b', field_applicability: 'all', display_order: 2 },
      {
        ...baseFormField,
        id: '2',
        field_key: 'm',
        field_applicability: 'member_only',
        display_order: 1,
      },
      {
        ...baseFormField,
        id: '3',
        field_key: 'g',
        field_applicability: 'public_only',
        display_order: 0,
      },
      { ...baseFormField, id: '4', field_key: 'inactive', is_active: false, display_order: 0 },
    ];

    expect(filterActiveFormFieldsForPreview(formFields, 'member').map((f) => f.field_key)).toEqual([
      'm',
      'b',
    ]);
    expect(filterActiveFormFieldsForPreview(formFields, 'guest').map((f) => f.field_key)).toEqual([
      'g',
      'b',
    ]);

    const eventFields: AdminEventField[] = [
      { ...baseEventField, id: '1', field_key: 'b', applicability: 'both', display_order: 2 },
      { ...baseEventField, id: '2', field_key: 'm', applicability: 'members', display_order: 1 },
      { ...baseEventField, id: '3', field_key: 'g', applicability: 'guests', display_order: 0 },
      { ...baseEventField, id: '4', field_key: 'inactive', is_active: false, display_order: 0 },
    ];

    expect(
      filterActiveEventFieldsForPreview(eventFields, 'member').map((f) => f.field_key),
    ).toEqual(['m', 'b']);
    expect(filterActiveEventFieldsForPreview(eventFields, 'guest').map((f) => f.field_key)).toEqual(
      ['g', 'b'],
    );
  });

  it('extracts distinct configured roles and detects role allotments', () => {
    const fieldWithRoles: AdminEventField = {
      ...baseEventField,
      validation_rules: {
        max_slots_role_allotments: {
          morning: [
            { role: 'Custom Team Lead', alloted_slots: 3 },
            { role: 'Prayer Coach', alloted_slots: 5 },
          ],
        },
      },
    };
    const fieldWithWildcardOnly: AdminEventField = {
      ...baseEventField,
      validation_rules: {
        max_slots_role_allotments: {
          morning: [{ role: '*', alloted_slots: 10 }],
        },
      },
    };

    expect(hasRoleAllotmentsConfigured([baseEventField])).toBe(false);
    expect(hasRoleAllotmentsConfigured([fieldWithWildcardOnly])).toBe(false);
    expect(hasRoleAllotmentsConfigured([fieldWithRoles])).toBe(true);

    const roles = extractPreviewMemberRoles([fieldWithRoles]);
    expect(roles[0]).toBe('Custom Team Lead');
    expect(roles).toContain('Prayer Coach');
    expect(roles.filter((r) => r.toLowerCase() === 'prayer coach')).toHaveLength(1);
  });

  it('builds preview slot maps from live slot availability or falls back to configured rules', () => {
    const configuredField: AdminEventField = {
      ...baseEventField,
      validation_rules: {
        max_slots: { afternoon: 12 },
        max_slots_role_allotments: {
          morning: [
            { role: 'Prayer Coach', alloted_slots: 4 },
            { role: 'Usher', alloted_slots: 6 },
          ],
        },
      },
    };

    const fallback = buildPreviewSlotMaps([configuredField]);
    expect(fallback.remainingSlotsByFieldOption.session).toEqual({
      afternoon: 12,
      morning: 10,
    });
    expect(fallback.remainingSlotsByRoleByFieldOption.session).toEqual({
      morning: { 'prayer coach': 4, usher: 6 },
    });

    const liveFields: EventSlotAvailabilityField[] = [
      {
        field_id: 'ef-1',
        field_key: 'session',
        field_label: 'Session',
        options: [
          {
            value: 'morning',
            label: 'Morning',
            allotted_slots: 10,
            used_slots: 9,
            remaining_slots: 1,
            remaining_slots_by_role: { 'prayer coach': 0 },
          },
        ],
      },
    ];

    const live = buildPreviewSlotMaps([configuredField], liveFields);
    expect(live.remainingSlotsByFieldOption.session).toEqual({ morning: 1 });
    expect(live.remainingSlotsByRoleByFieldOption.session).toEqual({
      morning: { 'prayer coach': 0 },
    });
  });

  it('detects exhausted overall, role-specific, and wildcard capacities', () => {
    const roleField: DynamicFieldLike = {
      ...baseEventField,
      field_key: 'session',
      validation_rules: {
        max_slots_role_allotments: {
          morning: [{ role: 'Prayer Coach', alloted_slots: 5 }],
        },
      },
    };

    const wildcardField: DynamicFieldLike = {
      ...baseEventField,
      field_key: 'workshop',
      field_type: 'multi_select',
      validation_rules: {
        max_slots_role_allotments: {
          morning: [{ role: '*', alloted_slots: 5 }],
        },
      },
    };

    const overallField: DynamicFieldLike = {
      ...baseEventField,
      field_key: 'meal',
      field_type: 'select',
    };

    const roleErrors = findCapacityValidationErrors(
      [roleField],
      { session: 'morning' },
      'Prayer Coach',
      { session: { morning: 2 } },
      { session: { morning: { 'prayer coach': 0 } } },
    );
    expect(roleErrors).toEqual([
      { fieldKey: 'session', message: '"Morning" has no remaining slots for Prayer Coach.' },
    ]);

    const wildcardErrors = findCapacityValidationErrors(
      [wildcardField],
      { workshop: ['morning'] },
      undefined,
      undefined,
      { workshop: { morning: { '*': 0 } } },
    );
    expect(wildcardErrors).toEqual([
      { fieldKey: 'workshop', message: '"Morning" has no remaining slots.' },
    ]);

    const overallErrors = findCapacityValidationErrors(
      [overallField],
      { meal: 'afternoon' },
      undefined,
      { meal: { afternoon: 0 } },
    );
    expect(overallErrors).toEqual([
      { fieldKey: 'meal', message: '"Afternoon" has no remaining slots.' },
    ]);
  });

  it('formats preview answer values and handles empty states cleanly', () => {
    expect(formatPreviewAnswerValue(baseFormField, '')).toBe('—');
    expect(formatPreviewAnswerValue(baseFormField, null)).toBe('—');
    expect(formatPreviewAnswerValue(baseFormField, [])).toBe('—');
    expect(formatPreviewAnswerValue(baseFormField, {})).toBe('—');
    expect(formatPreviewAnswerValue(baseEventField, 'morning')).toBe('Morning');
  });
});
