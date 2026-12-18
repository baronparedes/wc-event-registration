import crypto from 'node:crypto';

/**
 * In-memory local dev store (replace with your own database/session store in production).
 */
const sessions = new Map();
const seenWebhookEvents = new Set();
const webhookLogs = [];

export function createSession(payload) {
  const sessionId = crypto.randomBytes(24).toString('hex');
  sessions.set(sessionId, {
    auth_user_id: payload.auth_user_id,
    email: payload.email,
    member_id: payload.member_id,
    full_name: payload.full_name ?? null,
    avatar_url: payload.avatar_url ?? null,
    access: payload.access,
    cache_ttl_seconds: payload.cache_ttl_seconds,
    lastPayload: payload,
    linkedAt: new Date().toISOString(),
  });
  return sessionId;
}

export function getSession(sessionId) {
  return sessionId ? (sessions.get(sessionId) ?? null) : null;
}

export function deleteSession(sessionId) {
  if (sessionId) sessions.delete(sessionId);
}

export function revokeSessionsForUser(authUserId) {
  let count = 0;
  for (const [sid, session] of sessions.entries()) {
    if (session.auth_user_id === authUserId) {
      sessions.delete(sid);
      count += 1;
    }
  }
  return count;
}

export function isDuplicateWebhookEvent(eventId) {
  return Boolean(eventId && seenWebhookEvents.has(eventId));
}

export function markWebhookEventSeen(eventId) {
  if (eventId) seenWebhookEvents.add(eventId);
}

export function recordWebhookLog(entry) {
  webhookLogs.unshift(entry);
  if (webhookLogs.length > 20) webhookLogs.length = 20;
}

export function getWebhookLogs() {
  return webhookLogs;
}
