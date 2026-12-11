import { createClient } from '@supabase/supabase-js';

import {
  AUTH,
  ENVIRONMENT,
  ENV_KEYS,
  ERROR_CODES,
  HTTP_HEADERS,
  HTTP_STATUS,
} from '../constants.ts';
import { createSecurityJsonResponse, getRequestIdentityForRateLimit } from './rateLimit.ts';

const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const DEFAULT_VERIFY_TIMEOUT_MS = 5_000;

export interface TurnstileVerifyOptions {
  token: string;
  secretKey: string;
  remoteIp?: string | null;
  timeoutMs?: number;
}

export type TurnstileVerifyResult = { ok: true } | { ok: false; errorCodes: string[] };

export interface CaptchaGuardOptions {
  req: Request;
  origin: string | null;
  corsHeaders: Record<string, string>;
  supabaseUrl: string;
  supabaseServiceKey: string;
  bypassForAuthenticated?: boolean;
}

export function shouldEnforceCaptcha(supabaseUrl: string): boolean {
  const secretKey = Deno.env.get(ENV_KEYS.turnstileSecretKey)?.trim() ?? '';
  if (!secretKey) {
    return false;
  }

  try {
    const host = new URL(supabaseUrl).hostname.toLowerCase();
    if (host === 'example.supabase.co') {
      return false;
    }
  } catch {
    return false;
  }

  const runtimeEnvironment = Deno.env.get('RUNTIME_ENV')?.trim().toLowerCase() ?? ENVIRONMENT.local;
  const forceLocal = Deno.env.get('ENFORCE_CAPTCHA_IN_LOCAL')?.trim().toLowerCase() === 'true';
  if (
    (runtimeEnvironment === ENVIRONMENT.local || runtimeEnvironment === 'development') &&
    !forceLocal
  ) {
    return false;
  }

  return true;
}

export async function verifyTurnstileToken(
  options: TurnstileVerifyOptions,
): Promise<TurnstileVerifyResult> {
  const { token, secretKey, remoteIp, timeoutMs = DEFAULT_VERIFY_TIMEOUT_MS } = options;
  const trimmedToken = token.trim();
  if (!trimmedToken) {
    return { ok: false, errorCodes: ['missing-input-response'] };
  }

  const body = new URLSearchParams();
  body.set('secret', secretKey);
  body.set('response', trimmedToken);
  if (remoteIp && !remoteIp.startsWith('origin:')) {
    body.set('remoteip', remoteIp);
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(TURNSTILE_VERIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
      signal: controller.signal,
    });

    if (!response.ok) {
      return { ok: false, errorCodes: [`http-${response.status}`] };
    }

    const payload = (await response.json()) as {
      success?: boolean;
      'error-codes'?: string[];
    };

    if (payload.success === true) {
      return { ok: true };
    }

    return {
      ok: false,
      errorCodes: Array.isArray(payload['error-codes'])
        ? payload['error-codes']
        : ['verification-failed'],
    };
  } catch (error) {
    const isAbort = error instanceof DOMException && error.name === 'AbortError';
    return {
      ok: false,
      errorCodes: [isAbort ? 'verification-timeout' : 'verification-network-error'],
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

async function hasAuthenticatedUserSession(
  req: Request,
  supabaseUrl: string,
  supabaseServiceKey: string,
): Promise<boolean> {
  const authHeader = req.headers.get(HTTP_HEADERS.authorization);
  if (!authHeader || !authHeader.startsWith(AUTH.bearerPrefix)) {
    return false;
  }

  const token = authHeader.replace(AUTH.bearerPrefix, '').trim();
  if (!token) {
    return false;
  }

  try {
    const authClient = createClient(supabaseUrl, supabaseServiceKey, {
      global: { headers: { [HTTP_HEADERS.authorization]: authHeader } },
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data, error } = await authClient.auth.getUser(token);
    return !error && Boolean(data?.user?.id);
  } catch {
    return false;
  }
}

export async function enforceCaptchaGuard(options: CaptchaGuardOptions): Promise<Response | null> {
  if (!shouldEnforceCaptcha(options.supabaseUrl)) {
    return null;
  }

  const bypassForAuthenticated = options.bypassForAuthenticated ?? true;
  if (
    bypassForAuthenticated &&
    (await hasAuthenticatedUserSession(
      options.req,
      options.supabaseUrl,
      options.supabaseServiceKey,
    ))
  ) {
    return null;
  }

  const secretKey = Deno.env.get(ENV_KEYS.turnstileSecretKey)?.trim() ?? '';
  const captchaToken = options.req.headers.get(HTTP_HEADERS.captchaToken)?.trim() ?? '';

  if (!captchaToken) {
    return createSecurityJsonResponse(
      {
        success: false,
        error:
          'Human verification is required. Please complete the verification check and try again.',
        error_code: ERROR_CODES.captchaFailed,
      },
      HTTP_STATUS.badRequest,
      options.corsHeaders,
    );
  }

  const remoteIp = getRequestIdentityForRateLimit(options.req, options.origin);
  const verification = await verifyTurnstileToken({
    token: captchaToken,
    secretKey,
    remoteIp,
  });

  if (!verification.ok) {
    console.warn('[security] Turnstile verification failed', {
      errorCodes: verification.errorCodes,
    });
    return createSecurityJsonResponse(
      {
        success: false,
        error: 'Human verification failed or expired. Please try again.',
        error_code: ERROR_CODES.captchaFailed,
      },
      HTTP_STATUS.badRequest,
      options.corsHeaders,
    );
  }

  return null;
}
