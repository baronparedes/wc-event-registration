import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AdminForm, FormField } from '@/lib/domain/forms';
import { AdminFormPreviewPage } from '@/pages/admin/forms/[id]/preview';

const { mockUseParams, mockUseAdminAuthQuery, mockUseAdminFormQuery, mockUseFormFieldsQuery } =
  vi.hoisted(() => ({
    mockUseParams: vi.fn(),
    mockUseAdminAuthQuery: vi.fn(),
    mockUseAdminFormQuery: vi.fn(),
    mockUseFormFieldsQuery: vi.fn(),
  }));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useParams: () => mockUseParams(),
  };
});

vi.mock('@/hooks/domain/auth', () => ({
  useAdminAuthQuery: () => mockUseAdminAuthQuery(),
}));

vi.mock('@/hooks/domain/forms', () => ({
  useAdminFormQuery: (...args: unknown[]) => mockUseAdminFormQuery(...args),
  useFormFieldsQuery: (...args: unknown[]) => mockUseFormFieldsQuery(...args),
}));

vi.mock('@/pages/admin/forms/components', () => ({
  FormNavigationLinks: () => <nav data-testid="form-nav-links">Form Nav</nav>,
}));

const draftForm: AdminForm = {
  id: 'form-1',
  slug: 'draft-feedback',
  title: 'Draft Feedback Form',
  description: 'Help us improve.',
  status: 'draft',
  duplicate_policy: 'allow_multiple',
  audience: 'members_and_public',
  metadata: {},
  created_by_admin_id: 'admin-1',
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

const formFields: FormField[] = [
  {
    id: 'ff-1',
    form_id: 'form-1',
    field_key: 'member_note',
    label: 'Member Note',
    field_type: 'text',
    field_applicability: 'member_only',
    is_required: true,
    is_active: true,
    placeholder: null,
    help_text: null,
    options: [],
    validation_rules: {},
    display_order: 1,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
  {
    id: 'ff-2',
    form_id: 'form-1',
    field_key: 'guest_org',
    label: 'Guest Organization',
    field_type: 'text',
    field_applicability: 'public_only',
    is_required: true,
    is_active: true,
    placeholder: null,
    help_text: null,
    options: [],
    validation_rules: {},
    display_order: 2,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
  {
    id: 'ff-3',
    form_id: 'form-1',
    field_key: 'inactive_field',
    label: 'Archived Question',
    field_type: 'text',
    field_applicability: 'all',
    is_required: false,
    is_active: false,
    placeholder: null,
    help_text: null,
    options: [],
    validation_rules: {},
    display_order: 3,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
];

describe('AdminFormPreviewPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseParams.mockReturnValue({ id: 'form-1' });
    mockUseAdminAuthQuery.mockReturnValue({
      can: (permission: string) =>
        permission === 'canReadAdminData' || permission === 'canWriteAdminData',
    });
    mockUseAdminFormQuery.mockReturnValue({
      data: draftForm,
      isLoading: false,
      isError: false,
    });
    mockUseFormFieldsQuery.mockReturnValue({
      data: formFields,
      isLoading: false,
    });
  });

  it('renders draft status preview notice and filters fields by respondent audience', async () => {
    render(
      <MemoryRouter>
        <AdminFormPreviewPage />
      </MemoryRouter>,
    );

    expect(screen.getByText(/Preview Mode — No form data will be saved/i)).toBeInTheDocument();
    expect(screen.getByText(/Status: Draft/i)).toBeInTheDocument();

    // Default mode is Members
    expect(screen.getByLabelText(/Member Note/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/Guest Organization/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Archived Question/i)).not.toBeInTheDocument();

    // Switch to Guests / Public
    fireEvent.click(screen.getByRole('button', { name: /Guests \/ Public/i }));

    expect(screen.queryByLabelText(/Member Note/i)).not.toBeInTheDocument();
    expect(screen.getByLabelText(/Guest Organization/i)).toBeInTheDocument();

    // Fill guest field and validate
    fireEvent.change(screen.getByLabelText(/Guest Organization/i), {
      target: { value: 'CCF Main' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Test Submit & Validate' }));

    await waitFor(() => {
      expect(screen.getByText('Validation Passed (Preview Only — Not Saved)')).toBeInTheDocument();
    });
    expect(screen.getByText('CCF Main')).toBeInTheDocument();
  });

  it('hides edit action buttons for read-only admins', () => {
    mockUseAdminAuthQuery.mockReturnValue({
      can: (permission: string) => permission === 'canReadAdminData',
    });

    render(
      <MemoryRouter>
        <AdminFormPreviewPage />
      </MemoryRouter>,
    );

    expect(screen.queryByRole('link', { name: /Manage Fields/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Edit Form/i })).not.toBeInTheDocument();
  });

  it('shows appropriate notices for archived, published open, upcoming, closed, and not-found forms', () => {
    mockUseAdminFormQuery.mockReturnValue({
      data: { ...draftForm, status: 'archived', audience: 'members' },
      isLoading: false,
      isError: false,
    });

    const { rerender } = render(
      <MemoryRouter>
        <AdminFormPreviewPage />
      </MemoryRouter>,
    );
    expect(screen.getByText(/Status: Archived/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Guests \/ Public/i })).not.toBeInTheDocument();

    mockUseAdminFormQuery.mockReturnValue({
      data: { ...draftForm, status: 'published', audience: 'public' },
      isLoading: false,
      isError: false,
    });
    rerender(
      <MemoryRouter>
        <AdminFormPreviewPage />
      </MemoryRouter>,
    );
    expect(screen.getByText(/Status: Published & Open/i)).toBeInTheDocument();
    expect(screen.getByText('Public Only')).toBeInTheDocument();

    mockUseAdminFormQuery.mockReturnValue({
      data: {
        ...draftForm,
        status: 'published',
        submission_opens_at: '2099-01-01T00:00:00Z',
      },
      isLoading: false,
      isError: false,
    });
    rerender(
      <MemoryRouter>
        <AdminFormPreviewPage />
      </MemoryRouter>,
    );
    expect(screen.getByText(/Status: Published \(Upcoming\)/i)).toBeInTheDocument();

    mockUseAdminFormQuery.mockReturnValue({
      data: {
        ...draftForm,
        status: 'published',
        submission_closes_at: '2020-01-01T00:00:00Z',
      },
      isLoading: false,
      isError: false,
    });
    rerender(
      <MemoryRouter>
        <AdminFormPreviewPage />
      </MemoryRouter>,
    );
    expect(screen.getByText(/Status: Published \(Closed\)/i)).toBeInTheDocument();

    mockUseAdminFormQuery.mockReturnValue({
      data: null,
      isLoading: false,
      isError: true,
    });
    rerender(
      <MemoryRouter>
        <AdminFormPreviewPage />
      </MemoryRouter>,
    );
    expect(screen.getByText(/Form not found/i)).toBeInTheDocument();
  });
});
