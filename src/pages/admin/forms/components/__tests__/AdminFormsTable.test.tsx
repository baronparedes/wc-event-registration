import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import type { AdminForm } from '@/lib/domain/forms';

import { AdminFormsTable } from '../AdminFormsTable';

const mockForm: AdminForm = {
  id: 'form-123',
  title: 'Test Form',
  slug: 'test-form',
  description: 'Test description',
  status: 'published',
  duplicate_policy: 'block',
  audience: 'members',
  metadata: {},
  created_at: '2026-09-10T12:00:00Z',
  updated_at: '2026-09-10T12:00:00Z',
  created_by_admin_id: 'user-1',
};

function renderComponent(props: Partial<React.ComponentProps<typeof AdminFormsTable>> = {}) {
  const defaultProps = {
    forms: [mockForm],
    canWrite: true,
    canRead: true,
    onFormSelect: vi.fn(),
  };

  return render(
    <MemoryRouter>
      <AdminFormsTable {...defaultProps} {...props} />
    </MemoryRouter>,
  );
}

describe('AdminFormsTable', () => {
  it('renders form details correctly', () => {
    renderComponent();

    expect(screen.getByText('Test Form')).toBeInTheDocument();
    expect(screen.getByText('test-form')).toBeInTheDocument();
    expect(screen.getByText('members')).toBeInTheDocument();
    expect(screen.getByText('Published')).toBeInTheDocument(); // FormStatusBadge
  });

  it('calls onFormSelect when a row is clicked and canWrite is true', () => {
    const onFormSelect = vi.fn();
    renderComponent({ onFormSelect, canWrite: true });

    // The row contains the title, click it
    const rowContent = screen.getByText('Test Form');
    fireEvent.click(rowContent);

    expect(onFormSelect).toHaveBeenCalledWith('form-123');
  });

  it('does not call onFormSelect when row is clicked if canWrite is false', () => {
    const onFormSelect = vi.fn();
    renderComponent({ onFormSelect, canWrite: false });

    const rowContent = screen.getByText('Test Form');
    fireEvent.click(rowContent);

    expect(onFormSelect).not.toHaveBeenCalled();
  });

  it('renders action links based on permissions', () => {
    const { rerender } = renderComponent({ canWrite: true, canRead: true });

    expect(screen.getByRole('link', { name: `Edit ${mockForm.title}` })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: `Fields for ${mockForm.title}` })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: `Preview ${mockForm.title}` })).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: `Submissions for ${mockForm.title}` }),
    ).toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <AdminFormsTable
          forms={[mockForm]}
          canWrite={false}
          canRead={false}
          onFormSelect={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(screen.queryByRole('link', { name: `Edit ${mockForm.title}` })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: `Fields for ${mockForm.title}` }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: `Preview ${mockForm.title}` }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: `Submissions for ${mockForm.title}` }),
    ).not.toBeInTheDocument();
  });

  it('stops event propagation when clicking actions cell', () => {
    const onFormSelect = vi.fn();
    renderComponent({ onFormSelect, canWrite: true, canRead: true });

    const submissionsLink = screen.getByRole('link', { name: `Submissions for ${mockForm.title}` });
    const actionCell = submissionsLink.closest('td');
    expect(actionCell).not.toBeNull();

    fireEvent.click(actionCell!);
    expect(onFormSelect).not.toHaveBeenCalled();
  });

  it('renders submission window summaries for all window configurations', () => {
    renderComponent({
      forms: [
        { ...mockForm, id: 'f-always', title: 'Always Open Form' },
        {
          ...mockForm,
          id: 'f-both',
          title: 'Bounded Form',
          submission_opens_at: '2026-12-01T00:00:00Z',
          submission_closes_at: '2026-12-10T00:00:00Z',
        },
        {
          ...mockForm,
          id: 'f-opens',
          title: 'Opens Only Form',
          submission_opens_at: '2026-12-05T00:00:00Z',
          submission_closes_at: null,
        },
        {
          ...mockForm,
          id: 'f-closes',
          title: 'Closes Only Form',
          submission_opens_at: null,
          submission_closes_at: '2026-12-15T00:00:00Z',
        },
      ],
    });

    expect(screen.getByText('Always open')).toBeInTheDocument();
    expect(screen.getByText(/Dec 1, 2026 – Dec 10, 2026/)).toBeInTheDocument();
    expect(screen.getByText(/Opens Dec 5, 2026/)).toBeInTheDocument();
    expect(screen.getByText(/Closes Dec 15, 2026/)).toBeInTheDocument();
  });
});
