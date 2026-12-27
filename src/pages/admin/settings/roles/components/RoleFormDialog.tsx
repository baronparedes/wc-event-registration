import { useEffect } from 'react';

import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';

import { Badge, Button, Dialog, FormInputField, FormTextareaField } from '@/components/ui';
import {
  type AssignableAdminPermissionKey,
  PERMISSION_CATALOG_GROUPS,
  type RbacRoleItem,
  useManageRbacRoleMutation,
} from '@/hooks/domain/auth';

const roleFormSchema = z.object({
  label: z
    .string()
    .trim()
    .min(1, 'Role name is required')
    .max(80, 'Role name must be 80 characters or fewer'),
  key: z
    .string()
    .trim()
    .regex(
      /^[a-z][a-z0-9_]{1,49}$/,
      'Role key must start with a lowercase letter and use only lowercase letters, numbers, and underscores (2-50 chars)',
    ),
  description: z.string().trim().max(300, 'Description must be 300 characters or fewer'),
  permissions: z.array(z.string()),
});

type RoleFormValues = z.infer<typeof roleFormSchema>;

function toSnakeCaseKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/^[^a-z]+/, '')
    .slice(0, 50);
}

type RoleFormDialogProps = {
  isOpen: boolean;
  onClose: () => void;
  editingRole: RbacRoleItem | null;
};

export function RoleFormDialog({ isOpen, onClose, editingRole }: RoleFormDialogProps) {
  const isEditing = Boolean(editingRole);
  const rbacMutation = useManageRbacRoleMutation();

  const {
    register,
    handleSubmit,
    control,
    reset,
    setValue,
    formState: { errors, dirtyFields },
  } = useForm<RoleFormValues>({
    resolver: zodResolver(roleFormSchema),
    defaultValues: {
      label: '',
      key: '',
      description: '',
      permissions: [],
    },
  });

  useEffect(() => {
    if (!isOpen) return;
    if (editingRole) {
      reset({
        label: editingRole.label,
        key: editingRole.key,
        description: editingRole.description ?? '',
        permissions: editingRole.permissions.filter(
          (p) => p !== 'canManageAdminRoles' && p !== 'canViewAuditLogs',
        ),
      });
    } else {
      reset({
        label: '',
        key: '',
        description: '',
        permissions: [],
      });
    }
  }, [isOpen, editingRole, reset]);

  const selectedPermissions = useWatch({ control, name: 'permissions' }) ?? [];
  const selectedSet = new Set(selectedPermissions);

  const labelField = register('label', {
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
      if (!isEditing && !dirtyFields.key) {
        setValue('key', toSnakeCaseKey(event.target.value), {
          shouldValidate: false,
          shouldDirty: false,
        });
      }
    },
  });

  const keyField = register('key');

  function togglePermission(permissionKey: AssignableAdminPermissionKey) {
    const next = new Set(selectedPermissions);
    if (next.has(permissionKey)) {
      next.delete(permissionKey);
    } else {
      next.add(permissionKey);
    }
    setValue('permissions', Array.from(next), { shouldDirty: true });
  }

  async function onSubmit(values: RoleFormValues) {
    try {
      const permissions = values.permissions as AssignableAdminPermissionKey[];
      if (isEditing && editingRole) {
        await rbacMutation.mutateAsync({
          action: 'update',
          key: editingRole.key,
          label: values.label,
          description: values.description,
          permissions,
        });
        toast.success(`Role "${values.label}" updated.`);
      } else {
        await rbacMutation.mutateAsync({
          action: 'create',
          key: values.key,
          label: values.label,
          description: values.description,
          permissions,
        });
        toast.success(`Role "${values.label}" created.`);
      }
      onClose();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to save role.';
      toast.error(message);
    }
  }

  let submitLabel = isEditing ? 'Save Changes' : 'Create Role';
  if (rbacMutation.isPending) {
    submitLabel = 'Saving...';
  }

  return (
    <Dialog isOpen={isOpen} onClose={onClose} size="3xl">
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <Dialog.Header showCloseButton onClose={onClose}>
          <Dialog.Title>
            {isEditing ? `Edit Role: ${editingRole?.label}` : 'Create Role'}
          </Dialog.Title>
          <Dialog.Description>
            {isEditing
              ? 'Update this role’s details and permission grants.'
              : 'Create a custom role and choose which permissions it grants.'}
          </Dialog.Description>
        </Dialog.Header>

        <Dialog.Body className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormInputField
              id="role-name"
              label="Role Name"
              placeholder="e.g. Event Coordinator"
              error={errors.label?.message}
              required
              registration={labelField}
            />

            <FormInputField
              id="role-key"
              label="Role Key"
              placeholder="e.g. event_coordinator"
              helperText={
                isEditing
                  ? 'Role keys cannot be changed after creation.'
                  : 'Lowercase snake_case identifier.'
              }
              error={errors.key?.message}
              disabled={isEditing}
              required
              registration={keyField}
            />
          </div>

          <FormTextareaField
            id="role-description"
            label="Description"
            placeholder="Briefly describe what this role is responsible for..."
            rows={2}
            textareaClassName="resize-none"
            error={errors.description?.message}
            registration={register('description')}
          />

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-text">Permissions</span>
              <Badge variant="outline">{selectedPermissions.length} selected</Badge>
            </div>
            <p className="text-xs text-muted">
              Super Admin role management (<code className="font-mono">canManageAdminRoles</code>)
              and audit log viewing (<code className="font-mono">canViewAuditLogs</code>) are
              exclusive to the built-in Super Admin role.
            </p>

            <div className="max-h-[45vh] space-y-4 overflow-y-auto rounded-xl border border-border bg-surface-subtle p-4 pr-2.5">
              {PERMISSION_CATALOG_GROUPS.map((group) => (
                <div key={group.id} className="space-y-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-muted">
                    {group.title}
                  </h4>
                  <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                    {group.items.map((item) => {
                      const isChecked = selectedSet.has(item.key);
                      return (
                        <label
                          key={item.key}
                          className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border bg-surface px-3 py-2 transition-colors hover:bg-surface-hover"
                        >
                          <input
                            type="checkbox"
                            className="mt-0.5 h-4 w-4 rounded border-border text-primary focus:ring-primary"
                            checked={isChecked}
                            onChange={() => togglePermission(item.key)}
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-text">{item.label}</p>
                            <p className="text-xs text-muted">{item.description}</p>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Dialog.Body>

        <Dialog.Footer>
          <Button type="button" variant="primaryOutline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="default" size="sm" disabled={rbacMutation.isPending}>
            {submitLabel}
          </Button>
        </Dialog.Footer>
      </form>
    </Dialog>
  );
}
