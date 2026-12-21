import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AdminUserRolesPage } from '../index';

const {
  mockUseAdminRolesQuery,
  mockUseRbacRolesQuery,
  mockUseAuthUsersQuery,
  mockManageAdminRole,
  mockManageRbacRole,
  mockAssignMutateAsync,
  mockUpdateMutateAsync,
  mockRevokeMutateAsync,
  mockToastSuccess,
  mockToastError,
} = vi.hoisted(() => ({
  mockUseAdminRolesQuery: vi.fn(),
  mockUseRbacRolesQuery: vi.fn(),
  mockUseAuthUsersQuery: vi.fn(),
  mockManageAdminRole: vi.fn(),
  mockManageRbacRole: vi.fn(),
  mockAssignMutateAsync: vi.fn(),
  mockUpdateMutateAsync: vi.fn(),
  mockRevokeMutateAsync: vi.fn(),
  mockToastSuccess: vi.fn(),
  mockToastError: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: {
    success: mockToastSuccess,
    error: mockToastError,
  },
}));

vi.mock('@/components/ui/Avatar', () => ({
  Avatar: ({ name }: { name: string }) => <span>{name}</span>,
}));

vi.mock('@/hooks/domain/auth', async () => {
  const actual = await vi.importActual<typeof import('@/hooks/domain/auth')>('@/hooks/domain/auth');
  return {
    ...actual,
    useAdminAuthQuery: () => ({ data: { adminRole: 'super_admin' }, can: () => true }),
    useAdminRolesQuery: () => mockUseAdminRolesQuery(),
    useRbacRolesQuery: () => mockUseRbacRolesQuery(),
    useAuthUsersQuery: (search: string, enabled: boolean) => mockUseAuthUsersQuery(search, enabled),
    useManageAdminRoleMutation: () => ({
      mutateAsync: mockManageAdminRole,
      isPending: false,
    }),
    useManageRbacRoleMutation: () => ({
      mutateAsync: mockManageRbacRole,
      isPending: false,
    }),
  };
});

function renderPage() {
  return render(
    <MemoryRouter>
      <AdminUserRolesPage />
    </MemoryRouter>,
  );
}

const mockAssignments = [
  {
    id: 'admin-row-1',
    auth_user_id: 'user-id-super',
    avatar_object_key: null,
    email: 'superadmin@example.com',
    role: 'super_admin' as const,
    created_at: '2026-01-01T00:00:00Z',
  },
  {
    id: 'admin-row-2',
    auth_user_id: 'user-id-admin',
    avatar_object_key: null,
    email: 'regularadmin@example.com',
    has_member_profile: true,
    role: 'admin' as const,
    created_at: '2026-02-01T00:00:00Z',
  },
  {
    id: 'admin-row-3',
    auth_user_id: 'user-id-slod',
    avatar_object_key: null,
    email: 'sloduser@example.com',
    role: 'slod' as const,
    created_at: '2026-02-02T00:00:00Z',
  },
  {
    id: 'admin-row-4',
    auth_user_id: 'user-id-imt',
    avatar_object_key: null,
    email: 'imtuser@example.com',
    role: 'imt' as const,
    created_at: '2026-02-03T00:00:00Z',
  },
  {
    id: 'admin-row-vmt',
    auth_user_id: 'user-id-vmt',
    avatar_object_key: null,
    email: 'vmtuser@example.com',
    role: 'vmt' as const,
    created_at: '2026-02-03T12:00:00Z',
  },
  {
    id: 'admin-row-5',
    auth_user_id: 'user-id-kiosk',
    avatar_object_key: null,
    email: 'kioskuser@example.com',
    role: 'kiosk' as const,
    created_at: '2026-02-04T00:00:00Z',
  },
];

