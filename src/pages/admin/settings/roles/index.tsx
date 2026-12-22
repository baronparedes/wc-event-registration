import { useState } from 'react';

import { Edit2, LockKeyhole, Plus, Shield, ShieldCheck, Trash2, UserPlus } from 'lucide-react';
import { toast } from 'sonner';

import { AdminBaseNavigation, AdminPageShell } from '@/components/layout';
import {
  AlertBanner,
  Badge,
  Button,
  ConfirmDialog,
  ListTable,
  ListTableBody,
  ListTableCell,
  ListTableHead,
  ListTableHeaderCell,
  ListTableHeaderRow,
  ListTableRow,
  Tabs,
  TabsList,
  TabsTrigger,
} from '@/components/ui';
import { ActionButton } from '@/components/ui/ActionLink';
import { Avatar } from '@/components/ui/Avatar';
import { ROUTE_PATHS } from '@/config/constants';
import {
  type AdminRole,
  type AdminRoleAssignment,
  type RbacRoleItem,
  useAdminRolesQuery,
  useManageAdminRoleMutation,
  useManageRbacRoleMutation,
  useRbacRolesQuery,
} from '@/hooks/domain/auth';
import { useIsMobileViewport } from '@/hooks/utils/useIsMobileViewport';

import { AssignRoleDialog } from './components/AssignRoleDialog';
import { EditRoleDialog } from './components/EditRoleDialog';
import { MobileRoleCard } from './components/MobileRoleCard';
import { RbacRolesTabContent } from './components/RbacRolesTabContent';
import { RoleFormDialog } from './components/RoleFormDialog';

function getRoleBadgeVariant(role: AdminRole): 'secondary' | 'default' | 'outline' {
  switch (role) {
    case 'super_admin':
      return 'secondary';
    case 'admin':
      return 'default';
    case 'slod':
      return 'outline';
    case 'imt':
      return 'default';
    case 'kiosk':
      return 'outline';
    default:
      return 'outline';
  }
}

