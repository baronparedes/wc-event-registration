import {
  ERROR_CODES,
  HTTP_HEADERS,
  HTTP_STATUS,
  MIME_TYPES,
  RATE_LIMIT,
  SUSPICIOUS_USER_AGENT_PATTERNS,
} from '../constants.ts';
import type {
  DistributedPublicRateLimitGuardOptions,
  DistributedRateLimitClient,
  DistributedRateLimitRpcRow,
  PublicRateLimitGuardOptions,
  RateLimitOptions,
  RateLimitResult,
} from './types.ts';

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

function buildRateLimitExceededResponse(
  retryAfterSeconds: number,
  corsHeaders: Record<string, string>,
  errorMessage?: string,
): Response {
  return createSecurityJsonResponse(
    {
      success: false,
      error: errorMessage ?? 'Too many requests',
      error_code: ERROR_CODES.rateLimited,
      retry_after_seconds: retryAfterSeconds,
    },
    HTTP_STATUS.tooManyRequests,
    corsHeaders,
    {
      [HTTP_HEADERS.retryAfter]: String(retryAfterSeconds),
    },
  );
}

export function shouldUseDistributedRateLimit(supabaseUrl: string): boolean {
  if (!supabaseUrl) {
    return false;
  }

  try {
    const host = new URL(supabaseUrl).hostname.toLowerCase();
    // Skip distributed RPC during mocked unit tests that use example.supabase.co
    if (host === 'example.supabase.co') {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function parseDistributedRateLimitRow(
  data: DistributedRateLimitRpcRow[] | DistributedRateLimitRpcRow | null,
): RateLimitResult | null {
  const row = Array.isArray(data) ? data[0] : data;
  if (
    !row ||
    typeof row.allowed !== 'boolean' ||
    typeof row.remaining !== 'number' ||
    typeof row.retry_after_seconds !== 'number'
  ) {
    return null;
  }

  return {
    allowed: row.allowed,
    remaining: row.remaining,
    retryAfterSeconds: row.retry_after_seconds,
  };
}

export async function enforceDistributedRateLimit(
  client: DistributedRateLimitClient,
  options: RateLimitOptions,
): Promise<RateLimitResult> {
  try {
    const { data, error } = await client.rpc('check_and_increment_rate_limit', {
      p_key: options.key,
      p_window_ms: options.windowMs,
      p_max_hits: options.maxHits,
    });

    if (error) {
      console.warn('[security] distributed rate limit RPC failed; falling back to in-memory', {
        key: options.key,
        code: error.code ?? null,
        message: error.message ?? null,
      });
      return enforceInMemoryRateLimit(options);
    }

    const parsed = parseDistributedRateLimitRow(data);
    if (!parsed) {
      console.warn(
        '[security] distributed rate limit RPC returned unexpected payload; falling back to in-memory',
        { key: options.key },
      );
      return enforceInMemoryRateLimit(options);
    }

    return parsed;
  } catch (err) {
    console.warn('[security] distributed rate limit RPC threw; falling back to in-memory', {
      key: options.key,
      error: err instanceof Error ? err.message : String(err),
    });
    return enforceInMemoryRateLimit(options);
  }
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

  return buildRateLimitExceededResponse(
    rateLimit.retryAfterSeconds,
    options.corsHeaders,
    options.errorMessage,
  );
}

export async function enforceDistributedPublicRateLimit(
  options: DistributedPublicRateLimitGuardOptions,
): Promise<Response | null> {
  const sourceIdentity = getRequestIdentityForRateLimit(options.req, options.origin);
  const isSuspicious = isSuspiciousRequest(options.req);
  const effectiveMaxHits = isSuspicious
    ? Math.max(1, Math.ceil(options.maxHits * RATE_LIMIT.suspiciousRequestMultiplier))
    : options.maxHits;

  const rateLimitOptions: RateLimitOptions = {
    key: `${options.scope}:${sourceIdentity}`,
    windowMs: options.windowMs,
    maxHits: effectiveMaxHits,
  };

  const rateLimit = options.client
    ? await enforceDistributedRateLimit(options.client, rateLimitOptions)
    : enforceInMemoryRateLimit(rateLimitOptions);

  if (rateLimit.allowed) {
    return null;
  }

  return buildRateLimitExceededResponse(
    rateLimit.retryAfterSeconds,
    options.corsHeaders,
    options.errorMessage,
  );
}
