import type { createClient } from '@supabase/supabase-js';

import type { Database, Json } from '../database.types.ts';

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

export interface DistributedRateLimitRpcRow {
  allowed: boolean;
  remaining: number;
  retry_after_seconds: number;
}

export interface DistributedRateLimitClient {
  rpc: (
    fn: 'check_and_increment_rate_limit',
    args: { p_key: string; p_window_ms: number; p_max_hits: number },
  ) => PromiseLike<{
    data: DistributedRateLimitRpcRow[] | DistributedRateLimitRpcRow | null;
    error: { message?: string; code?: string } | null;
  }>;
}

export interface DistributedPublicRateLimitGuardOptions extends PublicRateLimitGuardOptions {
  client?: DistributedRateLimitClient;
}

export type SystemAdminRole = 'admin' | 'super_admin' | 'slod' | 'imt' | 'kiosk' | 'vmt';

export type AdminAccountRole = string;

export const ALL_ADMIN_PERMISSION_KEYS = [
  'canWriteAdminData',
  'canReadAdminData',
  'canReadAdminMemberData',
  'canManageAttendanceSavedViews',
  'canExportAdminReports',
  'canAccessAttendanceCheckIn',
  'canViewMemberHistory',
  'canManageAdminRoles',
  'canReadDashboard',
  'canManageServices',
  'canManageAppAccess',
  'canReviewRecruitment',
  'canDeployRecruitment',
  'canSubmitRecruitmentApplication',
] as const;

export type AdminPermissionKey = (typeof ALL_ADMIN_PERMISSION_KEYS)[number];

export const ASSIGNABLE_ADMIN_PERMISSION_KEYS = ALL_ADMIN_PERMISSION_KEYS.filter(
  (permission): permission is Exclude<AdminPermissionKey, 'canManageAdminRoles'> =>
    permission !== 'canManageAdminRoles',
);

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
