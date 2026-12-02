import { act, fireEvent, render, screen } from '@testing-library/react';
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

  describe('validation rules visibility', () => {
    it('shows validation rules for text fields', () => {
      const field: AttendanceField = {
        id: 'field-1',
        event_id: 'event-1',
        field_key: 'name',
        label: 'Name',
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

      expect(screen.getByLabelText(/Minimum Length/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/Maximum Length/i)).toBeInTheDocument();
    });

    it('shows validation rules for number fields', () => {
      const field: AttendanceField = {
        id: 'field-1',
        event_id: 'event-1',
        field_key: 'age',
        label: 'Age',
        field_type: 'number',
        is_required: false,
        is_active: true,
        options: [],
        display_order: 1,
        validation_rules: {},
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      render(<AttendanceFieldEditPanel eventId="event-1" field={field} onClose={() => {}} />);

      expect(screen.getByLabelText(/Minimum Value/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/Maximum Value/i)).toBeInTheDocument();
    });

    it('shows validation rules for multi-select fields', () => {
      const field: AttendanceField = {
        id: 'field-1',
        event_id: 'event-1',
        field_key: 'interests',
        label: 'Interests',
        field_type: 'multi_select',
        is_required: false,
        is_active: true,
        options: [],
        display_order: 1,
        validation_rules: {},
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      render(<AttendanceFieldEditPanel eventId="event-1" field={field} onClose={() => {}} />);

      expect(screen.getByLabelText(/Minimum Selections/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/Maximum Selections/i)).toBeInTheDocument();
    });

    it('shows date validation rules for date fields', () => {
      const field: AttendanceField = {
        id: 'field-1',
        event_id: 'event-1',
        field_key: 'event_date',
        label: 'Event Date',
        field_type: 'date',
        is_required: false,
        is_active: true,
        options: [],
        display_order: 1,
        validation_rules: {},
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      render(<AttendanceFieldEditPanel eventId="event-1" field={field} onClose={() => {}} />);

      expect(screen.getByLabelText(/Earliest Allowed Date/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/Latest Allowed Date/i)).toBeInTheDocument();
    });
  });

  describe('existing validation rules', () => {
    it('loads existing text validation rules', () => {
      const field: AttendanceField = {
        id: 'field-1',
        event_id: 'event-1',
        field_key: 'name',
        label: 'Name',
        field_type: 'text',
        is_required: false,
        is_active: true,
        options: [],
        display_order: 1,
        validation_rules: { min_length: 3, max_length: 100 },
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      render(<AttendanceFieldEditPanel eventId="event-1" field={field} onClose={() => {}} />);

      expect((screen.getByLabelText(/Minimum Length/i) as HTMLInputElement).value).toBe('3');
      expect((screen.getByLabelText(/Maximum Length/i) as HTMLInputElement).value).toBe('100');
    });

    it('loads existing number validation rules', () => {
      const field: AttendanceField = {
        id: 'field-1',
        event_id: 'event-1',
        field_key: 'age',
        label: 'Age',
        field_type: 'number',
        is_required: false,
        is_active: true,
        options: [],
        display_order: 1,
        validation_rules: { min: 18, max: 100 },
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      render(<AttendanceFieldEditPanel eventId="event-1" field={field} onClose={() => {}} />);

      expect((screen.getByLabelText(/Minimum Value/i) as HTMLInputElement).value).toBe('18');
      expect((screen.getByLabelText(/Maximum Value/i) as HTMLInputElement).value).toBe('100');
    });

    it('loads existing date validation rules', () => {
      const field: AttendanceField = {
        id: 'field-1',
        event_id: 'event-1',
        field_key: 'event_date',
        label: 'Event Date',
        field_type: 'date',
        is_required: false,
        is_active: true,
        options: [],
        display_order: 1,
        validation_rules: { min_date: '2026-01-01', max_date: '2026-12-31' },
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      render(<AttendanceFieldEditPanel eventId="event-1" field={field} onClose={() => {}} />);

      expect((screen.getByLabelText(/Earliest Allowed Date/i) as HTMLInputElement).value).toBe(
        '2026-01-01',
      );
      expect((screen.getByLabelText(/Latest Allowed Date/i) as HTMLInputElement).value).toBe(
        '2026-12-31',
      );
    });
  });

  describe('regex pattern validation', () => {
    it('allows setting pattern validation for text fields', () => {
      const field: AttendanceField = {
        id: 'field-1',
        event_id: 'event-1',
        field_key: 'phone',
        label: 'Phone',
        field_type: 'text',
        is_required: false,
        is_active: true,
        options: [],
        display_order: 1,
        validation_rules: { pattern: '^[0-9-]+$' },
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      render(<AttendanceFieldEditPanel eventId="event-1" field={field} onClose={() => {}} />);

      const patternInput = screen.getByLabelText(/Pattern \(Regex\)/i) as HTMLInputElement;
      expect(patternInput.value).toBe('^[0-9-]+$');
    });
  });

  describe('validation rules input changes', () => {
    it('updates minimum length validation rule', () => {
      const field: AttendanceField = {
        id: 'field-1',
        event_id: 'event-1',
        field_key: 'name',
        label: 'Name',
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

      const minLengthInput = screen.getByLabelText(/Minimum Length/i);
      act(() => {
        fireEvent.change(minLengthInput, { target: { value: '5' } });
      });

      expect((minLengthInput as HTMLInputElement).value).toBe('5');
    });

    it('updates maximum length validation rule', () => {
      const field: AttendanceField = {
        id: 'field-1',
        event_id: 'event-1',
        field_key: 'name',
        label: 'Name',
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

      const maxLengthInput = screen.getByLabelText(/Maximum Length/i);
      act(() => {
        fireEvent.change(maxLengthInput, { target: { value: '100' } });
      });

      expect((maxLengthInput as HTMLInputElement).value).toBe('100');
    });

    it('updates minimum value validation rule for numbers', () => {
      const field: AttendanceField = {
        id: 'field-1',
        event_id: 'event-1',
        field_key: 'age',
        label: 'Age',
        field_type: 'number',
        is_required: false,
        is_active: true,
        options: [],
        display_order: 1,
        validation_rules: {},
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      render(<AttendanceFieldEditPanel eventId="event-1" field={field} onClose={() => {}} />);

      const minInput = screen.getByLabelText(/Minimum Value/i);
      act(() => {
        fireEvent.change(minInput, { target: { value: '18' } });
      });

      expect((minInput as HTMLInputElement).value).toBe('18');
    });

    it('updates date validation rules', () => {
      const field: AttendanceField = {
        id: 'field-1',
        event_id: 'event-1',
        field_key: 'event_date',
        label: 'Event Date',
        field_type: 'date',
        is_required: false,
        is_active: true,
        options: [],
        display_order: 1,
        validation_rules: {},
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      render(<AttendanceFieldEditPanel eventId="event-1" field={field} onClose={() => {}} />);

      const minDateInput = screen.getByLabelText(/Earliest Allowed Date/i);
      act(() => {
        fireEvent.change(minDateInput, { target: { value: '2026-06-15' } });
      });

      expect((minDateInput as HTMLInputElement).value).toBe('2026-06-15');
    });

    it('updates pattern validation rule for text fields', () => {
      const field: AttendanceField = {
        id: 'field-1',
        event_id: 'event-1',
        field_key: 'phone',
        label: 'Phone',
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

      const patternInput = screen.getByLabelText(/Pattern \(Regex\)/i);
      act(() => {
        fireEvent.change(patternInput, { target: { value: '^\\d{10}$' } });
      });

      expect((patternInput as HTMLInputElement).value).toBe('^\\d{10}$');
    });

    it('updates multi-select validation rules', () => {
      const field: AttendanceField = {
        id: 'field-1',
        event_id: 'event-1',
        field_key: 'interests',
        label: 'Interests',
        field_type: 'multi_select',
        is_required: false,
        is_active: true,
        options: [],
        display_order: 1,
        validation_rules: {},
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      render(<AttendanceFieldEditPanel eventId="event-1" field={field} onClose={() => {}} />);

      const minSelectionsInput = screen.getByLabelText(/Minimum Selections/i);
      act(() => {
        fireEvent.change(minSelectionsInput, { target: { value: '2' } });
      });

      expect((minSelectionsInput as HTMLInputElement).value).toBe('2');
    });
  });
});
