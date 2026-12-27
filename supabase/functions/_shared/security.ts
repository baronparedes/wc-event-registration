export {
  doesAdminRoleHavePermission,
  logAdminAction,
  requireAdminAccess,
  requireAuthAccess,
} from './security/authGuards.ts';
export {
  type CaptchaGuardOptions,
  type TurnstileVerifyOptions,
  type TurnstileVerifyResult,
  enforceCaptchaGuard,
  shouldEnforceCaptcha,
  verifyTurnstileToken,
} from './security/captcha.ts';
export {
  buildCorsHeaders,
  createObscuredDenyResponse,
  isOriginAllowed,
  readAllowedOrigins,
} from './security/cors.ts';
export {
  enforceDistributedPublicRateLimit,
  enforceDistributedRateLimit,
  enforceInMemoryRateLimit,
  enforcePublicRateLimit,
  getRequestIdentityForRateLimit,
  shouldUseDistributedRateLimit,
} from './security/rateLimit.ts';
export {
  ALL_ADMIN_PERMISSION_KEYS,
  ASSIGNABLE_ADMIN_PERMISSION_KEYS,
  type AdminAccountRole,
  type AdminAuditLogOptions,
  type AdminGuardOptions,
  type AdminGuardResult,
  type AdminPermissionKey,
  type AuditLogSource,
  type AuthGuardOptions,
  type AuthGuardResult,
  type DistributedPublicRateLimitGuardOptions,
  type DistributedRateLimitClient,
  type DistributedRateLimitRpcRow,
  type ProtectedSuperAdminPermissionKey,
  type PublicRateLimitGuardOptions,
  type RateLimitOptions,
  type RateLimitResult,
  type SystemAdminRole,
} from './security/types.ts';
