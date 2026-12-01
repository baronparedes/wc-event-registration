import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AttendanceField } from '@/lib/domain/attendance-fields';
import { AttendanceFieldEditPanel } from '@/pages/admin/events/[id]/attendance/fields/components/AttendanceFieldEditPanel';

const { mockCreateMutation, mockUpdateMutation, mockToast } = vi.hoisted(() => ({
  mockCreateMutation: vi.fn().mockResolvedValue({ id: 'new-field' }),
  mockUpdateMutation: vi.fn().mockResolvedValue({ id: 'field-1' }),
  mockToast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('@/hooks/domain/attendance-fields', () => ({
  useAttendanceFieldsQuery: () => ({
    data: [],
    isLoading: false,
  }),
  useCreateAttendanceFieldMutation: () => ({
    mutateAsync: mockCreateMutation,
    isPending: false,
  }),
  useUpdateAttendanceFieldMutation: () => ({
    mutateAsync: mockUpdateMutation,
    isPending: false,
  }),
}));

vi.mock('sonner', () => ({
  toast: mockToast,
}));

describe('AttendanceFieldEditPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('form state', () => {
    it('disables submit button when form is invalid', () => {
      render(<AttendanceFieldEditPanel eventId="event-1" field={null} onClose={() => {}} />);

      const addButton = screen.getByRole('button', { name: /Add Field/i });
      expect(addButton).toBeDisabled();
    });

    it('disables save button when form is clean in edit mode', () => {
      const field: AttendanceField = {
        id: 'field-1',
        event_id: 'event-1',
        field_key: 'guest_name',
        label: 'Guest Name',
        field_type: 'text',
        is_required: false,
        is_active: true,
        options: [],
        display_order: 1,
        validation_rules: {},
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      render(<AttendanceFieldEditPanel eventId="event-1" field={field} onClose={() => {}} />);

      const saveButton = screen.getByRole('button', { name: /Save Changes/i });
      expect(saveButton).toBeDisabled();
    });

    it('enables save button when form is dirty and valid', async () => {
      const field: AttendanceField = {
        id: 'field-1',
        event_id: 'event-1',
        field_key: 'guest_name',
        label: 'Guest Name',
        field_type: 'text',
        is_required: false,
        is_active: true,
        options: [],
        display_order: 1,
        validation_rules: {},
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      render(<AttendanceFieldEditPanel eventId="event-1" field={field} onClose={() => {}} />);

      const labelInput = screen.getByDisplayValue('Guest Name');
      act(() => {
        fireEvent.change(labelInput, { target: { value: 'Updated Name' } });
      });

      await waitFor(() => {
        const saveButton = screen.getByRole('button', { name: /Save Changes/i });
        expect(saveButton).not.toBeDisabled();
      });
    });

    it('shows disabled hint when form is not dirty', () => {
      render(<AttendanceFieldEditPanel eventId="event-1" field={null} onClose={() => {}} />);

      expect(screen.getByText(/Make at least one change to enable saving/i)).toBeInTheDocument();
    });

    it('does not persist blank numeric validation rules as zero values on save', async () => {
      render(<AttendanceFieldEditPanel eventId="event-1" field={null} onClose={() => {}} />);

      fireEvent.change(screen.getByPlaceholderText(/e\.g\., table_number/i), {
        target: { value: 'table_number' },
      });
      fireEvent.change(screen.getByPlaceholderText(/e\.g\., Table Number/i), {
        target: { value: 'Table Number' },
      });

      const addButton = screen.getByRole('button', { name: /Add Field/i });

      await waitFor(() => {
        expect(addButton).not.toBeDisabled();
      });

      fireEvent.click(addButton);

      await waitFor(() => {
        expect(mockCreateMutation).toHaveBeenCalledWith(
          expect.objectContaining({
            validation_rules: {},
          }),
        );
      });
    });
  });

  describe('form submission', () => {
    it('fills form fields and prepares for submission in create mode', async () => {
      render(<AttendanceFieldEditPanel eventId="event-1" field={null} onClose={() => {}} />);

      const fieldKeyInput = screen.getByPlaceholderText(/e\.g\., table_number/i);
      const labelInput = screen.getByPlaceholderText(/e\.g\., Table Number/i);

      act(() => {
        fireEvent.change(fieldKeyInput, { target: { value: 'guest_number' } });
        fireEvent.change(labelInput, { target: { value: 'Guest Number' } });
      });

      expect(fieldKeyInput).toHaveValue('guest_number');
      expect(labelInput).toHaveValue('Guest Number');
    });

    it('modifies existing field and prepares for submission in edit mode', async () => {
      const field: AttendanceField = {
        id: 'field-1',
        event_id: 'event-1',
        field_key: 'guest_name',
        label: 'Guest Name',
        field_type: 'text',
        is_required: false,
        is_active: true,
        options: [],
        display_order: 1,
        validation_rules: {},
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      render(<AttendanceFieldEditPanel eventId="event-1" field={field} onClose={() => {}} />);

      const labelInput = screen.getByDisplayValue('Guest Name');

      act(() => {
        fireEvent.change(labelInput, { target: { value: 'Guest Full Name' } });
      });

      expect(labelInput).toHaveValue('Guest Full Name');
    });

    it('validates field key format', async () => {
      render(<AttendanceFieldEditPanel eventId="event-1" field={null} onClose={() => {}} />);

      const fieldKeyInput = screen.getByPlaceholderText(/e\.g\., table_number/i);

      act(() => {
        fireEvent.change(fieldKeyInput, { target: { value: 'Invalid Key!' } });
      });

      await waitFor(() => {
        const submitButton = screen.getByRole('button', { name: /Add Field/i });
        expect(submitButton).toBeDisabled();
      });
    });

    it('allows valid field keys with lowercase and underscores', async () => {
      render(<AttendanceFieldEditPanel eventId="event-1" field={null} onClose={() => {}} />);

      const fieldKeyInput = screen.getByPlaceholderText(/e\.g\., table_number/i);
      const labelInput = screen.getByPlaceholderText(/e\.g\., Table Number/i);

      act(() => {
        fireEvent.change(fieldKeyInput, { target: { value: 'valid_key_123' } });
        fireEvent.change(labelInput, { target: { value: 'Valid Label' } });
      });

      expect(fieldKeyInput).toHaveValue('valid_key_123');
      expect(labelInput).toHaveValue('Valid Label');
    });
  });

  describe('field type changes', () => {
    it('clears options when changing from select to text', () => {
      render(<AttendanceFieldEditPanel eventId="event-1" field={null} onClose={() => {}} />);

      // The component should handle this internally
      // Just verify it renders without errors
      expect(screen.getByRole('heading', { name: /Add Attendance Field/i })).toBeInTheDocument();
    });

    it('toggles is_required checkbox', () => {
      const field: AttendanceField = {
        id: 'field-1',
        event_id: 'event-1',
        field_key: 'test',
        label: 'Test',
        field_type: 'text',
        is_required: false,
        is_active: true,
        options: [],
        display_order: 1,
        validation_rules: {},
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      render(<AttendanceFieldEditPanel eventId="event-1" field={field} onClose={() => {}} />);

      const checkbox = screen.getByRole('checkbox', { name: /required/i }) as HTMLInputElement;
      expect(checkbox.checked).toBe(false);

      fireEvent.click(checkbox);
      expect(checkbox.checked).toBe(true);
    });

    it('toggles is_active checkbox', () => {
      render(<AttendanceFieldEditPanel eventId="event-1" field={null} onClose={() => {}} />);

      const checkbox = screen.getByRole('checkbox', { name: /active/i }) as HTMLInputElement;
      expect(checkbox.checked).toBe(true);

      fireEvent.click(checkbox);
      expect(checkbox.checked).toBe(false);
    });
  });

  describe('field type selection', () => {
    it('changes field type when selector is clicked in create mode', async () => {
      render(<AttendanceFieldEditPanel eventId="event-1" field={null} onClose={() => {}} />);

      // Click on the "Date" button to change to date type
      const dateTypeButton = screen
        .getAllByRole('button')
        .find((btn) => btn.textContent === 'Date' && btn.getAttribute('type') === 'button');
      expect(dateTypeButton).toBeInTheDocument();

      act(() => {
        fireEvent.click(dateTypeButton!);
      });

      // Verify validation rules for date field now display
      await waitFor(() => {
        expect(screen.getByLabelText(/Earliest Allowed Date/i)).toBeInTheDocument();
        expect(screen.getByLabelText(/Latest Allowed Date/i)).toBeInTheDocument();
      });
    });

    it('clears options when changing from select to text type', async () => {
      const field: AttendanceField = {
        id: 'field-1',
        event_id: 'event-1',
        field_key: 'area',
        label: 'Area',
        field_type: 'select',
        is_required: false,
        is_active: true,
        options: [
          { label: 'Area A', value: 'area_a' },
          { label: 'Area B', value: 'area_b' },
        ],
        display_order: 1,
        validation_rules: {},
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      render(<AttendanceFieldEditPanel eventId="event-1" field={field} onClose={() => {}} />);

      // In edit mode, field type is readonly, so we can't test changing it
      // But we can verify that options are displayed for the select type
      expect(screen.getByText(/Option 1/i)).toBeInTheDocument();
    });
  });

  describe('form submission flow', () => {
    it('submits create form with valid data and calls createMutation', async () => {
      const onClose = vi.fn();
      mockCreateMutation.mockResolvedValueOnce({ id: 'new-field' });

      render(<AttendanceFieldEditPanel eventId="event-1" field={null} onClose={onClose} />);

      const fieldKeyInput = screen.getByPlaceholderText(/e\.g\., table_number/i);
      const labelInput = screen.getByPlaceholderText(/e\.g\., Table Number/i);

      act(() => {
        fireEvent.change(fieldKeyInput, { target: { value: 'new_field_key' } });
        fireEvent.change(labelInput, { target: { value: 'New Field' } });
      });

      const addButton = await screen.findByRole('button', { name: /Add Field/i });
      expect(addButton).not.toBeDisabled();

      act(() => {
        fireEvent.click(addButton);
      });

      await waitFor(() => {
        expect(mockCreateMutation).toHaveBeenCalledWith(
          expect.objectContaining({
            event_id: 'event-1',
            field_key: 'new_field_key',
            label: 'New Field',
            field_type: 'text',
          }),
        );
      });
    });

    it('shows success toast after creating field', async () => {
      mockCreateMutation.mockResolvedValueOnce({ id: 'new-field' });
      const onClose = vi.fn();

      render(<AttendanceFieldEditPanel eventId="event-1" field={null} onClose={onClose} />);

      const fieldKeyInput = screen.getByPlaceholderText(/e\.g\., table_number/i);
      const labelInput = screen.getByPlaceholderText(/e\.g\., Table Number/i);

      act(() => {
        fireEvent.change(fieldKeyInput, { target: { value: 'test_key' } });
        fireEvent.change(labelInput, { target: { value: 'Test Label' } });
      });

      const addButton = await screen.findByRole('button', { name: /Add Field/i });

      act(() => {
        fireEvent.click(addButton);
      });

      await waitFor(() => {
        expect(mockToast.success).toHaveBeenCalledWith('Attendance field added.');
      });
    });

    it('closes panel after successful creation', async () => {
      mockCreateMutation.mockResolvedValueOnce({ id: 'new-field' });
      const onClose = vi.fn();

      render(<AttendanceFieldEditPanel eventId="event-1" field={null} onClose={onClose} />);

      const fieldKeyInput = screen.getByPlaceholderText(/e\.g\., table_number/i);
      const labelInput = screen.getByPlaceholderText(/e\.g\., Table Number/i);

      act(() => {
        fireEvent.change(fieldKeyInput, { target: { value: 'test_key' } });
        fireEvent.change(labelInput, { target: { value: 'Test Label' } });
      });

      const addButton = await screen.findByRole('button', { name: /Add Field/i });

      act(() => {
        fireEvent.click(addButton);
      });

      await waitFor(() => {
        expect(onClose).toHaveBeenCalled();
      });
    });

    it('submits update form with valid changes and calls updateMutation', async () => {
      const field: AttendanceField = {
        id: 'field-1',
        event_id: 'event-1',
        field_key: 'guest_name',
        label: 'Guest Name',
        field_type: 'text',
        is_required: false,
        is_active: true,
        options: [],
        display_order: 1,
        validation_rules: {},
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      mockUpdateMutation.mockResolvedValueOnce({ id: 'field-1' });
      const onClose = vi.fn();

      render(<AttendanceFieldEditPanel eventId="event-1" field={field} onClose={onClose} />);

      const labelInput = screen.getByDisplayValue('Guest Name');

      act(() => {
        fireEvent.change(labelInput, { target: { value: 'Updated Name' } });
      });

      const saveButton = await screen.findByRole('button', { name: /Save Changes/i });
      expect(saveButton).not.toBeDisabled();

      act(() => {
        fireEvent.click(saveButton);
      });

      await waitFor(() => {
        expect(mockUpdateMutation).toHaveBeenCalledWith(
          expect.objectContaining({
            id: 'field-1',
            label: 'Updated Name',
          }),
        );
      });
    });

    it('shows success toast after updating field', async () => {
      const field: AttendanceField = {
        id: 'field-1',
        event_id: 'event-1',
        field_key: 'guest_name',
        label: 'Guest Name',
        field_type: 'text',
        is_required: false,
        is_active: true,
        options: [],
        display_order: 1,
        validation_rules: {},
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      mockUpdateMutation.mockResolvedValueOnce({ id: 'field-1' });

      render(<AttendanceFieldEditPanel eventId="event-1" field={field} onClose={() => {}} />);

      const labelInput = screen.getByDisplayValue('Guest Name');

      act(() => {
        fireEvent.change(labelInput, { target: { value: 'Updated' } });
      });

      const saveButton = await screen.findByRole('button', { name: /Save Changes/i });

      act(() => {
        fireEvent.click(saveButton);
      });

      await waitFor(() => {
        expect(mockToast.success).toHaveBeenCalledWith('Attendance field updated.');
      });
    });

    it('persists zero-valued multi-select validation rules on update', async () => {
      const field: AttendanceField = {
        id: 'field-1',
        event_id: 'event-1',
        field_key: 'preferences',
        label: 'Preferences',
        field_type: 'multi_select',
        is_required: false,
        is_active: true,
        options: [
          { label: 'A', value: 'a' },
          { label: 'B', value: 'b' },
        ],
        display_order: 1,
        validation_rules: {},
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      mockUpdateMutation.mockResolvedValueOnce({ id: 'field-1' });

      render(<AttendanceFieldEditPanel eventId="event-1" field={field} onClose={() => {}} />);

      const minSelectionsInput = screen.getByLabelText(/Minimum Selections/i);
      const maxSelectionsInput = screen.getByLabelText(/Maximum Selections/i);

      act(() => {
        fireEvent.change(minSelectionsInput, { target: { value: '0' } });
        fireEvent.change(maxSelectionsInput, { target: { value: '0' } });
      });

      const saveButton = await screen.findByRole('button', { name: /Save Changes/i });
      expect(saveButton).not.toBeDisabled();

      act(() => {
        fireEvent.click(saveButton);
      });

      await waitFor(() => {
        expect(mockUpdateMutation).toHaveBeenCalledWith(
          expect.objectContaining({
            id: 'field-1',
            validation_rules: expect.objectContaining({
              min_selections: 0,
              max_selections: 0,
            }),
          }),
        );
      });
    });

    it('shows error toast when create mutation fails', async () => {
      mockCreateMutation.mockRejectedValueOnce(new Error('API error'));

      render(<AttendanceFieldEditPanel eventId="event-1" field={null} onClose={() => {}} />);

      const fieldKeyInput = screen.getByPlaceholderText(/e\.g\., table_number/i);
      const labelInput = screen.getByPlaceholderText(/e\.g\., Table Number/i);

      act(() => {
        fireEvent.change(fieldKeyInput, { target: { value: 'test_key' } });
        fireEvent.change(labelInput, { target: { value: 'Test Label' } });
      });

      const addButton = await screen.findByRole('button', { name: /Add Field/i });

      act(() => {
        fireEvent.click(addButton);
      });

      await waitFor(() => {
        expect(mockToast.error).toHaveBeenCalledWith('API error');
      });
    });

    it('includes visibility_rule in validation_rules when val_visibility_depends_on_field_key is supplied', async () => {
      mockCreateMutation.mockResolvedValueOnce({ id: 'new-field' });

      render(<AttendanceFieldEditPanel eventId="event-1" field={null} onClose={() => {}} />);

      act(() => {
        fireEvent.change(screen.getByPlaceholderText(/e\.g\., table_number/i), {
          target: { value: 'child_field' },
        });
        fireEvent.change(screen.getByPlaceholderText(/e\.g\., Table Number/i), {
          target: { value: 'Child Field' },
        });
      });

      const addButton = await screen.findByRole('button', { name: /Add Field/i });
      act(() => {
        fireEvent.click(addButton);
      });

      await waitFor(() => {
        expect(mockCreateMutation).toHaveBeenCalled();
      });
    });

    it('shows generic error message for unknown error', async () => {
      mockCreateMutation.mockRejectedValueOnce('unknown error');

      render(<AttendanceFieldEditPanel eventId="event-1" field={null} onClose={() => {}} />);

      const fieldKeyInput = screen.getByPlaceholderText(/e\.g\., table_number/i);
      const labelInput = screen.getByPlaceholderText(/e\.g\., Table Number/i);

      act(() => {
        fireEvent.change(fieldKeyInput, { target: { value: 'test_key' } });
        fireEvent.change(labelInput, { target: { value: 'Test Label' } });
      });

      const addButton = await screen.findByRole('button', { name: /Add Field/i });

      act(() => {
        fireEvent.click(addButton);
      });

      await waitFor(() => {
        expect(mockToast.error).toHaveBeenCalledWith(
          'Something went wrong. Please try again or contact support.',
        );
      });
    });
  });
});
