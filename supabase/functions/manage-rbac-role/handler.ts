import { RATE_LIMIT_PRESETS } from '@/shared/constants.ts';
import { useEdgeHook } from '@/shared/edge.ts';
import { errorResponse, jsonResponse } from '@/shared/http.ts';
import {
  ASSIGNABLE_ADMIN_PERMISSION_KEYS,
  type AdminPermissionKey,
  type ProtectedSuperAdminPermissionKey,
  logAdminAction,
} from '@/shared/security.ts';
import { z } from '@/shared/validation.ts';

type AssignablePermissionKey = Exclude<AdminPermissionKey, ProtectedSuperAdminPermissionKey>;

const assignablePermissionSet = new Set<string>(ASSIGNABLE_ADMIN_PERMISSION_KEYS);

const assignablePermissionSchema = z
  .string()
  .refine((value): value is AssignablePermissionKey => assignablePermissionSet.has(value), {
    message: 'Invalid or protected permission key',
  });

const roleKeySchema = z
  .string()
  .trim()
  .regex(
    /^[a-z][a-z0-9_]{1,49}$/,
    'Role key must start with a lowercase letter and contain only lowercase letters, numbers, and underscores (2-50 chars)',
  );

const roleLabelSchema = z
  .string()
  .trim()
  .min(1, 'Role label is required')
  .max(80, 'Role label must be 80 characters or fewer');

const roleDescriptionSchema = z
  .string()
  .trim()
  .max(300, 'Role description must be 300 characters or fewer')
  .optional()
  .default('');

const manageRbacRoleRequestSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('create'),
    key: roleKeySchema,
    label: roleLabelSchema,
    description: roleDescriptionSchema,
    permissions: z.array(assignablePermissionSchema),
  }),
  z.object({
    action: z.literal('update'),
    key: roleKeySchema,
    label: roleLabelSchema,
    description: roleDescriptionSchema,
    permissions: z.array(assignablePermissionSchema),
  }),
  z.object({
    action: z.literal('delete'),
    key: roleKeySchema,
  }),
]);

type ManageRbacRoleRequest = z.infer<typeof manageRbacRoleRequestSchema>;

function protectedRoleResponse(corsHeaders: Record<string, string>, message: string): Response {
  return jsonResponse(
    corsHeaders,
    {
      success: false,
      error: message,
      error_code: 'PROTECTED_ROLE',
    },
    409,
  );
}

