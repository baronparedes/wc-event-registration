import crypto from 'node:crypto';
import { URL } from 'node:url';

/**
 * Core Welcome Hub Broker Integration (v1)
 *
 * Copy these helpers into your own backend. Your app NEVER needs Welcome Hub's
 * Supabase URL, anon key, service-role key, or any user JWT — only your server
 * `x-app-key` (`wh_app_...`) stored in server environment variables.
 */

/**
 * Step 1: Generate a random CSRF `state` token and the Welcome Hub `/connect/<slug>` URL.
 * Store `state` in an HttpOnly cookie (or server session) and redirect the browser to `url`.
 */
export function buildConnectRedirect({ welcomeHubUrl, appSlug, redirectUri }) {
  const state = crypto.randomBytes(16).toString('hex');
  const connectUrl = new URL(`${welcomeHubUrl}/connect/${encodeURIComponent(appSlug)}`);
  connectUrl.searchParams.set('redirect_uri', redirectUri);
  connectUrl.searchParams.set('state', state);

  return { state, url: connectUrl.toString() };
}

/**
 * Step 2: Exchange the 60-second single-use `code` from the callback query string
 * for the volunteer's identity and access decision (server-to-server).
 */
export async function exchangeAuthCode({ apiBase, appKey, code, redirectUri }) {
  const response = await fetch(`${apiBase}/app-auth-exchange`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-app-key': appKey,
    },
    body: JSON.stringify({ code, redirect_uri: redirectUri }),
  });

  const payload = await response.json().catch(() => ({ error: 'Invalid JSON response' }));
  return { ok: response.ok, status: response.status, payload };
}

/**
 * Step 3: Live server-to-server access check.
 * Call this before sensitive actions whenever your positive cache (`cache_ttl_seconds`) expires.
 */
export async function checkMemberAccess({ apiBase, appKey, authUserId }) {
  const response = await fetch(`${apiBase}/app-access-check`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-app-key': appKey,
    },
    body: JSON.stringify({ auth_user_id: authUserId }),
  });

  const payload = await response.json().catch(() => ({ error: 'Invalid JSON response' }));
  return { ok: response.ok, status: response.status, payload };
}

/**
 * Fail-closed guard: access is ONLY allowed when HTTP 200 AND both
 * `member_active === true` AND `access.enabled === true`.
 */
export function isAccessGranted(result) {
  return Boolean(result.ok && result.payload?.member_active && result.payload?.access?.enabled);
}
