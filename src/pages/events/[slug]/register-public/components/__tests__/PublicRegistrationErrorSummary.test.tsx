import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { PublicEventField } from '@/lib/domain/event-fields';

import { PublicAttendeeInfoStep } from '../PublicAttendeeInfoStep';
import { PublicEventFieldsStep } from '../PublicEventFieldsStep';

describe('Public registration FormErrorSummary UX', () => {
  it('shows FormErrorSummary in PublicAttendeeInfoStep after invalid submit and focuses first invalid field', async () => {
    const handleSubmit = vi.fn();

    render(<PublicAttendeeInfoStep onSubmit={handleSubmit} />);

    expect(
      screen.queryByText(/required fields? needs? attention before continuing/i),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    expect(
      await screen.findByText('3 required fields need attention before continuing.'),
    ).toBeInTheDocument();
    expect(screen.getByText(/First Name:/i)).toBeInTheDocument();
    expect(screen.getByText(/Last Name:/i)).toBeInTheDocument();
    expect(screen.getByText(/Email:/i)).toBeInTheDocument();
    expect(handleSubmit).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(document.getElementById('first-name'));

    const jumpButton = screen.getByRole('button', { name: /Jump to first error/i });
    jumpButton.focus();
    fireEvent.click(jumpButton);
    expect(document.activeElement).toBe(document.getElementById('first-name'));
  });

  it('shows FormErrorSummary in PublicAttendeeInfoStep when external emailErrorMessage is provided', () => {
    render(
      <PublicAttendeeInfoStep
        onSubmit={vi.fn()}
        emailErrorMessage="This email is already registered for this event."
      />,
    );

    expect(
      screen.getByText('1 required field needs attention before continuing.'),
    ).toBeInTheDocument();
    expect(screen.getByText(/Email:/i)).toBeInTheDocument();
    expect(screen.getAllByText(/This email is already registered for this event\./i)).toHaveLength(
      2,
    );

    fireEvent.click(screen.getByRole('button', { name: /Jump to first error/i }));
    expect(document.activeElement).toBe(document.getElementById('email'));
  });

  it('shows FormErrorSummary in PublicEventFieldsStep for visible required fields and clears once resolved', async () => {
    const handleSubmit = vi.fn();
    const fields: PublicEventField[] = [
      {
        id: 'ef-1',
        event_id: 'event-1',
        field_key: 'ministry_group',
        label: 'Ministry Group',
        field_type: 'text',
        is_required: true,
        is_active: true,
        placeholder: 'Enter ministry group',
        help_text: null,
        options: [],
        validation_rules: {},
        display_order: 1,
        applicability: 'both',
      },
      {
        id: 'ef-2',
        event_id: 'event-1',
        field_key: 'conditional_detail',
        label: 'Conditional Detail',
        field_type: 'text',
        is_required: true,
        is_active: true,
        placeholder: null,
        help_text: null,
        options: [],
        validation_rules: {
          visibility_rule: {
            depends_on_field_key: 'ministry_group',
            equals_value: 'Special',
          },
        },
        display_order: 2,
        applicability: 'both',
      },
    ];

    render(<PublicEventFieldsStep fields={fields} onSubmit={handleSubmit} onBack={vi.fn()} />);

    expect(
      screen.queryByText(/required fields? needs? attention before continuing/i),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Submit Registration' }));

    expect(
      await screen.findByText('1 required field needs attention before continuing.'),
    ).toBeInTheDocument();
    expect(screen.getByText(/Ministry Group:/i)).toBeInTheDocument();
    // Hidden conditional field must not appear in summary
    expect(screen.queryByText(/Conditional Detail:/i)).not.toBeInTheDocument();
    expect(handleSubmit).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Jump to first error/i }));
    expect(document.activeElement).toBe(document.getElementById('field-ministry_group'));

    fireEvent.change(screen.getByLabelText(/Ministry Group/i), {
      target: { value: 'Welcome Center' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Submit Registration' }));

    await waitFor(() => {
      expect(handleSubmit).toHaveBeenCalledWith({ ministry_group: 'Welcome Center' });
      expect(
        screen.queryByText(/required fields? needs? attention before continuing/i),
      ).not.toBeInTheDocument();
    });
  });

  it('normalizes hydrated defaultValues across field types and handles empty-fields / error states in PublicEventFieldsStep', async () => {
    const handleSubmit = vi.fn();
    const handleBack = vi.fn();

    const base = {
      event_id: 'event-1',
      is_required: false,
      is_active: true,
      placeholder: null,
      help_text: null,
      options: [
        { label: 'A', value: 'a' },
        { label: 'B', value: 'b' },
      ],
      validation_rules: {},
      applicability: 'both' as const,
    };

    const hydratedFields: PublicEventField[] = [
      { ...base, id: 'f1', field_key: 'txt', label: 'Text', field_type: 'text', display_order: 1 },
      { ...base, id: 'f2', field_key: 'ph', label: 'Phone', field_type: 'phone', display_order: 2 },
      {
        ...base,
        id: 'f3',
        field_key: 'sel',
        label: 'Select',
        field_type: 'select',
        display_order: 3,
      },
      { ...base, id: 'f4', field_key: 'num', label: 'Num', field_type: 'number', display_order: 4 },
      {
        ...base,
        id: 'f5',
        field_key: 'chk',
        label: 'Check',
        field_type: 'checkbox',
        display_order: 5,
      },
      {
        ...base,
        id: 'f6',
        field_key: 'ms',
        label: 'Multi',
        field_type: 'multi_select',
        display_order: 6,
      },
      {
        ...base,
        id: 'f7',
        field_key: 'mst',
        label: 'Toggle',
        field_type: 'multi_select_toggle',
        display_order: 7,
      },
    ];

    render(
      <PublicEventFieldsStep
        fields={hydratedFields}
        defaultValues={{
          txt: null as unknown as string,
          ph: '0917-123-4567',
          sel: 'a',
          num: 42,
          chk: 'true' as unknown as boolean,
          ms: ['a'],
          mst: { a: true, b: false },
        }}
        errorMessage="Server registration error"
        onSubmit={handleSubmit}
        onBack={handleBack}
      />,
    );

    expect(screen.getByText('Server registration error')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(handleBack).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Submit Registration' }));
    await waitFor(() => {
      expect(handleSubmit).toHaveBeenCalled();
    });
  });

  it('renders confirmation prompt when PublicEventFieldsStep has no visible fields', () => {
    render(<PublicEventFieldsStep fields={[]} onSubmit={vi.fn()} onBack={vi.fn()} />);

    expect(
      screen.getByText('Tap "Submit Registration" to confirm your attendance for this event.'),
    ).toBeInTheDocument();
  });

  it('handles edge-case hydrated values (empty number, false/numeric checkbox, null multi-select, invalid toggle)', () => {
    const base = {
      event_id: 'event-1',
      is_required: false,
      is_active: true,
      placeholder: null,
      help_text: null,
      options: [{ label: 'A', value: 'a' }],
      validation_rules: {},
      applicability: 'both' as const,
    };

    const edgeFields: PublicEventField[] = [
      {
        ...base,
        id: 'e1',
        field_key: 'num_empty',
        label: 'N1',
        field_type: 'number',
        display_order: 1,
      },
      {
        ...base,
        id: 'e2',
        field_key: 'num_obj',
        label: 'N2',
        field_type: 'number',
        display_order: 2,
      },
      {
        ...base,
        id: 'e3',
        field_key: 'chk_bool',
        label: 'C1',
        field_type: 'checkbox',
        display_order: 3,
      },
      {
        ...base,
        id: 'e4',
        field_key: 'chk_false',
        label: 'C2',
        field_type: 'checkbox',
        display_order: 4,
      },
      {
        ...base,
        id: 'e5',
        field_key: 'chk_num',
        label: 'C3',
        field_type: 'checkbox',
        display_order: 5,
      },
      {
        ...base,
        id: 'e6',
        field_key: 'chk_other',
        label: 'C4',
        field_type: 'checkbox',
        display_order: 6,
      },
      {
        ...base,
        id: 'e7',
        field_key: 'ms_empty',
        label: 'M1',
        field_type: 'multi_select',
        display_order: 7,
      },
      {
        ...base,
        id: 'e8',
        field_key: 'ms_single',
        label: 'M2',
        field_type: 'multi_select',
        display_order: 8,
      },
      {
        ...base,
        id: 'e9',
        field_key: 'mst_bad',
        label: 'T1',
        field_type: 'multi_select_toggle',
        display_order: 9,
      },
      {
        ...base,
        id: 'e10',
        field_key: 'color',
        label: 'Col',
        field_type: 'color_picker',
        display_order: 10,
      },
      {
        ...base,
        id: 'e11',
        field_key: 'missing',
        label: 'Miss',
        field_type: 'text',
        display_order: 11,
      },
    ];

    render(
      <PublicEventFieldsStep
        fields={edgeFields}
        defaultValues={{
          num_empty: '' as unknown as number,
          num_obj: true as unknown as number,
          chk_bool: true,
          chk_false: 'no' as unknown as boolean,
          chk_num: 1 as unknown as boolean,
          chk_other: 'other' as unknown as boolean,
          ms_empty: null as unknown as string[],
          ms_single: 'a' as unknown as string[],
          mst_bad: 'invalid' as unknown as Record<string, boolean>,
          color: '#ff0000',
        }}
        onSubmit={vi.fn()}
        onBack={vi.fn()}
      />,
    );

    expect(screen.getByText('N1')).toBeInTheDocument();
    expect(screen.getByText('Col')).toBeInTheDocument();
  });
});
