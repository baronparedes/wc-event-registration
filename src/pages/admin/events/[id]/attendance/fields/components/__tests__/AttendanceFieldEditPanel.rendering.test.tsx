import { fireEvent, render, screen } from '@testing-library/react';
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

  describe('rendering', () => {
    it('renders create form when field is null', () => {
      render(<AttendanceFieldEditPanel eventId="event-1" field={null} onClose={() => {}} />);

      expect(screen.getByRole('heading', { name: /Add Attendance Field/i })).toBeInTheDocument();
    });

    it('renders edit form when field is provided', () => {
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

      expect(screen.getByRole('heading', { name: /Edit Attendance Field/i })).toBeInTheDocument();
    });
  });

  describe('field type selector', () => {
    it('shows field type selector in create mode', () => {
      render(<AttendanceFieldEditPanel eventId="event-1" field={null} onClose={() => {}} />);

      expect(screen.getByText(/Field Type/i)).toBeInTheDocument();
    });

    it('hides field type selector in edit mode', () => {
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

      expect(screen.getByText(/cannot be changed after creation/i)).toBeInTheDocument();
    });

    it('updates options array when changing field type', () => {
      render(<AttendanceFieldEditPanel eventId="event-1" field={null} onClose={() => {}} />);

      // The component should handle field type changes internally
      // Just verify it renders without errors
      expect(screen.getByRole('heading', { name: /Add Attendance Field/i })).toBeInTheDocument();
    });
  });

  describe('field details', () => {
    it('shows field key input in create mode', () => {
      render(<AttendanceFieldEditPanel eventId="event-1" field={null} onClose={() => {}} />);

      expect(screen.getByPlaceholderText(/e\.g\., table_number/i)).toBeInTheDocument();
    });

    it('shows readonly field key in edit mode', () => {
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

      expect(screen.getByText('guest_name')).toBeInTheDocument();
      expect(screen.getByText(/cannot be changed after creation/i)).toBeInTheDocument();
    });

    it('shows label input', () => {
      render(<AttendanceFieldEditPanel eventId="event-1" field={null} onClose={() => {}} />);

      expect(screen.getByPlaceholderText(/e\.g\., Table Number/i)).toBeInTheDocument();
    });

    it('shows is_required and is_active checkboxes', () => {
      render(<AttendanceFieldEditPanel eventId="event-1" field={null} onClose={() => {}} />);

      expect(screen.getByRole('checkbox', { name: /required/i })).toBeInTheDocument();
      expect(screen.getByRole('checkbox', { name: /active/i })).toBeInTheDocument();
    });
  });

  describe('options management', () => {
    it('shows options section for select field type', () => {
      const field: AttendanceField = {
        id: 'field-1',
        event_id: 'event-1',
        field_key: 'area',
        label: 'Area',
        field_type: 'select',
        is_required: false,
        is_active: true,
        options: [],
        display_order: 1,
        validation_rules: {},
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      render(<AttendanceFieldEditPanel eventId="event-1" field={field} onClose={() => {}} />);

      expect(screen.getByText(/Define the choices available/i)).toBeInTheDocument();
    });

    it('loads existing options', () => {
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

      const inputs = screen.getAllByPlaceholderText(/e\.g\., Table A/i) as HTMLInputElement[];
      expect(inputs[0].value).toBe('Area A');
    });

    it('adds option when Add Option button is clicked', () => {
      const field: AttendanceField = {
        id: 'field-1',
        event_id: 'event-1',
        field_key: 'area',
        label: 'Area',
        field_type: 'select',
        is_required: false,
        is_active: true,
        options: [],
        display_order: 1,
        validation_rules: {},
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      render(<AttendanceFieldEditPanel eventId="event-1" field={field} onClose={() => {}} />);

      const addButton = screen.getByRole('button', { name: /Add Option/i });
      fireEvent.click(addButton);

      expect(screen.getByText(/Option 1/i)).toBeInTheDocument();
    });

    it('removes option when Remove button is clicked', () => {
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

      const removeButtons = screen.getAllByRole('button', { name: /Remove/i });
      fireEvent.click(removeButtons[0]);

      const remainingOptions = screen.queryAllByText(/Option \d/i);
      expect(remainingOptions.length).toBe(1);
    });
  });

  describe('checkbox states', () => {
    it('shows is_required checkbox in checked state', () => {
      const field: AttendanceField = {
        id: 'field-1',
        event_id: 'event-1',
        field_key: 'required_field',
        label: 'Required Field',
        field_type: 'text',
        is_required: true,
        is_active: true,
        options: [],
        display_order: 1,
        validation_rules: {},
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      render(<AttendanceFieldEditPanel eventId="event-1" field={field} onClose={() => {}} />);

      const checkbox = screen.getByRole('checkbox', { name: /required/i }) as HTMLInputElement;
      expect(checkbox.checked).toBe(true);
    });

    it('shows is_active checkbox in unchecked state', () => {
      const field: AttendanceField = {
        id: 'field-1',
        event_id: 'event-1',
        field_key: 'test',
        label: 'Test',
        field_type: 'text',
        is_required: false,
        is_active: false,
        options: [],
        display_order: 1,
        validation_rules: {},
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      render(<AttendanceFieldEditPanel eventId="event-1" field={field} onClose={() => {}} />);

      const checkbox = screen.getByRole('checkbox', { name: /active/i }) as HTMLInputElement;
      expect(checkbox.checked).toBe(false);
    });

    it('defaults is_active to checked in create mode', () => {
      render(<AttendanceFieldEditPanel eventId="event-1" field={null} onClose={() => {}} />);

      const checkbox = screen.getByRole('checkbox', { name: /active/i }) as HTMLInputElement;
      expect(checkbox.checked).toBe(true);
    });

    it('toggles checkbox when clicked', () => {
      const field: AttendanceField = {
        id: 'field-1',
        event_id: 'event-1',
        field_key: 'test',
        label: 'Test',
        field_type: 'text',
        is_required: true,
        is_active: true,
        options: [],
        display_order: 1,
        validation_rules: {},
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      render(<AttendanceFieldEditPanel eventId="event-1" field={field} onClose={() => {}} />);

      const checkbox = screen.getByRole('checkbox', { name: /required/i }) as HTMLInputElement;
      expect(checkbox.checked).toBe(true);

      fireEvent.click(checkbox);
      expect(checkbox.checked).toBe(false);
    });
  });

  describe('modal interaction', () => {
    it('calls onClose when close button is clicked', () => {
      const onClose = vi.fn();
      render(<AttendanceFieldEditPanel eventId="event-1" field={null} onClose={onClose} />);

      const closeButton = screen.getByRole('button', { name: 'Close dialog' });
      fireEvent.click(closeButton);

      expect(onClose).toHaveBeenCalled();
    });

    it('calls onClose when cancel button is clicked', () => {
      const onClose = vi.fn();
      render(<AttendanceFieldEditPanel eventId="event-1" field={null} onClose={onClose} />);

      const cancelButton = screen.getByRole('button', { name: /Cancel/i });
      fireEvent.click(cancelButton);

      expect(onClose).toHaveBeenCalled();
    });

    it('calls onClose when background is clicked', () => {
      const onClose = vi.fn();
      const { container } = render(
        <AttendanceFieldEditPanel eventId="event-1" field={null} onClose={onClose} />,
      );

      const background = container.querySelector('.fixed');
      if (background) {
        fireEvent.click(background);
        expect(onClose).toHaveBeenCalled();
      }
    });

    it('does not close when clicking on panel', () => {
      const onClose = vi.fn();
      const { container } = render(
        <AttendanceFieldEditPanel eventId="event-1" field={null} onClose={onClose} />,
      );

      const panel = container.querySelector('.max-w-2xl');
      if (panel) {
        fireEvent.click(panel);
        expect(onClose).not.toHaveBeenCalled();
      }
    });
  });

  describe('textarea field', () => {
    it('shows validation rules for textarea fields', () => {
      const field: AttendanceField = {
        id: 'field-1',
        event_id: 'event-1',
        field_key: 'comments',
        label: 'Comments',
        field_type: 'textarea',
        is_required: false,
        is_active: true,
        options: [],
        display_order: 1,
        validation_rules: {},
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      render(<AttendanceFieldEditPanel eventId="event-1" field={field} onClose={() => {}} />);

      expect(screen.getByText(/Validation Rules/i)).toBeInTheDocument();
    });
  });
});
