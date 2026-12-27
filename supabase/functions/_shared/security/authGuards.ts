import { createClient } from '@supabase/supabase-js';

import { AUTH, ERROR_CODES, HTTP_HEADERS, HTTP_STATUS } from '../constants.ts';
import type { Json } from '../database.types.ts';
import {
  createSecurityJsonResponse,
  enforceDistributedRateLimit,
  enforceInMemoryRateLimit,
  shouldUseDistributedRateLimit,
} from './rateLimit.ts';
import type {
  AdminAccountRole,
  AdminAuditLogOptions,
  AdminGuardOptions,
  AdminGuardResult,
  AdminPermissionKey,
  AuthGuardOptions,
  AuthGuardResult,
} from './types.ts';

const DEFAULT_ADMIN_PERMISSION: AdminPermissionKey = 'canWriteAdminData';

function maskValue(value: string | null, visible = 6): string {
  if (!value) return 'null';
  if (value.length <= visible * 2) return value;
  return `${value.slice(0, visible)}...${value.slice(-visible)}`;
}

function createUnauthorizedResult(corsHeaders: Record<string, string>) {
  return {
    ok: false as const,
    response: createSecurityJsonResponse(
      {
        success: false,
        error: 'Unauthorized',
        error_code: ERROR_CODES.unauthorized,
      },
      HTTP_STATUS.unauthorized,
      corsHeaders,
    ),
  };
}

function extractBearerToken(authHeader: string | null): string | null {
  if (!authHeader || !authHeader.startsWith(AUTH.bearerPrefix)) {
    return null;
  }

  const token = authHeader.replace(AUTH.bearerPrefix, '').trim();
  return token.length > 0 ? token : null;
}

export async function doesAdminRoleHavePermission(
  client: Pick<ReturnType<typeof createClient>, 'from'>,
  role: string | null | undefined,
  permission: AdminPermissionKey | readonly AdminPermissionKey[],
): Promise<boolean> {
  const normalizedRole = role?.trim();
  if (!normalizedRole) {
    return false;
  }

  const requiredPermissions: readonly AdminPermissionKey[] = Array.isArray(permission)
    ? permission
    : [permission];
  if (requiredPermissions.length === 0) {
    return false;
  }

  const { data: permissionRows, error: permissionError } = await client
    .from('admin_role_permissions')
    .select('permission')
    .eq('role', normalizedRole)
    .in('permission', [...requiredPermissions]);

  return Boolean(!permissionError && permissionRows && permissionRows.length > 0);
}

export async function requireAdminAccess(options: AdminGuardOptions): Promise<AdminGuardResult> {
  const {
    requestId,
    logPrefix,
    supabaseUrl,
    supabaseServiceKey,
    authHeader,
    corsHeaders,
    rateLimit,
    requiredPermission,
  } = options;

  const token = extractBearerToken(authHeader);
  if (!token || !authHeader) {
    return createUnauthorizedResult(corsHeaders);
  }

  const authClient = createClient(supabaseUrl, supabaseServiceKey, {
    global: {
      headers: {
        [HTTP_HEADERS.authorization]: authHeader,
      },
    },
  });

  const { data: authData, error: authError } = await authClient.auth.getUser(token);
  const userId = authData?.user?.id ?? null;
  const userEmail = authData?.user?.email?.trim().toLowerCase() ?? null;

  console.log(`[${logPrefix}] auth user check`, {
    requestId,
    hasUser: Boolean(authData?.user),
    userId: maskValue(userId),
    authErrorStatus: authError?.status ?? null,
    authErrorMessage: authError?.message ?? null,
  });

  if (!userId) {
    return createUnauthorizedResult(corsHeaders);
  }

  if (rateLimit) {
    const limiterKey = `${rateLimit.scope}:${userId}`;
    const rateLimitOptions = {
      key: limiterKey,
      windowMs: rateLimit.windowMs,
      maxHits: rateLimit.maxHits,
    };
    const limitResult = shouldUseDistributedRateLimit(supabaseUrl)
      ? await enforceDistributedRateLimit(authClient, rateLimitOptions)
      : enforceInMemoryRateLimit(rateLimitOptions);

    if (!limitResult.allowed) {
      return {
        ok: false,
        response: createSecurityJsonResponse(
          {
            success: false,
            error: 'Too many requests',
            error_code: ERROR_CODES.rateLimited,
            retry_after_seconds: limitResult.retryAfterSeconds,
          },
          HTTP_STATUS.tooManyRequests,
          corsHeaders,
          {
            [HTTP_HEADERS.retryAfter]: String(limitResult.retryAfterSeconds),
          },
        ),
      };
    }
  }

  const { data: adminRecord, error: adminCheckError } = await authClient
    .from('admins')
    .select('id, role')
    .eq('auth_user_id', userId)
    .single<{ id: string; role: AdminAccountRole }>();

  console.log(`[${logPrefix}] admin check result`, {
    requestId,
    userId: maskValue(userId),
    hasAdminRecord: Boolean(adminRecord),
    adminCheckErrorCode: adminCheckError?.code ?? null,
    adminCheckErrorMessage: adminCheckError?.message ?? null,
  });

  if (adminCheckError || !adminRecord) {
    return createUnauthorizedResult(corsHeaders);
  }

  const effectivePermission = requiredPermission ?? DEFAULT_ADMIN_PERMISSION;
  const hasPermission = await doesAdminRoleHavePermission(
    authClient,
    adminRecord.role,
    effectivePermission,
  );

  if (!hasPermission) {
    return createUnauthorizedResult(corsHeaders);
  }

  return { ok: true, userId, email: userEmail, role: adminRecord.role };
}