export function AdminUserRolesPage() {
  const { data: assignments, isLoading, error } = useAdminRolesQuery();
  const {
    data: rbacRoles,
    isLoading: isLoadingRbacRoles,
    error: rbacRolesError,
  } = useRbacRolesQuery();
  const roleMutation = useManageAdminRoleMutation();
  const rbacRoleMutation = useManageRbacRoleMutation();
  const isMobileViewport = useIsMobileViewport();

  const [activeTab, setActiveTab] = useState<'assignments' | 'roles'>('assignments');
  const [isAssignDialogOpen, setIsAssignDialogOpen] = useState(false);
  const [editingAssignment, setEditingAssignment] = useState<AdminRoleAssignment | null>(null);
  const [revokingAssignment, setRevokingAssignment] = useState<AdminRoleAssignment | null>(null);
  const [isRoleFormOpen, setIsRoleFormOpen] = useState(false);
  const [editingRbacRole, setEditingRbacRole] = useState<RbacRoleItem | null>(null);
  const [deletingRbacRole, setDeletingRbacRole] = useState<RbacRoleItem | null>(null);

  const assignedAuthUserIds = new Set(assignments?.map((a) => a.auth_user_id) ?? []);
  const assignableRoles = (rbacRoles ?? []).filter((r) => r.is_assignable);

  async function handleRevoke() {
    if (!revokingAssignment) return;

    try {
      await roleMutation.mutateAsync({ action: 'revoke', admin_id: revokingAssignment.id });
      toast.success(`Role for ${revokingAssignment.email} has been revoked.`);
      setRevokingAssignment(null);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to revoke role.';
      toast.error(message);
    }
  }

  async function handleDeleteRbacRole() {
    if (!deletingRbacRole) return;

    try {
      await rbacRoleMutation.mutateAsync({ action: 'delete', key: deletingRbacRole.key });
      toast.success(`Role "${deletingRbacRole.label}" has been deleted.`);
      setDeletingRbacRole(null);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to delete role.';
      toast.error(message);
    }
  }

  function handleOpenCreateRole() {
    setEditingRbacRole(null);
    setIsRoleFormOpen(true);
  }

  function handleOpenEditRole(role: RbacRoleItem) {
    setEditingRbacRole(role);
    setIsRoleFormOpen(true);
  }

  const renderRolesContent = () => {
    if (error) {
      return (
        <AlertBanner
          variant="error"
          description={`Failed to load assigned user roles: ${error.message}`}
        />
      );
    }

    if (!assignments || assignments.length === 0) {
      return (
        <div className="rounded-2xl border border-border bg-surface p-8 text-center space-y-3">
          <Shield className="mx-auto h-10 w-10 text-muted" aria-hidden="true" />
          <h3 className="font-heading text-lg font-semibold text-text">No roles assigned</h3>
          <p className="text-sm text-muted">
            Click &quot;Assign Role to User&quot; to assign a role to a user.
          </p>
          <Button
            type="button"
            variant="primaryOutline"
            size="sm"
            onClick={() => setIsAssignDialogOpen(true)}
          >
            Assign Role to User
          </Button>
        </div>
      );
    }

    return (
      <div className={isMobileViewport ? '' : 'rounded-2xl border border-border bg-surface'}>
        {isMobileViewport ? (
          <div className="space-y-3 pb-3">
            {assignments.map((assignment) => (
              <MobileRoleCard
                key={assignment.id}
                assignment={assignment}
                onEdit={setEditingAssignment}
                onRevoke={setRevokingAssignment}
              />
            ))}
          </div>
        ) : (
          <ListTable>
            <ListTableHead>
              <ListTableHeaderRow>
                <ListTableHeaderCell>Name</ListTableHeaderCell>
                <ListTableHeaderCell>User Email & ID</ListTableHeaderCell>
                <ListTableHeaderCell>Assigned Role</ListTableHeaderCell>
                <ListTableHeaderCell>Assigned Date</ListTableHeaderCell>
                <ListTableHeaderCell className="text-right">Actions</ListTableHeaderCell>
              </ListTableHeaderRow>
            </ListTableHead>
            <ListTableBody>
              {assignments.map((assignment) => {
                const isSuperAdmin = assignment.role === 'super_admin';
                const formattedDate = new Date(assignment.created_at).toLocaleDateString(
                  undefined,
                  {
                    year: 'numeric',
                    month: 'short',
                    day: 'numeric',
                  },
                );

                return (
                  <ListTableRow key={assignment.id}>
                    <ListTableCell>
                      <div className="flex items-center gap-2">
                        <Avatar
                          name={assignment.name}
                          avatarObjectKey={assignment.avatar_object_key}
                          size="sm"
                          className="h-8 w-8 text-xs"
                        />
                        <span className="font-medium text-text">{assignment.name}</span>
                      </div>
                    </ListTableCell>
                    <ListTableCell>
                      <div className="min-w-0">
                        <p className="flex items-center gap-1.5 truncate font-medium text-text">
                          {assignment.email}
                          {assignment.has_member_profile && (
                            <span title="Verified Member Profile">
                              <ShieldCheck
                                className="h-4 w-4 text-primary shrink-0"
                                aria-label="Verified Member Profile"
                              />
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-muted font-mono">{assignment.auth_user_id}</p>
                      </div>
                    </ListTableCell>
                    <ListTableCell>
                      <Badge variant={getRoleBadgeVariant(assignment.role)}>
                        <span className="uppercase tracking-wider font-semibold">
                          {assignment.role}
                        </span>
                      </Badge>
                    </ListTableCell>
                    <ListTableCell className="text-xs text-muted">{formattedDate}</ListTableCell>
                    <ListTableCell className="text-right">
                      {isSuperAdmin ? (
                        <span
                          className="inline-flex items-center justify-end text-muted"
                          aria-label="Protected"
                          title="Protected"
                        >
                          <LockKeyhole className="h-5 w-5" aria-hidden="true" />
                          <span className="sr-only">Protected</span>
                        </span>
                      ) : (
                        <div className="flex items-center justify-end gap-3">
                          <ActionButton
                            type="button"
                            aria-label={`Edit role for ${assignment.email}`}
                            title="Edit role"
                            onClick={() => setEditingAssignment(assignment)}
                          >
                            <Edit2 className="h-5 w-5" aria-hidden="true" />
                          </ActionButton>
                          <ActionButton
                            type="button"
                            variant="destructive"
                            aria-label={`Revoke role for ${assignment.email}`}
                            title="Revoke role"
                            onClick={() => setRevokingAssignment(assignment)}
                          >
                            <Trash2 className="h-5 w-5" aria-hidden="true" />
                          </ActionButton>
                        </div>
                      )}
                    </ListTableCell>
                  </ListTableRow>
                );
              })}
            </ListTableBody>
          </ListTable>
        )}
      </div>
    );
  };

  return (
    <AdminPageShell wide>
      <AdminPageShell.Header
        title="User Roles"
        description="Assign user roles and configure role permissions."
        breadcrumbs={[
          { label: 'Settings', to: ROUTE_PATHS.adminSettings },
          { label: 'User Roles' },
        ]}
        actions={
          activeTab === 'assignments' ? (
            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={() => setIsAssignDialogOpen(true)}
              className="w-full sm:w-auto sm:inline-flex"
            >
              <UserPlus className="h-4 w-4" />
              <span>Assign Role to User</span>
            </Button>
          ) : (
            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={handleOpenCreateRole}
              className="w-full sm:w-auto sm:inline-flex"
            >
              <Plus className="h-4 w-4" />
              <span>Create Role</span>
            </Button>
          )
        }
      />

      <AdminBaseNavigation />

      <AdminPageShell.Filters>
        <Tabs
          value={activeTab}
          onValueChange={(value) => setActiveTab(value as 'assignments' | 'roles')}
        >
          <TabsList>
            <TabsTrigger value="assignments">User Assignments</TabsTrigger>
            <TabsTrigger value="roles">Roles &amp; Permissions</TabsTrigger>
          </TabsList>
        </Tabs>
      </AdminPageShell.Filters>

      <AdminPageShell.Content
        isLoading={activeTab === 'assignments' ? isLoading : isLoadingRbacRoles}
        loadingMessage={
          activeTab === 'assignments' ? 'Loading assigned roles...' : 'Loading roles...'
        }
      >
        {activeTab === 'assignments' ? (
          renderRolesContent()
        ) : (
          <RbacRolesTabContent
            roles={rbacRoles}
            error={rbacRolesError}
            isMobileViewport={isMobileViewport}
            onCreate={handleOpenCreateRole}
            onEdit={handleOpenEditRole}
            onDelete={setDeletingRbacRole}
          />
        )}
      </AdminPageShell.Content>

      {/* Dialogs */}
      <AssignRoleDialog
        isOpen={isAssignDialogOpen}
        onClose={() => setIsAssignDialogOpen(false)}
        assignedAuthUserIds={assignedAuthUserIds}
        assignableRoles={assignableRoles}
      />

      <EditRoleDialog
        isOpen={Boolean(editingAssignment)}
        onClose={() => setEditingAssignment(null)}
        assignment={editingAssignment}
        assignableRoles={assignableRoles}
      />

      <RoleFormDialog
        isOpen={isRoleFormOpen}
        onClose={() => {
          setIsRoleFormOpen(false);
          setEditingRbacRole(null);
        }}
        editingRole={editingRbacRole}
      />

      <ConfirmDialog
        isOpen={Boolean(revokingAssignment)}
        title="Revoke User Role"
        description={`Are you sure you want to revoke the "${revokingAssignment?.role}" role from ${revokingAssignment?.email}? The user will revert to standard member permissions.`}
        confirmLabel="Revoke Role"
        confirmLoadingLabel="Revoking..."
        confirmVariant="destructive"
        isPending={roleMutation.isPending}
        onConfirm={handleRevoke}
        onCancel={() => setRevokingAssignment(null)}
      />

      <ConfirmDialog
        isOpen={Boolean(deletingRbacRole)}
        title="Delete Custom Role"
        description={`Are you sure you want to delete the "${deletingRbacRole?.label}" (${deletingRbacRole?.key}) role? This action cannot be undone.`}
        confirmLabel="Delete Role"
        confirmLoadingLabel="Deleting..."
        confirmVariant="destructive"
        isPending={rbacRoleMutation.isPending}
        onConfirm={handleDeleteRbacRole}
        onCancel={() => setDeletingRbacRole(null)}
      />
    </AdminPageShell>
  );
}
