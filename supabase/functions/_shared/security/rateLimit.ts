import {
  ERROR_CODES,
  HTTP_HEADERS,
  HTTP_STATUS,
  MIME_TYPES,
  RATE_LIMIT,
  SUSPICIOUS_USER_AGENT_PATTERNS,
} from '../constants.ts';
import type { PublicRateLimitGuardOptions, RateLimitOptions, RateLimitResult } from './types.ts';

type RateLimitBucket = {
  count: number;
  windowStartMs: number;
};

const rateLimitBuckets = new Map<string, RateLimitBucket>();
let lastRateLimitCleanupMs = 0;

export function createSecurityJsonResponse(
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

  return createSecurityJsonResponse(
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
