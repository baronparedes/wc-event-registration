import { describe, expect, it } from 'vitest';

import {
  createEventFieldSchema,
  eventFieldFormSchema,
  reorderEventFieldsSchema,
  updateEventFieldSchema,
} from '@/lib/domain/event-fields';

describe('event-fields admin & form schemas', () => {
  it('accepts valid create event field input', () => {
    const parsed = createEventFieldSchema.parse({
      event_id: '9a693702-90e6-499f-8835-8f57ef1ea8d7',
      field_key: 'team_name',
      label: 'Team Name',
      field_type: 'text',
      is_required: true,
      is_active: true,
      placeholder: 'Enter team name',
      help_text: 'Use your official team name',
      options: [],
      validation_rules: { min_length: 2 },
      display_order: 0,
    });

    expect(parsed.field_key).toBe('team_name');
    expect(parsed.validation_rules).toEqual({ min_length: 2 });
  });

  it('rejects create input with invalid field_key format', () => {
    const parsed = createEventFieldSchema.safeParse({
      event_id: '9a693702-90e6-499f-8835-8f57ef1ea8d7',
      field_key: 'Team Name',
      label: 'Team Name',
      field_type: 'text',
    });

    expect(parsed.success).toBe(false);
  });

  it('rejects create input with invalid field_type value', () => {
    const parsed = createEventFieldSchema.safeParse({
      event_id: '9a693702-90e6-499f-8835-8f57ef1ea8d7',
      field_key: 'team_name',
      label: 'Team Name',
      field_type: 'unknown_type',
    });

    expect(parsed.success).toBe(false);
  });

  it('accepts valid event field form values', () => {
    const parsed = eventFieldFormSchema.parse({
      field_key: 'jersey_number',
      label: 'Jersey Number',
      field_type: 'number',
      applicability: 'both',
      is_required: true,
      is_active: true,
      placeholder: null,
      help_text: null,
      options: [],
      val_min_length: '',
      val_max_length: '',
      val_pattern: '',
      val_min: '1',
      val_max: '99',
      val_min_selections: '',
      val_max_selections: '',
      val_min_date: '',
      val_max_date: '',
      val_max_past_days: '',
    });

    expect(parsed.field_type).toBe('number');
  });

  it('rejects event field form values with missing label', () => {
    const parsed = eventFieldFormSchema.safeParse({
      field_key: 'jersey_number',
      label: '',
      field_type: 'number',
      applicability: 'both',
      is_required: true,
      is_active: true,
      placeholder: null,
      help_text: null,
      options: [],
      val_min_length: '',
      val_max_length: '',
      val_pattern: '',
      val_min: '',
      val_max: '',
      val_min_selections: '',
      val_max_selections: '',
      val_min_date: '',
      val_max_date: '',
      val_max_past_days: '',
    });

    expect(parsed.success).toBe(false);
  });

  it('requires a toggle label for each multi_select_toggle option', () => {
    const parsed = eventFieldFormSchema.safeParse({
      field_key: 'meal_windows',
      label: 'Meal Windows',
      field_type: 'multi_select_toggle',
      applicability: 'both',
      is_required: true,
      is_active: true,
      placeholder: null,
      help_text: null,
      options: [
        {
          label: '9AM',
          value: '9am',
          toggle_label: '',
          toggle_default: false,
          max_slots: '',
          role_allotments: [],
        },
      ],
      val_min_length: '',
      val_max_length: '',
      val_pattern: '',
      val_min: '',
      val_max: '',
      val_min_selections: '',
      val_max_selections: '',
      val_min_date: '',
      val_max_date: '',
      val_max_past_days: '',
    });

    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues[0]?.path).toEqual(['options', 0, 'toggle_label']);
    }
  });

  it('accepts an unset toggle default in admin field form values', () => {
    const parsed = eventFieldFormSchema.safeParse({
      field_key: 'meal_windows',
      label: 'Meal Windows',
      field_type: 'multi_select_toggle',
      applicability: 'both',
      is_required: true,
      is_active: true,
      placeholder: null,
      help_text: null,
      options: [
        {
          label: '9AM',
          value: '9am',
          toggle_label: 'With breakfast?',
          max_slots: '',
          role_allotments: [],
        },
      ],
      val_min_length: '',
      val_max_length: '',
      val_pattern: '',
      val_min: '',
      val_max: '',
      val_min_selections: '',
      val_max_selections: '',
      val_min_date: '',
      val_max_date: '',
      val_max_past_days: '',
    });

    expect(parsed.success).toBe(true);
  });

  it('rejects invalid allotted_slots (like 0, negative, decimals, text)', () => {
    const runTest = (val: string) =>
      eventFieldFormSchema.safeParse({
        field_key: 'timeslot',
        label: 'Timeslot',
        field_type: 'multi_select',
        applicability: 'both',
        is_required: true,
        is_active: true,
        placeholder: null,
        help_text: null,
        options: [
          {
            label: 'Morning',
            value: 'morning',
            toggle_label: '',
            max_slots: '',
            role_allotments: [{ role: 'Prayer Coach', alloted_slots: val }],
          },
        ],
        val_min_length: '',
        val_max_length: '',
        val_pattern: '',
        val_min: '',
        val_max: '',
        val_min_selections: '',
        val_max_selections: '',
        val_min_date: '',
        val_max_date: '',
        val_max_past_days: '',
      });

    expect(runTest('0').success).toBe(false);
    expect(runTest('-1').success).toBe(false);
    expect(runTest('1.5').success).toBe(false);
    expect(runTest('abc').success).toBe(false);
  });

  it('rejects val_unique_key_component if field is not required', () => {
    const parsed = eventFieldFormSchema.safeParse({
      field_key: 'timeslot',
      label: 'Timeslot',
      field_type: 'text',
      applicability: 'both',
      is_required: false,
      is_active: true,
      placeholder: null,
      help_text: null,
      options: [],
      val_min_length: '',
      val_max_length: '',
      val_pattern: '',
      val_min: '',
      val_max: '',
      val_min_selections: '',
      val_max_selections: '',
      val_min_date: '',
      val_max_date: '',
      val_max_past_days: '',
      val_unique_key_component: true,
    });

    expect(parsed.success).toBe(false);
  });

  it('accepts role allotments without explicitly configured max slots', () => {
    const parsed = eventFieldFormSchema.safeParse({
      field_key: 'timeslot',
      label: 'Timeslot',
      field_type: 'multi_select',
      applicability: 'both',
      is_required: true,
      is_active: true,
      placeholder: null,
      help_text: null,
      options: [
        {
          label: 'Morning',
          value: 'morning',
          toggle_label: '',
          max_slots: '',
          role_allotments: [{ role: 'Prayer Coach', alloted_slots: '10' }],
        },
      ],
      val_min_length: '',
      val_max_length: '',
      val_pattern: '',
      val_min: '',
      val_max: '',
      val_min_selections: '',
      val_max_selections: '',
      val_min_date: '',
      val_max_date: '',
      val_max_past_days: '',
    });

    expect(parsed.success).toBe(true);
  });

  it('accepts max past days when configured as a non-negative integer string', () => {
    const parsed = eventFieldFormSchema.safeParse({
      field_key: 'service_date',
      label: 'Service Date',
      field_type: 'date',
      applicability: 'both',
      is_required: true,
      is_active: true,
      placeholder: null,
      help_text: null,
      options: [],
      val_min_length: '',
      val_max_length: '',
      val_pattern: '',
      val_min: '',
      val_max: '',
      val_min_selections: '',
      val_max_selections: '',
      val_min_date: '',
      val_max_date: '',
      val_max_past_days: '14',
    });

    expect(parsed.success).toBe(true);
  });

  it('rejects max past days when not a non-negative integer', () => {
    const parsed = eventFieldFormSchema.safeParse({
      field_key: 'service_date',
      label: 'Service Date',
      field_type: 'date',
      applicability: 'both',
      is_required: true,
      is_active: true,
      placeholder: null,
      help_text: null,
      options: [],
      val_min_length: '',
      val_max_length: '',
      val_pattern: '',
      val_min: '',
      val_max: '',
      val_min_selections: '',
      val_max_selections: '',
      val_min_date: '',
      val_max_date: '',
      val_max_past_days: '-2',
    });

    expect(parsed.success).toBe(false);
  });

  it('accepts wildcard role allotment when it is the only role for an option', () => {
    const parsed = eventFieldFormSchema.safeParse({
      field_key: 'timeslot',
      label: 'Timeslot',
      field_type: 'multi_select',
      applicability: 'both',
      is_required: true,
      is_active: true,
      placeholder: null,
      help_text: null,
      options: [
        {
          label: 'Morning',
          value: 'morning',
          toggle_label: '',
          max_slots: '',
          role_allotments: [{ role: '*', alloted_slots: '10' }],
        },
      ],
      val_min_length: '',
      val_max_length: '',
      val_pattern: '',
      val_min: '',
      val_max: '',
      val_min_selections: '',
      val_max_selections: '',
      val_min_date: '',
      val_max_date: '',
      val_max_past_days: '',
    });

    expect(parsed.success).toBe(true);
  });

  it('rejects wildcard role allotment when other roles are configured for the same option', () => {
    const parsed = eventFieldFormSchema.safeParse({
      field_key: 'timeslot',
      label: 'Timeslot',
      field_type: 'multi_select',
      applicability: 'both',
      is_required: true,
      is_active: true,
      placeholder: null,
      help_text: null,
      options: [
        {
          label: 'Morning',
          value: 'morning',
          toggle_label: '',
          max_slots: '',
          role_allotments: [
            { role: '*', alloted_slots: '10' },
            { role: 'Prayer Coach', alloted_slots: '5' },
          ],
        },
      ],
      val_min_length: '',
      val_max_length: '',
      val_pattern: '',
      val_min: '',
      val_max: '',
      val_min_selections: '',
      val_max_selections: '',
      val_min_date: '',
      val_max_date: '',
      val_max_past_days: '',
    });

    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(
        parsed.error.issues.some((issue) => issue.path.join('.') === 'options.0.role_allotments'),
      ).toBe(true);
    }
  });

  it('accepts valid update event field input', () => {
    const parsed = updateEventFieldSchema.parse({
      id: 'c9707ebf-a95d-4f42-ba04-bde679f92ed8',
      event_id: '9a693702-90e6-499f-8835-8f57ef1ea8d7',
      label: 'Updated Label',
      is_required: false,
    });

    expect(parsed.label).toBe('Updated Label');
  });

  it('requires at least one id in reorder payload', () => {
    const parsed = reorderEventFieldsSchema.safeParse({
      event_id: '9a693702-90e6-499f-8835-8f57ef1ea8d7',
      orderedIds: [],
    });

    expect(parsed.success).toBe(false);
  });

  it('validates rating scale in eventFieldFormSchema', () => {
    const validForm = eventFieldFormSchema.safeParse({
      field_key: 'service_rating',
      label: 'Service Rating',
      field_type: 'rating',
      applicability: 'both',
      is_required: true,
      is_active: true,
      placeholder: null,
      help_text: null,
      options: [],
      val_min_length: '',
      val_max_length: '',
      val_pattern: '',
      val_min: '',
      val_max: '5',
      val_min_selections: '',
      val_max_selections: '',
      val_min_date: '',
      val_max_date: '',
      val_max_past_days: '',
    });
    expect(validForm.success).toBe(true);

    const invalidForm = eventFieldFormSchema.safeParse({
      field_key: 'service_rating',
      label: 'Service Rating',
      field_type: 'rating',
      applicability: 'both',
      is_required: true,
      is_active: true,
      placeholder: null,
      help_text: null,
      options: [],
      val_min_length: '',
      val_max_length: '',
      val_pattern: '',
      val_min: '',
      val_max: '15',
      val_min_selections: '',
      val_max_selections: '',
      val_min_date: '',
      val_max_date: '',
      val_max_past_days: '',
    });
    expect(invalidForm.success).toBe(false);
    if (!invalidForm.success) {
      expect(invalidForm.error.issues[0]?.message).toBe(
        'Rating scale must be a whole number between 1 and 10.',
      );
    }
  });

  it('validates required_approval in eventFieldFormSchema requiring an approver', () => {
    const invalidForm = eventFieldFormSchema.safeParse({
      field_key: 'head_approval',
      label: 'Head Approval',
      field_type: 'required_approval',
      applicability: 'both',
      is_required: false,
      is_active: true,
      placeholder: null,
      help_text: null,
      options: [],
      val_min_length: '',
      val_max_length: '',
      val_pattern: '',
      val_min: '',
      val_max: '',
      val_min_selections: '',
      val_max_selections: '',
      val_min_date: '',
      val_max_date: '',
      val_max_past_days: '',
      val_approver_email: '',
    });
    expect(invalidForm.success).toBe(false);
    if (!invalidForm.success) {
      expect(invalidForm.error.issues[0]?.message).toBe('Please select an approver.');
    }

    const validForm = eventFieldFormSchema.safeParse({
      field_key: 'head_approval',
      label: 'Head Approval',
      field_type: 'required_approval',
      applicability: 'both',
      is_required: false,
      is_active: true,
      placeholder: null,
      help_text: null,
      options: [],
      val_min_length: '',
      val_max_length: '',
      val_pattern: '',
      val_min: '',
      val_max: '',
      val_min_selections: '',
      val_max_selections: '',
      val_min_date: '',
      val_max_date: '',
      val_max_past_days: '',
      val_approver_email: 'head@example.com',
      val_approver_name: 'Department Head',
      val_approver_user_id: 'head-uuid-123',
    });
    expect(validForm.success).toBe(true);
  });
});
