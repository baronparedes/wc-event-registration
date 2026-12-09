import { createClient } from '@supabase/supabase-js';

import {
  AUTH,
  CORS,
  ENVIRONMENT,
  ERROR_CODES,
  HTTP_HEADERS,
  HTTP_STATUS,
  LOCALHOST_HOSTNAMES,
  MIME_TYPES,
  RATE_LIMIT,
  SUSPICIOUS_USER_AGENT_PATTERNS,
} from './constants.ts';
import type { Database, Json } from './database.types.ts';

const LOCALHOST_HOSTNAMES_SET = new Set<string>(LOCALHOST_HOSTNAMES);

type RateLimitBucket = {
  count: number;
  windowStartMs: number;
};

const rateLimitBuckets = new Map<string, RateLimitBucket>();
let lastRateLimitCleanupMs = 0;

export interface RateLimitOptions {
  key: string;
  windowMs: number;
  maxHits: number;
  nowMs?: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export interface PublicRateLimitGuardOptions {
  req: Request;
  origin: string | null;
  corsHeaders: Record<string, string>;
  scope: string;
  windowMs: number;
  maxHits: number;
  errorMessage?: string;
}

export interface AdminGuardOptions {
  requestId: string;
  logPrefix: string;
  supabaseUrl: string;
  supabaseServiceKey: string;
  authHeader: string | null;
  corsHeaders: Record<string, string>;
  rateLimit?: {
    scope: string;
    windowMs: number;
    maxHits: number;
  };
  allowedRoles?: AdminAccountRole[];
  requiredPermission?: AdminPermissionKey | readonly AdminPermissionKey[];
}

export type AdminAccountRole = 'admin' | 'super_admin' | 'slod' | 'imt' | 'kiosk' | 'vmt';

export type AdminPermissionKey =
  | 'canWriteAdminData'
  | 'canReadAdminData'
  | 'canReadAdminMemberData'
  | 'canManageAttendanceSavedViews'
  | 'canExportAdminReports'
  | 'canAccessAttendanceCheckIn'
  | 'canViewMemberHistory'
  | 'canManageAdminRoles'
  | 'canReadDashboard'
  | 'canManageServices';

export interface AdminAuditLogOptions {
  adminClient: ReturnType<typeof createClient<Database>>;
  adminUserId: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  metadata?: NonNullable<Json>;
}

export type AdminGuardResult =
  | { ok: true; userId: string; email: string | null; role: AdminAccountRole }
  | { ok: false; response: Response };

const DEFAULT_ADMIN_GUARD_ROLES: AdminAccountRole[] = ['admin', 'super_admin'];

function maskValue(value: string | null, visible = 6): string {
  if (!value) return 'null';
  if (value.length <= visible * 2) return value;
  return `${value.slice(0, visible)}...${value.slice(-visible)}`;
}

function cleanupRateLimitBuckets(nowMs: number): void {
  if (nowMs - lastRateLimitCleanupMs < RATE_LIMIT.cleanupIntervalMs) {
    return;
  }

  for (const [key, bucket] of rateLimitBuckets.entries()) {
    if (nowMs - bucket.windowStartMs > RATE_LIMIT.cleanupIntervalMs * 2) {
      rateLimitBuckets.delete(key);
    }
  }

  lastRateLimitCleanupMs = nowMs;
}

function createJsonResponse(
  payload: unknown,
  status: number,
  corsHeaders: Record<string, string>,
  extraHeaders?: Record<string, string>,
): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...corsHeaders,
      [HTTP_HEADERS.contentType]: MIME_TYPES.json,
      ...(extraHeaders ?? {}),
    },
  });
}

function isSupportedOriginProtocol(protocol: string): boolean {
  return protocol === 'http:' || protocol === 'https:';
}

function isLocalhostOrigin(origin: string): boolean {
  try {
    return LOCALHOST_HOSTNAMES_SET.has(new URL(origin).hostname);
  } catch {
    return false;
  }
}

function normalizeAllowedOrigin(origin: string): string | null {
  try {
    const url = new URL(origin);
    if (!isSupportedOriginProtocol(url.protocol)) {
      return null;
    }

    return url.origin;
  } catch {
    return null;
  }
}

export function enforceInMemoryRateLimit(options: RateLimitOptions): RateLimitResult {
  const nowMs = options.nowMs ?? Date.now();
  cleanupRateLimitBuckets(nowMs);

  const existing = rateLimitBuckets.get(options.key);
  if (!existing || nowMs - existing.windowStartMs >= options.windowMs) {
    rateLimitBuckets.set(options.key, { count: 1, windowStartMs: nowMs });
    return {
      allowed: true,
      remaining: Math.max(0, options.maxHits - 1),
      retryAfterSeconds: 0,
    };
  }

  existing.count += 1;
  const overLimit = existing.count > options.maxHits;
  if (overLimit) {
    const elapsedMs = nowMs - existing.windowStartMs;
    const remainingWindowMs = Math.max(0, options.windowMs - elapsedMs);
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.ceil(remainingWindowMs / 1000),
    };
  }

  return {
    allowed: true,
    remaining: Math.max(0, options.maxHits - existing.count),
    retryAfterSeconds: 0,
  };
}