describe('AdminUserRolesPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAdminRolesQuery.mockReturnValue({
      data: mockAssignments,
      isLoading: false,
      error: null,
    });
    mockUseRbacRolesQuery.mockReturnValue({
      data: [
        {
          key: 'super_admin',
          label: 'Super Admin',
          description: 'Protected super admin role',
          is_system: true,
          is_assignable: false,
          permissions: ['canManageAdminRoles', 'canWriteAdminData'],
          assigned_user_count: 1,
          created_at: '2026-01-01T00:00:00Z',
          updated_at: '2026-01-01T00:00:00Z',
        },
        {
          key: 'admin',
          label: 'Admin',
          description: 'Full admin access',
          is_system: true,
          is_assignable: true,
          permissions: ['canWriteAdminData', 'canReadAdminData'],
          assigned_user_count: 1,
          created_at: '2026-01-01T00:00:00Z',
          updated_at: '2026-01-01T00:00:00Z',
        },
        {
          key: 'slod',
          label: 'SLOD',
          description: 'Service Leader of the Day',
          is_system: true,
          is_assignable: true,
          permissions: ['canReadAdminData'],
          assigned_user_count: 1,
          created_at: '2026-01-01T00:00:00Z',
          updated_at: '2026-01-01T00:00:00Z',
        },
        {
          key: 'vmt',
          label: 'VMT',
          description: 'Volunteer Management Team',
          is_system: true,
          is_assignable: true,
          permissions: ['canReviewRecruitment'],
          assigned_user_count: 1,
          created_at: '2026-01-01T00:00:00Z',
          updated_at: '2026-01-01T00:00:00Z',
        },
        {
          key: 'imt',
          label: 'IMT',
          description: 'Information Management Team',
          is_system: true,
          is_assignable: true,
          permissions: ['canReadAdminMemberData'],
          assigned_user_count: 1,
          created_at: '2026-01-01T00:00:00Z',
          updated_at: '2026-01-01T00:00:00Z',
        },
        {
          key: 'kiosk',
          label: 'Kiosk',
          description: 'Check-in operator',
          is_system: true,
          is_assignable: true,
          permissions: ['canAccessAttendanceCheckIn'],
          assigned_user_count: 1,
          created_at: '2026-01-01T00:00:00Z',
          updated_at: '2026-01-01T00:00:00Z',
        },
        {
          key: 'event_lead',
          label: 'Event Lead',
          description: 'Custom event role',
          is_system: false,
          is_assignable: true,
          permissions: ['canReadAdminData', 'canAccessAttendanceCheckIn'],
          assigned_user_count: 0,
          created_at: '2026-12-20T00:00:00Z',
          updated_at: '2026-12-20T00:00:00Z',
        },
      ],
      isLoading: false,
      error: null,
    });
    mockManageRbacRole.mockResolvedValue({ success: true });
    mockUseAuthUsersQuery.mockReturnValue({
      data: [
        {
          id: 'user-id-new',
          name: 'New User',
          email: 'newuser@example.com',
          avatar_object_key: null,
          has_member_profile: true,
          created_at: '2026-03-01T00:00:00Z',
          last_sign_in_at: null,
        },
      ],
      isLoading: false,
    });
    mockAssignMutateAsync.mockResolvedValue({});
    mockUpdateMutateAsync.mockResolvedValue({});
    mockRevokeMutateAsync.mockResolvedValue({});
    mockManageAdminRole.mockImplementation((variables: { action: string }) => {
      if (variables.action === 'assign') return mockAssignMutateAsync(variables);
      if (variables.action === 'update') return mockUpdateMutateAsync(variables);
      return mockRevokeMutateAsync(variables);
    });
  });

  it('renders loading state', () => {
    mockUseAdminRolesQuery.mockReturnValue({
      data: null,
      isLoading: true,
      error: null,
    });

    renderPage();

    expect(screen.getByText('Loading assigned roles...')).toBeInTheDocument();
  });

  it('renders error state when query fails', () => {
    mockUseAdminRolesQuery.mockReturnValue({
      data: null,
      isLoading: false,
      error: new Error('Database error'),
    });

    renderPage();

    expect(
      screen.getByText('Failed to load assigned user roles: Database error'),
    ).toBeInTheDocument();
  });

  it('renders empty state when no roles exist', () => {
    mockUseAdminRolesQuery.mockReturnValue({
      data: [],
      isLoading: false,
      error: null,
    });

    renderPage();

    expect(screen.getByText('No roles assigned')).toBeInTheDocument();
  });

  it('renders assigned roles list with all badge types and super_admin protected', () => {
    renderPage();

    expect(screen.getByRole('heading', { name: 'User Roles', level: 1 })).toBeInTheDocument();
    expect(screen.getByText('superadmin@example.com')).toBeInTheDocument();
    expect(screen.getByText('regularadmin@example.com')).toBeInTheDocument();
    expect(screen.getByText('sloduser@example.com')).toBeInTheDocument();
    expect(screen.getByText('imtuser@example.com')).toBeInTheDocument();
    expect(screen.getByText('vmtuser@example.com')).toBeInTheDocument();
    expect(screen.getByText('kioskuser@example.com')).toBeInTheDocument();

    expect(screen.getByText('Protected')).toBeInTheDocument();

    // verify the member profile badge is rendered
    expect(screen.getAllByLabelText('Verified Member Profile')).toHaveLength(1);
  });

  it('opens assign dialog and assigns a role to a user', async () => {
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Assign Role to User' }));

    expect(screen.getByRole('button', { name: 'Assign Role' })).toBeInTheDocument();

    const searchInput = screen.getByPlaceholderText('Search by email...');
    fireEvent.change(searchInput, { target: { value: 'new' } });

    // Check that we can filter using the dropdown
    // The FormSelectField renders a button trigger with aria-haspopup="listbox" whose text matches the selected label.
    // By default it shows "All Profiles".
    const buttons = screen.getAllByRole('button');
    const allProfilesButton = buttons.find(
      (b) =>
        b.getAttribute('aria-haspopup') === 'listbox' && b.textContent?.includes('All Profiles'),
    );
    if (allProfilesButton) fireEvent.click(allProfilesButton);
    fireEvent.click(screen.getByRole('option', { name: 'Unverified Only' }));

    // The user has a member profile, so they should NOT be visible when "Unverified Only" is selected
    expect(screen.queryByText('newuser@example.com')).not.toBeInTheDocument();

    // Now switch back to all
    const updatedButtons = screen.getAllByRole('button');
    const unverifiedButton = updatedButtons.find(
      (b) =>
        b.getAttribute('aria-haspopup') === 'listbox' && b.textContent?.includes('Unverified Only'),
    );
    if (unverifiedButton) fireEvent.click(unverifiedButton);
    fireEvent.click(screen.getByRole('option', { name: 'All Profiles' }));

    // User should be visible again
    expect(screen.getByText('newuser@example.com')).toBeInTheDocument();

    fireEvent.click(screen.getByText('newuser@example.com'));

    // Check that verified badge appears in the main table + dialog search list + summary (3 total)
    expect(screen.getAllByLabelText('Verified Member Profile')).toHaveLength(3);

    fireEvent.click(screen.getByRole('button', { name: 'Assign Role' }));

    await waitFor(() => {
      expect(mockAssignMutateAsync).toHaveBeenCalledWith({
        action: 'assign',
        auth_user_id: 'user-id-new',
        role: 'admin',
      });
    });

    expect(mockToastSuccess).toHaveBeenCalledWith('Role "admin" assigned to newuser@example.com.');
  });

  it('assigns the VMT role to a user', async () => {
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Assign Role to User' }));
    fireEvent.click(screen.getByText('newuser@example.com'));
    fireEvent.click(screen.getByRole('button', { name: 'Admin' }));
    fireEvent.click(screen.getByRole('option', { name: 'VMT' }));
    fireEvent.click(screen.getByRole('button', { name: 'Assign Role' }));

    await waitFor(() => {
      expect(mockAssignMutateAsync).toHaveBeenCalledWith({
        action: 'assign',
        auth_user_id: 'user-id-new',
        role: 'vmt',
      });
    });
  });

  it('handles assign error gracefully', async () => {
    mockAssignMutateAsync.mockRejectedValueOnce(new Error('Assign error'));

    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Assign Role to User' }));
    fireEvent.click(screen.getByText('newuser@example.com'));
    fireEvent.click(screen.getByRole('button', { name: 'Assign Role' }));

    await waitFor(() => {
      expect(mockToastError).toHaveBeenCalledWith('Assign error');
    });
  });

  it('opens edit dialog and updates an existing role', async () => {
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Edit role for regularadmin@example.com' }));

    expect(screen.getByText('Edit Assigned Role')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Admin' }));
    fireEvent.click(screen.getByRole('option', { name: 'SLOD' }));

    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));

    await waitFor(() => {
      expect(mockUpdateMutateAsync).toHaveBeenCalledWith({
        action: 'update',
        admin_id: 'admin-row-2',
        role: 'slod',
      });
    });

    expect(mockToastSuccess).toHaveBeenCalledWith(
      'Role for regularadmin@example.com updated to "slod".',
    );
  });

  it('updates an assigned user to the VMT role', async () => {
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Edit role for regularadmin@example.com' }));
    fireEvent.click(screen.getByRole('button', { name: 'Admin' }));
    fireEvent.click(screen.getByRole('option', { name: 'VMT' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));

    await waitFor(() => {
      expect(mockUpdateMutateAsync).toHaveBeenCalledWith({
        action: 'update',
        admin_id: 'admin-row-2',
        role: 'vmt',
      });
    });
  });

  it('handles update error gracefully', async () => {
    mockUpdateMutateAsync.mockRejectedValueOnce(new Error('Update error'));

    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Edit role for regularadmin@example.com' }));
    fireEvent.click(screen.getByRole('button', { name: 'Admin' }));
    fireEvent.click(screen.getByRole('option', { name: 'SLOD' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));

    await waitFor(() => {
      expect(mockToastError).toHaveBeenCalledWith('Update error');
    });
  });

  it('opens confirm dialog and revokes a role', async () => {
    renderPage();

    fireEvent.click(
      screen.getByRole('button', { name: 'Revoke role for regularadmin@example.com' }),
    );

    expect(screen.getByText('Revoke User Role')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Revoke Role' }));

    await waitFor(() => {
      expect(mockRevokeMutateAsync).toHaveBeenCalledWith({
        action: 'revoke',
        admin_id: 'admin-row-2',
      });
    });

    expect(mockToastSuccess).toHaveBeenCalledWith(
      'Role for regularadmin@example.com has been revoked.',
    );
  });

  it('handles revoke error gracefully', async () => {
    mockRevokeMutateAsync.mockRejectedValueOnce(new Error('Revoke error'));

    renderPage();

    fireEvent.click(
      screen.getByRole('button', { name: 'Revoke role for regularadmin@example.com' }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Revoke Role' }));

    await waitFor(() => {
      expect(mockToastError).toHaveBeenCalledWith('Revoke error');
    });
  });

  it('switches to Roles & Permissions tab and creates a custom role', async () => {
    renderPage();

    fireEvent.click(screen.getByRole('tab', { name: 'Roles & Permissions' }));

    expect(screen.getByText('Event Lead')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create Role' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Create Role' }));

    fireEvent.change(screen.getByLabelText(/Role Name/i), {
      target: { value: 'Worship Coordinator' },
    });
    expect(screen.getByLabelText(/Role Key/i)).toHaveValue('worship_coordinator');

    fireEvent.click(screen.getByLabelText(/View Admin Workspace/i));

    const createButtons = screen.getAllByRole('button', { name: 'Create Role' });
    fireEvent.click(createButtons[createButtons.length - 1]);

    await waitFor(() => {
      expect(mockManageRbacRole).toHaveBeenCalledWith({
        action: 'create',
        key: 'worship_coordinator',
        label: 'Worship Coordinator',
        description: '',
        permissions: ['canReadAdminData'],
      });
    });
  });

  it('deletes an unassigned custom role from Roles & Permissions tab', async () => {
    renderPage();

    fireEvent.click(screen.getByRole('tab', { name: 'Roles & Permissions' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete role Event Lead' }));

    expect(screen.getByText('Delete Custom Role')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Delete Role' }));

    await waitFor(() => {
      expect(mockManageRbacRole).toHaveBeenCalledWith({
        action: 'delete',
        key: 'event_lead',
      });
    });
  });
});
