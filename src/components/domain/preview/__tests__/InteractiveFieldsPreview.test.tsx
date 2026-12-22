import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { InteractiveFieldsPreview } from '@/components/domain/preview';
import type { DynamicFieldLike } from '@/lib/domain/dynamic-fields';

const sampleFields: DynamicFieldLike[] = [
  {
    id: 'f-1',
    field_key: 'full_name',
    label: 'Full Name',
    field_type: 'text',
    is_required: true,
    is_active: true,
    validation_rules: { min_length: 3 },
    display_order: 1,
  },
  {
    id: 'f-2',
    field_key: 'needs_ride',
    label: 'Need a Ride?',
    field_type: 'radio',
    is_required: true,
    is_active: true,
    options: [
      { label: 'Yes', value: 'yes' },
      { label: 'No', value: 'no' },
    ],
    validation_rules: {},
    display_order: 2,
  },
  {
    id: 'f-3',
    field_key: 'pickup_location',
    label: 'Pickup Location',
    field_type: 'text',
    is_required: true,
    is_active: true,
    validation_rules: {
      visibility_rule: {
        depends_on_field_key: 'needs_ride',
        equals_value: 'yes',
      },
    },
    display_order: 3,
  },
];

describe('InteractiveFieldsPreview', () => {
  it('validates required and min_length rules and displays FormErrorSummary when invalid', async () => {
    render(<InteractiveFieldsPreview entityType="form" fields={sampleFields} />);

    fireEvent.click(screen.getByRole('button', { name: 'Test Submit & Validate' }));

    await waitFor(() => {
      expect(
        screen.getByText(/2 required fields need attention before continuing/i),
      ).toBeInTheDocument();
    });
    expect(screen.queryByText(/Validation Passed/i)).not.toBeInTheDocument();

    const nameInput = screen.getByLabelText(/Full Name/i);
    fireEvent.change(nameInput, { target: { value: 'Al' } });
    fireEvent.click(screen.getByRole('button', { name: 'Test Submit & Validate' }));

    await waitFor(() => {
      expect(screen.getAllByText(/at least 3/i).length).toBeGreaterThan(0);
    });
  });

  it('skips validation for conditionally hidden fields and shows validated summary on pass', async () => {
    render(<InteractiveFieldsPreview entityType="form" fields={sampleFields} />);

    // Pickup Location is hidden initially because needs_ride !== 'yes'
    expect(screen.queryByLabelText(/Pickup Location/i)).not.toBeInTheDocument();
    expect(screen.getByText(/1 conditionally hidden/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Full Name/i), { target: { value: 'Jane Doe' } });
    fireEvent.click(screen.getByLabelText('No'));

    fireEvent.click(screen.getByRole('button', { name: 'Test Submit & Validate' }));

    await waitFor(() => {
      expect(screen.getByText('Validation Passed (Preview Only — Not Saved)')).toBeInTheDocument();
    });

    expect(screen.getByText('Jane Doe')).toBeInTheDocument();
    expect(screen.getByText(/1 hidden conditional field skipped/i)).toBeInTheDocument();

    // Edit Answers returns to the form with values preserved
    fireEvent.click(screen.getByRole('button', { name: /Edit Answers/i }));
    expect(screen.getByDisplayValue('Jane Doe')).toBeInTheDocument();

    // Reset & Test Again clears values
    fireEvent.click(screen.getByRole('button', { name: 'Test Submit & Validate' }));
    await waitFor(() => {
      expect(screen.getByText('Validation Passed (Preview Only — Not Saved)')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Reset & Test Again/i }));
    expect(screen.getByLabelText(/Full Name/i)).toHaveValue('');
  });

  it('enforces validation on conditional fields once they become visible', async () => {
    render(<InteractiveFieldsPreview entityType="event" fields={sampleFields} />);

    fireEvent.change(screen.getByLabelText(/Full Name/i), { target: { value: 'Jane Doe' } });
    fireEvent.click(screen.getByLabelText('Yes'));

    expect(screen.getByLabelText(/Pickup Location/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Test Submit & Validate' }));

    await waitFor(() => {
      expect(
        screen.getByText(/1 required field needs attention before continuing/i),
      ).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/Pickup Location/i), {
      target: { value: 'Main Gate' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Test Submit & Validate' }));

    await waitFor(() => {
      expect(screen.getByText('Validation Passed (Preview Only — Not Saved)')).toBeInTheDocument();
    });
    expect(screen.getByText('Main Gate')).toBeInTheDocument();
  });

  it('renders multi-line and numbered list help text with structured formatting', () => {
    const fieldsWithFormattedHelp: DynamicFieldLike[] = [
      {
        id: 'f-terms',
        field_key: 'terms',
        label: 'Terms of Use Acknowledgement',
        field_type: 'boolean',
        is_required: true,
        is_active: true,
        help_text:
          'ACKNOWLEDGMENT AND AGREEMENT\nI agree to the following terms:\n\n1. First term.\n2. Second term.',
        validation_rules: {},
        display_order: 1,
      },
    ];

    render(<InteractiveFieldsPreview entityType="form" fields={fieldsWithFormattedHelp} />);

    expect(screen.getByText(/ACKNOWLEDGMENT AND AGREEMENT/i)).toBeInTheDocument();
    const listItems = screen.getAllByRole('listitem');
    expect(listItems).toHaveLength(2);
    expect(listItems[0]).toHaveTextContent('First term.');
    expect(listItems[1]).toHaveTextContent('Second term.');
  });

  it('blocks preview submit when a selected option has 0 remaining slots for the simulated role', async () => {
    const slotFields: DynamicFieldLike[] = [
      {
        id: 'f-slot',
        field_key: 'session',
        label: 'Session',
        field_type: 'radio',
        is_required: true,
        is_active: true,
        options: [{ label: 'Morning', value: 'morning' }],
        validation_rules: {
          max_slots_role_allotments: {
            morning: [{ role: 'Prayer Coach', alloted_slots: 5 }],
          },
        },
        display_order: 1,
      },
    ];

    const { rerender } = render(
      <InteractiveFieldsPreview
        entityType="event"
        fields={slotFields}
        memberRole="Usher"
        remainingSlotsByFieldOption={{ session: { morning: 2 } }}
        remainingSlotsByRoleByFieldOption={{ session: { morning: { 'prayer coach': 0 } } }}
      />,
    );

    // Select while Usher (available), then switch simulated role to Prayer Coach (0 left)
    fireEvent.click(screen.getByLabelText(/Morning/i));

    rerender(
      <InteractiveFieldsPreview
        entityType="event"
        fields={slotFields}
        memberRole="Prayer Coach"
        remainingSlotsByFieldOption={{ session: { morning: 2 } }}
        remainingSlotsByRoleByFieldOption={{ session: { morning: { 'prayer coach': 0 } } }}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Test Submit & Validate' }));

    await waitFor(() => {
      expect(
        screen.getAllByText(/"Morning" has no remaining slots for Prayer Coach\./i).length,
      ).toBeGreaterThan(0);
    });
    expect(screen.queryByText(/Validation Passed/i)).not.toBeInTheDocument();
  });
});
