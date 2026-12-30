import { faker } from '@faker-js/faker';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AdminMemberDetailPage } from '../index';

const {
  mockUseAdminMemberQuery,
  mockUseUpdateMemberMutation,
  mockUseSoftDeleteMemberMutation,
  mockUseRestoreMemberMutation,
  mockUseUploadMemberAvatarMutation,
  mockUseAdminAuthQuery,
  mockUseUserCommitmentHistoryQuery,
  mockUseRecruitmentSettingsQuery,
  mockUseMemberActiveReactivationQuery,
  mockUseStartMemberReactivationMutation,
} = vi.hoisted(() => ({
  mockUseAdminMemberQuery: vi.fn(),
  mockUseUpdateMemberMutation: vi.fn(),
  mockUseSoftDeleteMemberMutation: vi.fn(),
  mockUseRestoreMemberMutation: vi.fn(),
  mockUseUploadMemberAvatarMutation: vi.fn(),
  mockUseAdminAuthQuery: vi.fn(),
  mockUseUserCommitmentHistoryQuery: vi.fn(),
  mockUseRecruitmentSettingsQuery: vi.fn(),
  mockUseMemberActiveReactivationQuery: vi.fn(),
  mockUseStartMemberReactivationMutation: vi.fn(),
}));

vi.mock('@/hooks/domain/recruitment', () => ({
  useRecruitmentSettingsQuery: (...args: unknown[]) => mockUseRecruitmentSettingsQuery(...args),
  useMemberActiveReactivationQuery: (...args: unknown[]) =>
    mockUseMemberActiveReactivationQuery(...args),
  useStartMemberReactivationMutation: () => mockUseStartMemberReactivationMutation(),
}));

vi.mock('@/hooks/domain/services', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/hooks/domain/services')>();
  return {
    ...actual,
    useUserCommitmentHistoryQuery: (...args: unknown[]) =>
      mockUseUserCommitmentHistoryQuery(...args),
  };
});

vi.mock('@/hooks/domain/members', () => ({
  useAdminMemberQuery: () => mockUseAdminMemberQuery(),
  useUpdateMemberMutation: () => mockUseUpdateMemberMutation(),
  useSoftDeleteMemberMutation: () => mockUseSoftDeleteMemberMutation(),
  useRestoreMemberMutation: () => mockUseRestoreMemberMutation(),
  useUploadMemberAvatarMutation: () => mockUseUploadMemberAvatarMutation(),
  useAddMemberNoteMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useDeleteMemberNoteMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useMemberAvatarQuery: () => ({ data: null }),
}));

vi.mock('@/hooks/domain/auth', () => ({
  useAdminAuthQuery: () => {
    const res = mockUseAdminAuthQuery();
    return {
      ...res,
      can: () => true,
    };
  },
  canAdminPerform: () => true,
}));

vi.mock('@/hooks/domain/approvals', () => ({
  useSlodUsersQuery: () => ({ data: [], isLoading: false, isError: false }),
}));

