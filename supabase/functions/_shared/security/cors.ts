import {
  CORS,
  ENVIRONMENT,
  HTTP_HEADERS,
  HTTP_STATUS,
  LOCALHOST_HOSTNAMES,
  MIME_TYPES,
} from '../constants.ts';

const LOCALHOST_HOSTNAMES_SET = new Set<string>(LOCALHOST_HOSTNAMES);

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

// Keep deny responses intentionally generic to avoid exposing allowlist behavior.
export function createObscuredDenyResponse(corsHeaders: Record<string, string>) {
  return new Response(JSON.stringify({ success: false, error: 'Not found' }), {
    status: HTTP_STATUS.notFound,
    headers: { ...corsHeaders, [HTTP_HEADERS.contentType]: MIME_TYPES.json },
  });
}