function isSuspiciousRequest(req: Request): boolean {
  const userAgent = req.headers.get('user-agent')?.toLowerCase() ?? '';

  // Missing User-Agent is suspicious (not a browser)
  if (!userAgent) {
    return true;
  }

  // Check for known bot/CLI patterns
  return SUSPICIOUS_USER_AGENT_PATTERNS.some((pattern) => pattern.test(userAgent));
}

export function getRequestIdentityForRateLimit(req: Request, origin: string | null): string {
  const xForwardedFor = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  const xRealIp = req.headers.get('x-real-ip')?.trim();
  const cfConnectingIp = req.headers.get('cf-connecting-ip')?.trim();

  return xForwardedFor || xRealIp || cfConnectingIp || `origin:${origin ?? 'unknown'}`;
}

export function enforcePublicRateLimit(options: PublicRateLimitGuardOptions): Response | null {
  const sourceIdentity = getRequestIdentityForRateLimit(options.req, options.origin);

  // Apply stricter rate limits to suspicious requests (missing/bot User-Agent).
  // This mitigates non-browser abuse while legitimate browser requests remain unaffected.
  const isSuspicious = isSuspiciousRequest(options.req);
  const effectiveMaxHits = isSuspicious
    ? Math.max(1, Math.ceil(options.maxHits * RATE_LIMIT.suspiciousRequestMultiplier))
    : options.maxHits;

  const rateLimit = enforceInMemoryRateLimit({
    key: `${options.scope}:${sourceIdentity}`,
    windowMs: options.windowMs,
    maxHits: effectiveMaxHits,
  });

  if (rateLimit.allowed) {
    return null;
  }

  return createJsonResponse(
    {
      success: false,
      error: options.errorMessage ?? 'Too many requests',
      error_code: ERROR_CODES.rateLimited,
      retry_after_seconds: rateLimit.retryAfterSeconds,
    },
    HTTP_STATUS.tooManyRequests,
    options.corsHeaders,
    {
      [HTTP_HEADERS.retryAfter]: String(rateLimit.retryAfterSeconds),
    },
  );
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
    allowedRoles,
    requiredPermission,
  } = options;

  if (!authHeader || !authHeader.startsWith(AUTH.bearerPrefix)) {
    return {
      ok: false,
      response: createJsonResponse(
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

  const token = authHeader.replace(AUTH.bearerPrefix, '').trim();
  if (!token) {
    return {
      ok: false,
      response: createJsonResponse(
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
    return {
      ok: false,
      response: createJsonResponse(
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

  if (rateLimit) {
    const limiterKey = `${rateLimit.scope}:${userId}`;
    const limitResult = enforceInMemoryRateLimit({
      key: limiterKey,
      windowMs: rateLimit.windowMs,
      maxHits: rateLimit.maxHits,
    });

    if (!limitResult.allowed) {
      return {
        ok: false,
        response: createJsonResponse(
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
    return {
      ok: false,
      response: createJsonResponse(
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

  if (requiredPermission !== undefined) {
    if (allowedRoles && !allowedRoles.includes(adminRecord.role)) {
      return {
        ok: false,
        response: createJsonResponse(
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

    const requiredPermissions: readonly AdminPermissionKey[] = Array.isArray(requiredPermission)
      ? requiredPermission
      : [requiredPermission];

    const { data: permissionRows, error: permissionError } = await authClient
      .from('admin_role_permissions')
      .select('permission')
      .eq('role', adminRecord.role)
      .in('permission', [...requiredPermissions]);

    if (permissionError || !permissionRows || permissionRows.length === 0) {
      return {
        ok: false,
        response: createJsonResponse(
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

    return { ok: true, userId, email: userEmail, role: adminRecord.role };
  }

  const effectiveAllowedRoles = allowedRoles ?? DEFAULT_ADMIN_GUARD_ROLES;
  if (!effectiveAllowedRoles.includes(adminRecord.role)) {
    return {
      ok: false,
      response: createJsonResponse(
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

  return { ok: true, userId, email: userEmail, role: adminRecord.role };
}

export function readAllowedOrigins(): string[] {
  const rawAllowedOrigins = Deno.env.get('ALLOWED_ORIGINS')?.trim() ?? '';
  const runtimeEnvironment = Deno.env.get('RUNTIME_ENV')?.trim().toLowerCase() ?? ENVIRONMENT.local;

  if (!rawAllowedOrigins) {
    console.error(
      '[security] ALLOWED_ORIGINS is not configured; denying all cross-origin requests. Set it in supabase/functions/.env for local development.',
      { runtimeEnvironment },
    );
    return [];
  }

  const normalizedOrigins = rawAllowedOrigins
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
    .map((origin) => ({ raw: origin, normalized: normalizeAllowedOrigin(origin) }));

  const invalidOrigins = normalizedOrigins
    .filter((origin) => !origin.normalized)
    .map((origin) => origin.raw);

  if (invalidOrigins.length > 0) {
    console.error('[security] Ignoring invalid ALLOWED_ORIGINS entries', {
      invalidOrigins,
      runtimeEnvironment,
    });
  }

  const allowedOrigins = Array.from(
    new Set(normalizedOrigins.flatMap((origin) => (origin.normalized ? [origin.normalized] : []))),
  );

  if (runtimeEnvironment === ENVIRONMENT.production) {
    const localhostOrigins = allowedOrigins.filter((origin) => isLocalhostOrigin(origin));

    if (localhostOrigins.length > 0) {
      console.error('[security] Refusing localhost origins in production ALLOWED_ORIGINS', {
        localhostOrigins,
      });
      return [];
    }
  }

  if (allowedOrigins.length === 0) {
    console.error('[security] ALLOWED_ORIGINS resolved to an empty valid allowlist', {
      runtimeEnvironment,
    });
  }

  return allowedOrigins;
}

/**
 * Check if an origin is in the allowlist.
 *
 * ⚠️ IMPORTANT: This provides browser-level CORS protection only.
 * Origin headers can be spoofed by non-browser clients (scripts, bots, etc.).
 * CORS allowlist should NOT be treated as standalone authentication or authorization.
 *
 * This is one layer of defense. Additional abuse controls are needed:
 * - TODO: Implement proof-of-human (CAPTCHA) for high-risk public endpoints
 * - TODO: Consider distributed rate limiting for multi-instance deployments
 * See: docs/security/data-security-implementation-and-gaps.md (Medium priority section)
 */
export function isOriginAllowed(origin: string | null, allowedOrigins: string[]): origin is string {
  if (!origin) {
    return false;
  }

  return allowedOrigins.includes(origin);
}

export function buildCorsHeaders(origin: string | null, allowedOrigins: string[]) {
  return {
    'Access-Control-Allow-Methods': CORS.allowMethods,
    'Access-Control-Allow-Headers': CORS.allowHeaders,
    'Access-Control-Expose-Headers': CORS.exposeHeaders,
    'Access-Control-Allow-Origin': isOriginAllowed(origin, allowedOrigins)
      ? origin
      : CORS.nullOrigin,
    [HTTP_HEADERS.vary]: HTTP_HEADERS.origin,
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'X-XSS-Protection': '1; mode=block',
    'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  };
}

export async function logAdminAction(options: AdminAuditLogOptions): Promise<void> {
  const { adminClient, adminUserId, action, resourceType, resourceId, metadata } = options;

  if (!adminUserId) {
    return;
  }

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

  const { error: auditError } = await adminClient.from('admin_audit_logs').insert({
    admin_id: adminRow.id,
    action,
    resource_type: resourceType,
    resource_id: resourceId ?? null,
    metadata: (metadata ?? {}) as NonNullable<Json>,
  });

  if (auditError) {
    console.error('[audit-log] insert failed', {
      adminUserId,
      action,
      resourceType,
      resourceId,
      auditErrorCode: auditError.code ?? null,
      auditErrorMessage: auditError.message ?? null,
    });
  }
}

// Keep deny responses intentionally generic to avoid exposing allowlist behavior.
export function createObscuredDenyResponse(corsHeaders: Record<string, string>) {
  return new Response(JSON.stringify({ success: false, error: 'Not found' }), {
    status: HTTP_STATUS.notFound,
    headers: { ...corsHeaders, [HTTP_HEADERS.contentType]: MIME_TYPES.json },
  });
}
export interface AuthGuardOptions {
  requestId: string;
  logPrefix: string;
  supabaseUrl: string;
  supabaseServiceKey: string;
  authHeader: string | null;
  corsHeaders: Record<string, string>;
}

export type AuthGuardResult =
  | { ok: true; userId: string; email: string | null }
  | { ok: false; response: Response };

export async function requireAuthAccess(options: AuthGuardOptions): Promise<AuthGuardResult> {
  const { requestId, logPrefix, supabaseUrl, supabaseServiceKey, authHeader, corsHeaders } =
    options;

  if (!authHeader || !authHeader.startsWith(AUTH.bearerPrefix)) {
    return {
      ok: false,
      response: createJsonResponse(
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

  const token = authHeader.replace(AUTH.bearerPrefix, '').trim();
  if (!token) {
    return {
      ok: false,
      response: createJsonResponse(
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
    return {
      ok: false,
      response: createJsonResponse(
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

  return { ok: true, userId, email: userEmail };
}
