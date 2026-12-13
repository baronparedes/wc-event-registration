import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { makeAdminMember } from '@/__tests__/factories';
import type { MemberFormSubmissionItem } from '@/lib/domain/forms';

import { AdminMemberFormSubmissionsPage } from '../index';

const { mockUseAdminMemberQuery, mockUseMemberFormSubmissionsQuery, mockCan } = vi.hoisted(() => ({
  mockUseAdminMemberQuery: vi.fn(),
  mockUseMemberFormSubmissionsQuery: vi.fn(),
  mockCan: vi.fn(),
}));

vi.mock('@/hooks/domain/auth', () => ({
  useAdminAuthQuery: () => ({
    can: (permission: string) => mockCan(permission),
  }),
}));

vi.mock('@/hooks/domain/members', async () => {
  const actual =
    await vi.importActual<typeof import('@/hooks/domain/members')>('@/hooks/domain/members');
  return {
    ...actual,
    useAdminMemberQuery: (...args: unknown[]) => mockUseAdminMemberQuery(...args),
    useMemberAvatarQuery: () => ({ data: null }),
  };
});

vi.mock('@/hooks/domain/forms', () => ({
  useMemberFormSubmissionsQuery: (...args: unknown[]) => mockUseMemberFormSubmissionsQuery(...args),
}));

const member = makeAdminMember({ id: 'user-123', member_id: 'WC-042' });

const sampleSubmission: MemberFormSubmissionItem = {
  submission_id: 'sub-1',
  form_id: 'form-99',
  form_title: 'Ministry Commitment Form',
  form_slug: 'ministry-commitment-form',
  form_description: 'Annual commitment form',
  status: 'approved',
  submitted_at: '2026-10-24T10:00:00Z',
  updated_at: '2026-10-24T10:00:00Z',
  answers: [
    {
      id: 'ans-1',
      form_field_id: 'field-1',
      field_key: 'service_slot',
      label: 'Preferred Service',
      field_type: 'text',
      answer_text: '9:00 AM',
      answer_number: null,
    },
  ],
  approval_requests: [],
};

function renderPage(initialPath = `/admin/members/${member.id}/form-submissions`) {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route
          path="/admin/members/:id/form-submissions"
          element={<AdminMemberFormSubmissionsPage />}
        />
        <Route
          path="/admin/members/form-submissions-missing-id"
          element={<AdminMemberFormSubmissionsPage />}
        />
        <Route
          path="/admin/forms/:id/submissions"
          element={<div data-testid="manage-form-submissions-page">Form Submissions Admin</div>}
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe('AdminMemberFormSubmissionsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCan.mockReturnValue(true);
    mockUseAdminMemberQuery.mockReturnValue({ data: member, isLoading: false, isError: false });
    mockUseMemberFormSubmissionsQuery.mockReturnValue({
      data: [sampleSubmission],
      isLoading: false,
      isError: false,
    });
  });

  it('shows missing id state when id param is absent', () => {
    renderPage('/admin/members/form-submissions-missing-id');
    expect(screen.getByText('Member ID is missing.')).toBeInTheDocument();
  });

  it('shows loading state while member query is in flight', () => {
    mockUseAdminMemberQuery.mockReturnValue({ data: null, isLoading: true, isError: false });
    renderPage();
    expect(screen.getByText('Loading member...')).toBeInTheDocument();
  });

  it('shows not found state on member query error', () => {
    mockUseAdminMemberQuery.mockReturnValue({ data: null, isLoading: false, isError: true });
    renderPage();
    expect(screen.getByText(/Member not found/i)).toBeInTheDocument();
  });

  it('renders breadcrumbs, navigation links, member overview, and form submissions in admin view', () => {
    renderPage();

    expect(screen.getByRole('heading', { name: 'Form Submissions' })).toBeInTheDocument();
    expect(screen.getByText("Member's submitted forms and review status.")).toBeInTheDocument();

    expect(screen.getByRole('link', { name: 'Members' })).toHaveAttribute('href', '/admin/members');
    expect(screen.getByRole('link', { name: member.full_name })).toHaveAttribute(
      'href',
      `/admin/members/${member.id}`,
    );

    expect(screen.getByRole('link', { name: 'Member Profile' })).toHaveAttribute(
      'href',
      `/admin/members/${member.id}`,
    );
    expect(screen.getByRole('link', { name: 'Service Attendance' })).toHaveAttribute(
      'href',
      `/admin/members/${member.id}/service-attendance`,
    );
    expect(screen.getByRole('link', { name: 'Event History' })).toHaveAttribute(
      'href',
      `/admin/members/${member.id}/event-history`,
    );
    expect(screen.getByRole('link', { name: 'Form Submissions' })).toHaveAttribute(
      'href',
      `/admin/members/${member.id}/form-submissions`,
    );

    expect(screen.getByText('WC-042')).toBeInTheDocument();
    expect(
      screen.getByText('All forms this member has submitted and their review status.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Ministry Commitment Form')).toBeInTheDocument();
  });

  it('navigates to the form submissions management page from the details modal', () => {
    renderPage();

    fireEvent.click(
      screen.getByRole('button', { name: /View Ministry Commitment Form submission details/i }),
    );

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Manage Submissions/i }));

    expect(screen.getByTestId('manage-form-submissions-page')).toBeInTheDocument();
  });
});
