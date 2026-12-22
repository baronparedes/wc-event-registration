import { Edit2, LockKeyhole, Shield, Trash2 } from 'lucide-react';

import {
  AlertBanner,
  Badge,
  Button,
  ListTable,
  ListTableBody,
  ListTableCell,
  ListTableHead,
  ListTableHeaderCell,
  ListTableHeaderRow,
  ListTableRow,
} from '@/components/ui';
import { ActionButton } from '@/components/ui/ActionLink';
import type { RbacRoleItem } from '@/hooks/domain/auth';

import { MobileRbacRoleCard } from './MobileRbacRoleCard';

type RbacRolesTabContentProps = {
  roles: RbacRoleItem[] | undefined;
  error: Error | null;
  isMobileViewport: boolean;
  onCreate: () => void;
  onEdit: (role: RbacRoleItem) => void;
  onDelete: (role: RbacRoleItem) => void;
};

export function RbacRolesTabContent({
  roles,
  error,
  isMobileViewport,
  onCreate,
  onEdit,
  onDelete,
}: RbacRolesTabContentProps) {
  if (error) {
    return <AlertBanner variant="error" description={`Failed to load roles: ${error.message}`} />;
  }

  if (!roles || roles.length === 0) {
    return (
      <div className="space-y-3 rounded-2xl border border-border bg-surface p-8 text-center">
        <Shield className="mx-auto h-10 w-10 text-muted" aria-hidden="true" />
        <h3 className="font-heading text-lg font-semibold text-text">No roles configured</h3>
        <p className="text-sm text-muted">Click &quot;Create Role&quot; to add a custom role.</p>
        <Button type="button" variant="primaryOutline" size="sm" onClick={onCreate}>
          Create Role
        </Button>
      </div>
    );
  }

  return (
    <div className={isMobileViewport ? '' : 'rounded-2xl border border-border bg-surface'}>
      {isMobileViewport ? (
        <div className="space-y-3 pb-3">
          {roles.map((role) => (
            <MobileRbacRoleCard key={role.key} role={role} onEdit={onEdit} onDelete={onDelete} />
          ))}
        </div>
      ) : (
        <ListTable>
          <ListTableHead>
            <ListTableHeaderRow>
              <ListTableHeaderCell>Role</ListTableHeaderCell>
              <ListTableHeaderCell>Type</ListTableHeaderCell>
              <ListTableHeaderCell>Permissions</ListTableHeaderCell>
              <ListTableHeaderCell>Assigned Users</ListTableHeaderCell>
              <ListTableHeaderCell className="text-right">Actions</ListTableHeaderCell>
            </ListTableHeaderRow>
          </ListTableHead>
          <ListTableBody>
            {roles.map((role) => {
              const isSuperAdmin = role.key === 'super_admin';
              const canDelete = !role.is_system && role.assigned_user_count === 0;
              let deleteTitle = `Delete ${role.label}`;
              if (role.is_system) {
                deleteTitle = 'System roles cannot be deleted';
              } else if (role.assigned_user_count > 0) {
                deleteTitle = 'Reassign or revoke users before deleting this role';
              }

              return (
                <ListTableRow key={role.key}>
                  <ListTableCell>
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-text">{role.label}</span>
                        <span className="font-mono text-xs text-muted">{role.key}</span>
                      </div>
                      {role.description && (
                        <p className="max-w-md text-xs text-muted">{role.description}</p>
                      )}
                    </div>
                  </ListTableCell>
                  <ListTableCell>
                    <Badge variant={role.is_system ? 'secondary' : 'outline'}>
                      {role.is_system ? 'System' : 'Custom'}
                    </Badge>
                  </ListTableCell>
                  <ListTableCell>
                    <Badge variant="default">
                      {role.permissions.length}{' '}
                      {role.permissions.length === 1 ? 'permission' : 'permissions'}
                    </Badge>
                  </ListTableCell>
                  <ListTableCell className="text-sm text-text">
                    {role.assigned_user_count}
                  </ListTableCell>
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
                          aria-label={`Edit role ${role.label}`}
                          title="Edit role"
                          onClick={() => onEdit(role)}
                        >
                          <Edit2 className="h-5 w-5" aria-hidden="true" />
                        </ActionButton>
                        {!role.is_system && (
                          <ActionButton
                            type="button"
                            variant="destructive"
                            aria-label={`Delete role ${role.label}`}
                            title={deleteTitle}
                            disabled={!canDelete}
                            onClick={() => onDelete(role)}
                          >
                            <Trash2 className="h-5 w-5" aria-hidden="true" />
                          </ActionButton>
                        )}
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
}