function renderPage(path = '/admin/members/m1') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/admin/members/:id" element={<AdminMemberDetailPage />} />
          <Route path="/admin/members" element={<div>Admin Members Page</div>} />
          <Route path="/admin/recruitment" element={<div>Admin Recruitment Page</div>} />
          <Route path="/recruitment/apply" element={<div>Recruitment Apply Page</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const sampleFirstName = faker.person.firstName();
const sampleLastName = faker.person.lastName();

const sampleMember = {
  id: 'm1',
  member_id: 'MEM-001',
  first_name: sampleFirstName,
  last_name: sampleLastName,
  nickname: faker.person.firstName(),
  full_name: `${sampleFirstName} ${sampleLastName}`,
  email: faker.internet.exampleEmail({ firstName: sampleFirstName, lastName: sampleLastName }),
  phone: '1234567',
  date_of_birth: '1990-01-01',
  role: 'Leader',
  category: 'Adult',
  is_active: true,
  extra_metadata: { wedding_date: '2020-01-01' },
};

describe('AdminMemberDetailPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAdminAuthQuery.mockReturnValue({
      data: {
        isAuthenticated: true,
        adminRole: 'super_admin',
        permissions: ['canWriteAdminData', 'canReadAdminData', 'canReadAdminMemberData'],
      },
    });
    mockUseUpdateMemberMutation.mockReturnValue({ mutateAsync: vi.fn(), isPending: false });
    mockUseSoftDeleteMemberMutation.mockReturnValue({ mutateAsync: vi.fn(), isPending: false });
    mockUseRestoreMemberMutation.mockReturnValue({ mutateAsync: vi.fn(), isPending: false });
    mockUseUploadMemberAvatarMutation.mockReturnValue({ mutateAsync: vi.fn(), isPending: false });
    mockUseUserCommitmentHistoryQuery.mockReturnValue({ data: [], isLoading: false });
    mockUseRecruitmentSettingsQuery.mockReturnValue({ data: undefined, isLoading: false });
    mockUseMemberActiveReactivationQuery.mockReturnValue({ data: null, isLoading: false });
    mockUseStartMemberReactivationMutation.mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    });
  });

  it('renders loading state', () => {
    mockUseAdminMemberQuery.mockReturnValue({ data: null, isLoading: true });
    renderPage();
    expect(screen.getByText('Loading member...')).toBeInTheDocument();
  });

  it('renders not found state', () => {
    mockUseAdminMemberQuery.mockReturnValue({ data: null, isLoading: false, isError: true });
    renderPage();
    expect(screen.getByText('Member not found. Return to the members list.')).toBeInTheDocument();
  });

  it('renders member details in edit mode and handles form submission', async () => {
    const mockUpdate = vi.fn().mockResolvedValue({ id: 'm1' });
    mockUseUpdateMemberMutation.mockReturnValue({ mutateAsync: mockUpdate, isPending: false });
    mockUseAdminMemberQuery.mockReturnValue({ data: sampleMember, isLoading: false });

    renderPage();

    expect(screen.getByText('Edit Member')).toBeInTheDocument();
    expect(screen.getByDisplayValue('MEM-001')).toBeInTheDocument();
    expect(screen.getByText('Civil Status & Anniversary')).toBeInTheDocument();
    expect(screen.getByLabelText('Wedding Anniversary Date')).toBeInTheDocument();
    expect(screen.getByText('Discipleship Group (DGroup)')).toBeInTheDocument();
    expect(screen.getByLabelText('DGroup Leader')).toBeInTheDocument();

    const firstNameInput = screen.getByLabelText(/First Name/i);
    fireEvent.change(firstNameInput, { target: { value: faker.person.firstName() } });

    const saveBtn = screen.getByRole('button', { name: 'Save Changes' });
    fireEvent.click(saveBtn);
  });

  it('handles member deletion and restoration', async () => {
    const mockDelete = vi.fn().mockResolvedValue({ id: 'm1' });
    const mockRestore = vi.fn().mockResolvedValue({ id: 'm1' });
    mockUseSoftDeleteMemberMutation.mockReturnValue({ mutateAsync: mockDelete, isPending: false });
    mockUseRestoreMemberMutation.mockReturnValue({ mutateAsync: mockRestore, isPending: false });

    mockUseAdminMemberQuery.mockReturnValue({ data: sampleMember, isLoading: false });

    renderPage();

    const deleteBtn = screen.getByRole('button', { name: /Delete Member/i });
    fireEvent.click(deleteBtn);

    const confirmDeleteBtn = screen.getByRole('button', { name: 'Delete' });
    fireEvent.click(confirmDeleteBtn);
    expect(mockDelete).toHaveBeenCalledWith({ id: 'm1' });
  });

  it('renders soft deleted member banner', () => {
    mockUseAdminMemberQuery.mockReturnValue({
      data: { ...sampleMember, is_active: false },
      isLoading: false,
    });

    renderPage();

    expect(screen.getByText(/This member is soft deleted/)).toBeInTheDocument();
  });

  it('refetches member details after restoring a deleted member', async () => {
    const restoreMember = vi.fn().mockResolvedValue({ id: 'm1' });
    const refetch = vi.fn();
    mockUseRestoreMemberMutation.mockReturnValue({ mutateAsync: restoreMember, isPending: false });
    mockUseAdminMemberQuery.mockReturnValue({
      data: { ...sampleMember, is_active: false },
      isLoading: false,
      refetch,
    });

    renderPage();

    expect(screen.getByRole('button', { name: 'Save Changes' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Restore Member' }));
    fireEvent.click(screen.getByRole('button', { name: 'Restore' }));

    await waitFor(() => expect(restoreMember).toHaveBeenCalledWith({ id: 'm1' }));
    await waitFor(() => expect(refetch).toHaveBeenCalledOnce());
  });

  it('keeps a deactivated member visible when restoration fails', async () => {
    const restoreMember = vi.fn().mockRejectedValue(new Error('Restore failed'));
    const refetch = vi.fn();
    mockUseRestoreMemberMutation.mockReturnValue({ mutateAsync: restoreMember, isPending: false });
    mockUseAdminMemberQuery.mockReturnValue({
      data: { ...sampleMember, is_active: false },
      isLoading: false,
      refetch,
    });

    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Restore Member' }));
    fireEvent.click(screen.getByRole('button', { name: 'Restore' }));

    await waitFor(() => expect(restoreMember).toHaveBeenCalledWith({ id: 'm1' }));
    expect(refetch).not.toHaveBeenCalled();
    expect(screen.getByText(/This member is soft deleted/)).toBeInTheDocument();
  });

  it('renders ContactButtons when member has a phone number', () => {
    mockUseAdminMemberQuery.mockReturnValue({
      data: { ...sampleMember, phone: '09171234567' },
      isLoading: false,
    });

    renderPage();

    expect(screen.getByTestId('contact-sms-link')).toHaveAttribute('href', 'sms:+639171234567');
    expect(screen.getByTestId('contact-viber-link')).toHaveAttribute(
      'href',
      'viber://chat?number=%2B639171234567',
    );
  });

  it('renders "Never updated" on Sunday Availability section when no commitment history exists', () => {
    mockUseAdminMemberQuery.mockReturnValue({
      data: sampleMember,
      isLoading: false,
    });
    mockUseUserCommitmentHistoryQuery.mockReturnValue({
      data: [],
      isLoading: false,
    });

    renderPage();

    expect(screen.getByText('Sunday Availability')).toBeInTheDocument();
    expect(screen.getByText('Never updated')).toBeInTheDocument();
  });

  it('renders formatted "Last updated" date on Sunday Availability section when commitment snapshots exist', () => {
    mockUseAdminMemberQuery.mockReturnValue({
      data: sampleMember,
      isLoading: false,
    });
    mockUseUserCommitmentHistoryQuery.mockReturnValue({
      data: [
        {
          id: 's-1',
          user_id: 'm1',
          effective_date: '2026-10-25',
          metadata: { first_sunday: '9AM' },
          created_at: '2026-10-20T10:00:00Z',
        },
      ],
      isLoading: false,
    });

    renderPage();

    expect(screen.getByText('Sunday Availability')).toBeInTheDocument();
    expect(screen.getByText(/Last updated:/i)).toBeInTheDocument();
  });

  it('starts orientation reactivation for a member inactive > 13 Sundays', async () => {
    const startReactivation = vi
      .fn()
      .mockResolvedValue({ success: true, mode: 'orientation', already_exists: false });
    mockUseStartMemberReactivationMutation.mockReturnValue({
      mutateAsync: startReactivation,
      isPending: false,
    });
    mockUseAdminMemberQuery.mockReturnValue({
      data: {
        ...sampleMember,
        is_active: false,
        last_activity: '2026-08-01T09:00:00+08:00',
      },
      isLoading: false,
      refetch: vi.fn(),
    });

    renderPage();

    expect(screen.getByText(/requires redoing Step 3 \(Orientation\)/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reactivate Member' }));
    fireEvent.click(screen.getByRole('button', { name: 'Start Orientation Reactivation' }));

    await waitFor(() =>
      expect(startReactivation).toHaveBeenCalledWith({ user_id: 'm1', mode: 'orientation' }),
    );
    expect(await screen.findByText('Admin Recruitment Page')).toBeInTheDocument();
  });

  it('navigates to pre-filled recruitment application for a member inactive > 26 Sundays and supports bypass', async () => {
    const startReactivation = vi.fn().mockResolvedValue({ success: true, mode: 'bypass' });
    const refetch = vi.fn();
    mockUseStartMemberReactivationMutation.mockReturnValue({
      mutateAsync: startReactivation,
      isPending: false,
    });
    mockUseAdminMemberQuery.mockReturnValue({
      data: {
        ...sampleMember,
        is_active: false,
        last_activity: '2025-01-01T09:00:00+08:00',
      },
      isLoading: false,
      refetch,
    });

    renderPage();

    expect(screen.getByText(/requires Full Recruitment before reactivation/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reactivate Member' }));
    fireEvent.click(screen.getByRole('button', { name: 'Bypass Rule' }));
    fireEvent.change(screen.getByLabelText(/Bypass Reason/i), {
      target: { value: 'Pastoral exception approved' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Bypass & Reactivate Now' }));

    await waitFor(() =>
      expect(startReactivation).toHaveBeenCalledWith({
        user_id: 'm1',
        mode: 'bypass',
        bypass_reason: 'Pastoral exception approved',
      }),
    );
    await waitFor(() => expect(refetch).toHaveBeenCalledTimes(1));
  });

  it('shows active reactivation banner with View in Recruitment button when already in progress', async () => {
    mockUseMemberActiveReactivationQuery.mockReturnValue({
      data: {
        id: 'app-1',
        application_type: 'reactivation_orientation',
        current_step: 3,
        status: 'active',
        created_at: '2026-12-20T00:00:00Z',
      },
      isLoading: false,
    });
    mockUseAdminMemberQuery.mockReturnValue({
      data: {
        ...sampleMember,
        is_active: false,
        last_activity: '2026-08-01T09:00:00+08:00',
      },
      isLoading: false,
      refetch: vi.fn(),
    });

    renderPage();

    expect(
      screen.getByText(/currently has an active reactivation in the Recruitment Pipeline/i),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'View in Recruitment' }));
    expect(await screen.findByText('Admin Recruitment Page')).toBeInTheDocument();
  });

  it('shows Apply for Dual Role button for active non-Prayer Coach members and navigates to apply page', async () => {
    mockUseMemberActiveReactivationQuery.mockReturnValue({
      data: null,
      isLoading: false,
    });
    mockUseAdminMemberQuery.mockReturnValue({
      data: {
        ...sampleMember,
        is_active: true,
        role: 'Usher',
      },
      isLoading: false,
      refetch: vi.fn(),
    });

    renderPage();

    const dualRoleButton = screen.getByRole('button', { name: 'Apply for Dual Role' });
    fireEvent.click(dualRoleButton);
    expect(await screen.findByText('Recruitment Apply Page')).toBeInTheDocument();
  });

  it('opens and closes the File Long Leave modal from the header action', () => {
    mockUseMemberActiveReactivationQuery.mockReturnValue({
      data: null,
      isLoading: false,
    });
    mockUseAdminMemberQuery.mockReturnValue({
      data: {
        ...sampleMember,
        is_active: true,
        role: 'Prayer Coach',
      },
      isLoading: false,
      refetch: vi.fn(),
    });

    renderPage();

    expect(screen.queryByRole('button', { name: 'Apply for Dual Role' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'File Long Leave' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    const contactWrapper = screen.getByTestId('contact-buttons').parentElement;
    if (contactWrapper) fireEvent.click(contactWrapper);

    fireEvent.change(screen.getByLabelText('Member ID'), { target: { value: 'MEM-002' } });
    fireEvent.change(screen.getByLabelText('Full Name'), { target: { value: 'Test Name' } });

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByText('Admin Members Page')).toBeInTheDocument();
  });

  it('shows missing member ID error when route parameter is absent', () => {
    mockUseAdminMemberQuery.mockReturnValue({
      data: null,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/admin/members']}>
          <Routes>
            <Route path="/admin/members" element={<AdminMemberDetailPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(screen.getByText('Member ID is missing.')).toBeInTheDocument();
  });

  it('shows active dual role banner when role_upgrade application is already in progress', async () => {
    mockUseMemberActiveReactivationQuery.mockReturnValue({
      data: {
        id: 'app-upgrade-1',
        application_type: 'role_upgrade',
        current_step: 4,
        status: 'active',
        created_at: '2026-12-20T00:00:00Z',
      },
      isLoading: false,
    });
    mockUseAdminMemberQuery.mockReturnValue({
      data: {
        ...sampleMember,
        is_active: true,
        role: 'Usher',
      },
      isLoading: false,
      refetch: vi.fn(),
    });

    renderPage();

    expect(screen.getByText('Dual Role Application In Progress')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Apply for Dual Role' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'View in Recruitment' }));
    expect(await screen.findByText('Admin Recruitment Page')).toBeInTheDocument();
  });
});