export async function logAdminAction(options: AdminAuditLogOptions): Promise<void> {
  const {
    adminClient,
    adminUserId,
    action,
    resourceType,
    resourceId,
    metadata,
    requestId,
    source = 'edge_function',
  } = options;

  let resolvedAdminId: string | null = null;

  if (adminUserId) {
    const { data: adminRow, error: adminRowError } = await adminClient
      .from('admins')
      .select('id')
      .eq('auth_user_id', adminUserId)
      .maybeSingle();

    if (adminRowError || !adminRow?.id) {
      console.error('[audit-log] unable to resolve admin id', {
        adminUserId,
        action,
        adminRowErrorCode: adminRowError?.code ?? null,
        adminRowErrorMessage: adminRowError?.message ?? null,
      });
      return;
    }

    resolvedAdminId = adminRow.id;
  } else if (source !== 'cron' && source !== 'system') {
    return;
  }

  const { error: auditError } = await adminClient.from('admin_audit_logs').insert({
    admin_id: resolvedAdminId,
    action,
    resource_type: resourceType,
    resource_id: resourceId ?? null,
    metadata: (metadata ?? {}) as NonNullable<Json>,
    source,
    ...(requestId ? { request_id: requestId } : {}),
  });

  if (auditError) {
    console.error('[audit-log] insert failed', {
      adminUserId,
      action,
      resourceType,
      resourceId,
      requestId: requestId ?? null,
      source,
      auditErrorCode: auditError.code ?? null,
      auditErrorMessage: auditError.message ?? null,
    });
  }
}

export async function requireAuthAccess(options: AuthGuardOptions): Promise<AuthGuardResult> {
  const { requestId, logPrefix, supabaseUrl, supabaseServiceKey, authHeader, corsHeaders } =
    options;

  const token = extractBearerToken(authHeader);
  if (!token || !authHeader) {
    return createUnauthorizedResult(corsHeaders);
  }

  const authClient = createClient(supabaseUrl, supabaseServiceKey, {
    global: {
      headers: {
        [HTTP_HEADERS.authorization]: authHeader,
      },
    },
  });

  const { data: authData, error: authError } = await authClient.auth.getUser(token);
  const userId = authData?.user?.id ?? null;
  const userEmail = authData?.user?.email?.trim().toLowerCase() ?? null;

  console.log(`[${logPrefix}] auth user check`, {
    requestId,
    hasUser: Boolean(authData?.user),
    userId: maskValue(userId),
    authErrorStatus: authError?.status ?? null,
    authErrorMessage: authError?.message ?? null,
  });

  if (!userId) {
    return createUnauthorizedResult(corsHeaders);
  }

  return { ok: true, userId, email: userEmail };
}
