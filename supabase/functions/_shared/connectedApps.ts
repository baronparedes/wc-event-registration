import { z } from 'zod';

import { HTTP_STATUS } from './constants.ts';
import { errorResponse, jsonResponse } from './http.ts';

export const CONNECTED_APP_CONTRACT_VERSION = 'v1' as const;
export const CONNECTED_APP_KEY_PREFIX = 'wh_app_' as const;
export const POSITIVE_ACCESS_CACHE_TTL_SECONDS = 300;
export const MAX_WEBHOOK_DELIVERY_ATTEMPTS = 5;

export const CONNECTED_APP_ACCESS_REASONS = [
  'no_member',
  'ambiguous_member',
  'inactive_member',
  'not_granted',
  'expired',
  'app_disabled',
] as const;

export type ConnectedAppAccessReason = (typeof CONNECTED_APP_ACCESS_REASONS)[number] | null;

export interface ConnectedAppAccessResponse {
  version: typeof CONNECTED_APP_CONTRACT_VERSION;
  app: string;
  auth_user_id: string;
  email: string | null;
  email_verified: boolean;
  member_id: string | null;
  full_name: string | null;
  avatar_url: string | null;
  member_active: boolean;
  access: {
    enabled: boolean;
    roles: string[];
    expires_at: string | null;
  };
  reason: ConnectedAppAccessReason;
  cache_ttl_seconds: number;
}