export async function handleManageRbacRole(req: Request): Promise<Response> {
  const guard = await useEdgeHook({
    req,
    functionName: 'manage-rbac-role',
    method: 'POST',
    requireAdmin: true,
    requiredPermission: 'canManageAdminRoles',
    rateLimit: {
      scope: 'manage-rbac-role',
      windowMs: RATE_LIMIT_PRESETS.adminRoleManagement.windowMs,
      maxHits: RATE_LIMIT_PRESETS.adminRoleManagement.maxHits,
    },
    schema: manageRbacRoleRequestSchema,
  });

  const corsHeaders = guard.corsHeaders;

  if (!guard.valid) {
    return guard.response;
  }

  try {
    const payload: ManageRbacRoleRequest = guard.data;
    const adminClient = guard.client;

    if (payload.action === 'create') {
      if (payload.key === 'super_admin') {
        return protectedRoleResponse(corsHeaders, 'Super Admin role is protected');
      }

      const { data: existing, error: lookupError } = await adminClient
        .from('admin_roles')
        .select('key')
        .eq('key', payload.key)
        .maybeSingle<{ key: string }>();

      if (lookupError) {
        return errorResponse(corsHeaders, 500, 'Failed to check existing role');
      }

      if (existing) {
        return jsonResponse(
          corsHeaders,
          {
            success: false,
            error: `Role "${payload.key}" already exists`,
            error_code: 'ROLE_ALREADY_EXISTS',
          },
          409,
        );
      }

      const uniquePermissions = Array.from(new Set(payload.permissions)).sort();

      const { data: createdRole, error: insertRoleError } = await adminClient
        .from('admin_roles')
        .insert({
          key: payload.key,
          label: payload.label,
          description: payload.description,
          is_system: false,
          is_assignable: true,
        })
        .select('key, label, description, is_system, is_assignable, created_at, updated_at')
        .single();

      if (insertRoleError || !createdRole) {
        return errorResponse(corsHeaders, 500, 'Failed to create role');
      }

      if (uniquePermissions.length > 0) {
        const { error: insertPermsError } = await adminClient.from('admin_role_permissions').insert(
          uniquePermissions.map((permission) => ({
            role: payload.key,
            permission,
          })),
        );

        if (insertPermsError) {
          await adminClient.from('admin_roles').delete().eq('key', payload.key);
          return errorResponse(corsHeaders, 500, 'Failed to assign role permissions');
        }
      }

      await logAdminAction({
        adminClient,
        adminUserId: guard.userId,
        requestId: guard.requestId,
        action: 'rbac_role_created',
        resourceType: 'admin_role',
        resourceId: payload.key,
        metadata: {
          label: payload.label,
          permissions: uniquePermissions,
        },
      });

      return jsonResponse(
        corsHeaders,
        {
          success: true,
          data: {
            ...createdRole,
            permissions: uniquePermissions,
            assigned_user_count: 0,
          },
        },
        201,
      );
    }

    if (payload.action === 'update') {
      if (payload.key === 'super_admin') {
        return protectedRoleResponse(corsHeaders, 'Super Admin role cannot be modified');
      }

      const { data: existing, error: lookupError } = await adminClient
        .from('admin_roles')
        .select('key, is_system')
        .eq('key', payload.key)
        .maybeSingle<{ key: string; is_system: boolean }>();

      if (lookupError) {
        return errorResponse(corsHeaders, 500, 'Failed to verify existing role');
      }

      if (!existing) {
        return errorResponse(corsHeaders, 404, 'Role not found', undefined, {
          error_code: 'ROLE_NOT_FOUND',
        });
      }

      const uniquePermissions = Array.from(new Set(payload.permissions)).sort();

      const { data: updatedRole, error: updateRoleError } = await adminClient
        .from('admin_roles')
        .update({
          label: payload.label,
          description: payload.description,
          updated_at: new Date().toISOString(),
        })
        .eq('key', payload.key)
        .select('key, label, description, is_system, is_assignable, created_at, updated_at')
        .single();

      if (updateRoleError || !updatedRole) {
        return errorResponse(corsHeaders, 500, 'Failed to update role');
      }

      const { error: deletePermsError } = await adminClient
        .from('admin_role_permissions')
        .delete()
        .eq('role', payload.key);

      if (deletePermsError) {
        return errorResponse(corsHeaders, 500, 'Failed to update role permissions');
      }

      if (uniquePermissions.length > 0) {
        const { error: insertPermsError } = await adminClient.from('admin_role_permissions').insert(
          uniquePermissions.map((permission) => ({
            role: payload.key,
            permission,
          })),
        );

        if (insertPermsError) {
          return errorResponse(corsHeaders, 500, 'Failed to save updated role permissions');
        }
      }

      await logAdminAction({
        adminClient,
        adminUserId: guard.userId,
        requestId: guard.requestId,
        action: 'rbac_role_updated',
        resourceType: 'admin_role',
        resourceId: payload.key,
        metadata: {
          label: payload.label,
          permissions: uniquePermissions,
        },
      });

      return jsonResponse(
        corsHeaders,
        {
          success: true,
          data: {
            ...updatedRole,
            permissions: uniquePermissions,
          },
        },
        200,
      );
    }

    // action === 'delete'
    const { data: existing, error: lookupError } = await adminClient
      .from('admin_roles')
      .select('key, label, is_system')
      .eq('key', payload.key)
      .maybeSingle<{ key: string; label: string; is_system: boolean }>();

    if (lookupError) {
      return errorResponse(corsHeaders, 500, 'Failed to verify existing role');
    }

    if (!existing) {
      return errorResponse(corsHeaders, 404, 'Role not found', undefined, {
        error_code: 'ROLE_NOT_FOUND',
      });
    }

    if (existing.is_system) {
      return protectedRoleResponse(corsHeaders, 'System roles cannot be deleted');
    }

    const { data: assignedUsers, error: assignedLookupError } = await adminClient
      .from('admins')
      .select('id')
      .eq('role', payload.key)
      .limit(1);

    if (assignedLookupError) {
      return errorResponse(corsHeaders, 500, 'Failed to check role assignments');
    }

    if (assignedUsers && assignedUsers.length > 0) {
      return jsonResponse(
        corsHeaders,
        {
          success: false,
          error: 'Cannot delete a role while users are assigned to it',
          error_code: 'ROLE_IN_USE',
        },
        409,
      );
    }

    const { error: deleteError } = await adminClient
      .from('admin_roles')
      .delete()
      .eq('key', payload.key);

    if (deleteError) {
      return errorResponse(corsHeaders, 500, 'Failed to delete role');
    }

    await logAdminAction({
      adminClient,
      adminUserId: guard.userId,
      requestId: guard.requestId,
      action: 'rbac_role_deleted',
      resourceType: 'admin_role',
      resourceId: payload.key,
      metadata: {
        label: existing.label,
      },
    });

    return jsonResponse(corsHeaders, { success: true }, 200);
  } catch {
    return errorResponse(corsHeaders, 500, 'Internal server error');
  }
}