export interface ConnectedAppRow {
  slug: string;
  name: string;
  description: string;
  icon_url: string | null;
  launch_url: string | null;
  redirect_urls: string[];
  allowed_roles: string[];
  webhook_url: string | null;
  webhook_secret_vault_name: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ConnectedAppKeyRow {
  id: string;
  app_slug: string;
  key_prefix: string;
  label: string;
  created_by: string | null;
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
}

const resolveAccessRpcSchema = z.object({
  app: z.string(),
  auth_user_id: z.string().uuid(),
  email: z.string().nullable(),
  email_verified: z.boolean(),
  member_id: z.string().nullable(),
  full_name: z.string().nullable().optional(),
  member_active: z.boolean(),
  access: z.object({
    enabled: z.boolean(),
    roles: z.array(z.string()),
    expires_at: z.string().nullable(),
  }),
  reason: z.enum(CONNECTED_APP_ACCESS_REASONS).nullable(),
  cache_ttl_seconds: z.number().int().min(0),
  _user_id: z.string().uuid().nullable().optional(),
  _avatar_object_key: z.string().nullable().optional(),
});

export function buildMemberAvatarPublicUrl(
  avatarObjectKey: string | null | undefined,
  supabaseUrl?: string,
): string | null {
  const trimmedKey = avatarObjectKey?.trim() ?? '';
  if (!trimmedKey) return null;
  if (/^https?:\/\//i.test(trimmedKey)) return trimmedKey;
  const base = (supabaseUrl ?? Deno.env.get('SUPABASE_URL') ?? '').trim().replace(/\/$/, '');
  if (!base) return null;
  const encodedPath = trimmedKey
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
  return `${base}/storage/v1/object/public/member_avatars/${encodedPath}`;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) {
    binary += String.fromCharCode(b);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function sha256Hex(value: string): Promise<string> {
  const encoded = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return bytesToHex(new Uint8Array(digest));
}

export async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return bytesToHex(new Uint8Array(signature));
}

export function generateRandomToken(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return bytesToBase64Url(bytes);
}

export function generateConnectedAppKey(): { plaintext: string; prefix: string } {
  const plaintext = `${CONNECTED_APP_KEY_PREFIX}${generateRandomToken(32)}`;
  const prefix = plaintext.slice(0, 15);
  return { plaintext, prefix };
}

export function generateOneTimeAuthCode(): string {
  return generateRandomToken(32);
}

export function withNoStoreHeaders(corsHeaders: Record<string, string>): Record<string, string> {
  return {
    ...corsHeaders,
    'Cache-Control': 'no-store',
  };
}

export function noStoreJsonResponse(
  corsHeaders: Record<string, string>,
  body: unknown,
  status: number = HTTP_STATUS.ok,
): Response {
  return jsonResponse(withNoStoreHeaders(corsHeaders), body, status);
}

export function noStoreErrorResponse(
  corsHeaders: Record<string, string>,
  status: number,
  error: string,
  details?: string,
): Response {
  return errorResponse(withNoStoreHeaders(corsHeaders), status, error, details);
}

export function buildDeniedAccessResponse(
  appSlug: string,
  authUserId: string,
  reason: Exclude<ConnectedAppAccessReason, null>,
): ConnectedAppAccessResponse {
  return {
    version: CONNECTED_APP_CONTRACT_VERSION,
    app: appSlug,
    auth_user_id: authUserId,
    email: null,
    email_verified: false,
    member_id: null,
    full_name: null,
    avatar_url: null,
    member_active: false,
    access: {
      enabled: false,
      roles: [],
      expires_at: null,
    },
    reason,
    cache_ttl_seconds: 0,
  };
}

export function parseResolveAppAccessPayload(
  raw: unknown,
  supabaseUrl?: string,
): { response: ConnectedAppAccessResponse; userId: string | null } | null {
  const parsed = resolveAccessRpcSchema.safeParse(raw);
  if (!parsed.success) {
    return null;
  }

  const data = parsed.data;
  const response: ConnectedAppAccessResponse = {
    version: CONNECTED_APP_CONTRACT_VERSION,
    app: data.app,
    auth_user_id: data.auth_user_id,
    email: data.email,
    email_verified: data.email_verified,
    member_id: data.member_id,
    full_name: data.full_name ?? null,
    avatar_url: buildMemberAvatarPublicUrl(data._avatar_object_key, supabaseUrl),
    member_active: data.member_active,
    access: {
      enabled: data.access.enabled,
      roles: data.access.roles,
      expires_at: data.access.expires_at,
    },
    reason: data.reason,
    cache_ttl_seconds: data.access.enabled ? data.cache_ttl_seconds : 0,
  };

  return {
    response,
    userId: data._user_id ?? null,
  };
}

export function isValidRedirectUri(
  redirectUri: string,
  allowedRedirectUrls: readonly string[],
): boolean {
  const trimmed = redirectUri.trim();
  if (!trimmed) return false;
  return allowedRedirectUrls.includes(trimmed);
}

export async function buildWebhookSignatureHeader(
  secret: string,
  timestampSeconds: number,
  rawBody: string,
): Promise<string> {
  const mac = await hmacSha256Hex(secret, `${timestampSeconds}.${rawBody}`);
  return `t=${timestampSeconds},v1=${mac}`;
}

export interface UntypedSupabaseQueryResult<T = unknown> {
  data: T | null;
  error: { message?: string; code?: string } | null;
}

export interface ConnectedAppDbClient {
  from: (table: string) => {
    select: (columns: string) => {
      eq: (
        col: string,
        val: unknown,
      ) => {
        eq: (
          col: string,
          val: unknown,
        ) => {
          maybeSingle: () => Promise<UntypedSupabaseQueryResult>;
        };
        is: (
          col: string,
          val: null,
        ) => {
          maybeSingle: () => Promise<UntypedSupabaseQueryResult>;
        };
        maybeSingle: () => Promise<UntypedSupabaseQueryResult>;
        order: (col: string, opts?: { ascending?: boolean }) => Promise<UntypedSupabaseQueryResult>;
      };
      order: (col: string, opts?: { ascending?: boolean }) => Promise<UntypedSupabaseQueryResult>;
    };
    insert: (values: Record<string, unknown>) => {
      select: (columns: string) => {
        single: () => Promise<UntypedSupabaseQueryResult>;
      };
    } & PromiseLike<UntypedSupabaseQueryResult>;
    update: (values: Record<string, unknown>) => {
      eq: (
        col: string,
        val: unknown,
      ) => {
        eq: (
          col: string,
          val: unknown,
        ) => {
          is: (
            col: string,
            val: null,
          ) => {
            select: (columns: string) => {
              maybeSingle: () => Promise<UntypedSupabaseQueryResult>;
            };
          };
        };
        select: (columns: string) => {
          maybeSingle: () => Promise<UntypedSupabaseQueryResult>;
        };
      } & PromiseLike<UntypedSupabaseQueryResult>;
    };
  };
  rpc: (fn: string, args?: Record<string, unknown>) => Promise<UntypedSupabaseQueryResult>;
}

export type AppKeyAuthResult =
  | {
      ok: true;
      keyId: string;
      keyPrefix: string;
      app: ConnectedAppRow;
    }
  | {
      ok: false;
    };

export async function authenticateAppKey(
  client: ConnectedAppDbClient,
  rawKey: string | null,
): Promise<AppKeyAuthResult> {
  const trimmedKey = rawKey?.trim() ?? '';
  if (!trimmedKey) {
    return { ok: false };
  }

  const keyHash = await sha256Hex(trimmedKey);
  const { data: keyRow, error: keyError } = await client
    .from('connected_app_keys')
    .select('id, app_slug, key_prefix, revoked_at')
    .eq('key_hash', keyHash)
    .is('revoked_at', null)
    .maybeSingle();

  if (keyError || !keyRow || typeof keyRow !== 'object') {
    return { ok: false };
  }

  const keyRecord = keyRow as { id: string; app_slug: string; key_prefix: string };

  const { data: appRow, error: appError } = await client
    .from('connected_apps')
    .select('*')
    .eq('slug', keyRecord.app_slug)
    .maybeSingle();

  if (appError || !appRow || typeof appRow !== 'object') {
    return { ok: false };
  }

  // Best-effort last_used_at update; do not fail auth if this update fails.
  try {
    await client
      .from('connected_app_keys')
      .update({ last_used_at: new Date().toISOString() })
      .eq('id', keyRecord.id);
  } catch {
    // Non-blocking audit timestamp
  }

  return {
    ok: true,
    keyId: keyRecord.id,
    keyPrefix: keyRecord.key_prefix,
    app: appRow as ConnectedAppRow,
  };
}

export async function recordAppAccessEvent(
  client: ConnectedAppDbClient,
  params: {
    appSlug: string;
    authUserId: string | null;
    userId: string | null;
    event: 'code_issued' | 'exchange' | 'check' | 'webhook_sent' | 'webhook_failed';
    result: string;
    reason?: string | null;
    requestId?: string | null;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  try {
    await client.from('app_access_events').insert({
      app_slug: params.appSlug,
      auth_user_id: params.authUserId,
      user_id: params.userId,
      event: params.event,
      result: params.result,
      reason: params.reason ?? null,
      request_id: params.requestId ?? null,
      metadata: params.metadata ?? {},
    });
  } catch (err) {
    console.error('[connectedApps] Failed to record app_access_events row:', err);
  }
}

export async function checkPerAppKeyRateLimit(
  client: ConnectedAppDbClient,
  params: {
    scope: string;
    appSlug: string;
    keyId: string;
    windowMs: number;
    maxHits: number;
  },
): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  try {
    const { data, error } = await client.rpc('check_and_increment_rate_limit', {
      p_key: `${params.scope}:app:${params.appSlug}:${params.keyId}`,
      p_window_ms: params.windowMs,
      p_max_hits: params.maxHits,
    });

    if (error || !Array.isArray(data) || data.length === 0) {
      return { allowed: true, retryAfterSeconds: 0 };
    }

    const row = data[0] as { allowed?: boolean; retry_after_seconds?: number };
    return {
      allowed: row.allowed !== false,
      retryAfterSeconds: Math.max(1, Number(row.retry_after_seconds ?? 1)),
    };
  } catch {
    return { allowed: true, retryAfterSeconds: 0 };
  }
}
