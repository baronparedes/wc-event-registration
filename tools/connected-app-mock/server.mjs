import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { URL, fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const localEnvPath = path.join(__dirname, '.env');

function loadLocalEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (key && process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

loadLocalEnvFile(localEnvPath);

const PORT = Number(process.env.MOCK_APP_PORT ?? 4318);
const WELCOME_HUB_URL = (process.env.WELCOME_HUB_URL ?? 'http://localhost:5173').replace(/\/$/, '');
const WELCOME_HUB_API_BASE = (
  process.env.WELCOME_HUB_API_BASE ?? 'http://127.0.0.1:54321/functions/v1'
).replace(/\/$/, '');
const APP_SLUG = process.env.WELCOME_HUB_APP_SLUG ?? 'miner-companion';
const APP_KEY =
  process.env.WELCOME_HUB_APP_KEY ?? 'wh_app_local_dev_miner_companion_key_do_not_use_in_prod';
const WEBHOOK_SECRET = process.env.WELCOME_HUB_WEBHOOK_SECRET ?? 'local-webhook-secret';
const REDIRECT_URI = `http://localhost:${PORT}/auth/welcome-hub/callback`;

// In-memory local dev stores
const sessions = new Map(); // sessionId -> { auth_user_id, email, member_id, access, lastCheck, linkedAt }
const seenWebhookEvents = new Set();
const webhookLogs = [];

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function parseCookies(req) {
  const header = req.headers.cookie ?? '';
  const cookies = {};
  for (const part of header.split(';')) {
    const [rawKey, ...rest] = part.trim().split('=');
    if (!rawKey) continue;
    cookies[rawKey] = decodeURIComponent(rest.join('='));
  }
  return cookies;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function sendHtml(res, status, html, extraHeaders = {}) {
  res.writeHead(status, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(html);
}

function sendJson(res, status, body) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(body, null, 2));
}

function verifyWebhookSignature(signatureHeader, rawBody, secret) {
  if (!signatureHeader || !secret) {
    return { valid: false, reason: 'missing_signature_or_secret' };
  }
  const parts = Object.fromEntries(
    signatureHeader.split(',').map((pair) => {
      const [k, v] = pair.split('=');
      return [k?.trim(), v?.trim()];
    }),
  );
  const ts = Number(parts.t);
  const v1 = parts.v1 ?? '';
  if (!Number.isFinite(ts) || !v1) {
    return { valid: false, reason: 'malformed_header' };
  }
  const skewSeconds = Math.abs(Math.floor(Date.now() / 1000) - ts);
  if (skewSeconds > 300) {
    return { valid: false, reason: `timestamp_skew_${skewSeconds}s` };
  }
  const expected = crypto.createHmac('sha256', secret).update(`${ts}.${rawBody}`).digest('hex');
  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(v1, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false, reason: 'hmac_mismatch' };
  }
  return { valid: true, reason: null };
}

function renderLayout(title, bodyHtml) {
  const sdkScriptUrl = `${WELCOME_HUB_URL}/sdk/v1/signin-button.js`;
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(title)}</title>
  <script src="${escapeHtml(sdkScriptUrl)}" async></script>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #0f172a; color: #e2e8f0; margin: 0; padding: 2rem; line-height: 1.5; }
    .container { max-width: 780px; margin: 0 auto; display: flex; flex-direction: column; gap: 1.25rem; }
    .card { background: #1e293b; border: 1px solid #334155; border-radius: 14px; padding: 1.25rem 1.5rem; }
    h1, h2 { margin: 0 0 0.5rem; }
    h1 { font-size: 1.4rem; }
    h2 { font-size: 1rem; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.04em; }
    p { margin: 0.35rem 0; color: #cbd5e1; }
    .muted { color: #94a3b8; font-size: 0.875rem; }
    .row { display: flex; flex-wrap: wrap; gap: 0.75rem; align-items: center; margin-top: 1rem; }
    .showcase-grid { display: grid; gap: 0.85rem; margin-top: 0.9rem; }
    .showcase-row { display: flex; flex-wrap: wrap; gap: 0.75rem; align-items: center; padding: 0.9rem 1rem; border-radius: 10px; border: 1px solid #334155; background: #0f172a; }
    .showcase-row.light-surface { background: #f8fafc; border-color: #cbd5e1; color: #0f172a; }
    .showcase-label { width: 100%; font-size: 0.75rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; color: #94a3b8; }
    .showcase-row.light-surface .showcase-label { color: #475569; }
    a.btn, button.btn { display: inline-flex; align-items: center; gap: 0.4rem; padding: 0.6rem 1rem; border-radius: 8px; border: 1px solid #475569; background: #0ea5e9; color: #0f172a; font-weight: 600; text-decoration: none; cursor: pointer; font-size: 0.9rem; }
    a.btn.secondary, button.btn.secondary { background: transparent; color: #e2e8f0; }
    a.btn.danger, button.btn.danger { background: #ef4444; color: #fff; border-color: #dc2626; }
    pre { background: #020617; border: 1px solid #334155; border-radius: 8px; padding: 0.85rem; overflow-x: auto; font-size: 0.8rem; color: #38bdf8; }
    .badge { display: inline-block; padding: 0.15rem 0.55rem; border-radius: 999px; font-size: 0.75rem; font-weight: 600; background: #0f766e; color: #ccfbf1; }
    .badge.err { background: #991b1b; color: #fee2e2; }
    code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.85em; }
  </style>
</head>
<body>
  <div class="container">
    ${bodyHtml}
  </div>
</body>
</html>`;
}

function startWelcomeHubLogin(res) {
  const state = crypto.randomBytes(16).toString('hex');
  const connectUrl = new URL(`${WELCOME_HUB_URL}/connect/${encodeURIComponent(APP_SLUG)}`);
  connectUrl.searchParams.set('redirect_uri', REDIRECT_URI);
  connectUrl.searchParams.set('state', state);

  res.writeHead(302, {
    Location: connectUrl.toString(),
    'Set-Cookie': `mock_oauth_state=${state}; HttpOnly; Secure; Path=/; SameSite=Lax`,
  });
  res.end();
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://localhost:${PORT}`);
  const cookies = parseCookies(req);
  const sessionId = cookies.mock_session;
  const session = sessionId ? sessions.get(sessionId) : null;

  // 1. Start broker login
  if (req.method === 'GET' && url.pathname === '/login') {
    startWelcomeHubLogin(res);
    return;
  }

  // 2. Broker callback -> server-to-server code exchange
  if (req.method === 'GET' && url.pathname === '/auth/welcome-hub/callback') {
    const code = url.searchParams.get('code') ?? '';
    const state = url.searchParams.get('state') ?? '';
    const expectedState = cookies.mock_oauth_state ?? '';

    if (!state || !expectedState || state !== expectedState) {
      sendHtml(
        res,
        400,
        renderLayout(
          'CSRF State Mismatch',
          `<div class="card">
            <h1>Sign-in rejected <span class="badge err">CSRF State Mismatch</span></h1>
            <p>The <code>state</code> parameter did not match your browser cookie.</p>
            <div class="row"><a class="btn" href="/">Back to Mock App</a></div>
          </div>`,
        ),
      );
      return;
    }

    try {
      const exchangeRes = await fetch(`${WELCOME_HUB_API_BASE}/app-auth-exchange`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-app-key': APP_KEY,
        },
        body: JSON.stringify({ code, redirect_uri: REDIRECT_URI }),
      });

      const payload = await exchangeRes.json().catch(() => ({ error: 'Invalid JSON response' }));

      if (!exchangeRes.ok || !payload.member_active || !payload.access?.enabled) {
        sendHtml(
          res,
          403,
          renderLayout(
            'Access Refused',
            `<div class="card">
              <h1>Access Refused <span class="badge err">${escapeHtml(payload.reason ?? `HTTP ${exchangeRes.status}`)}</span></h1>
              <p>Welcome Hub denied access for this account (fail-closed).</p>
              <pre>${escapeHtml(JSON.stringify(payload, null, 2))}</pre>
              <div class="row">
                <a class="btn" href="/login">Try Again</a>
                <a class="btn secondary" href="/">Home</a>
              </div>
            </div>`,
          ),
        );
        return;
      }

      const newSessionId = crypto.randomBytes(24).toString('hex');
      sessions.set(newSessionId, {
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

      res.writeHead(302, {
        Location: '/',
        'Set-Cookie': [
          `mock_session=${newSessionId}; HttpOnly; Secure; Path=/; SameSite=Lax`,
          'mock_oauth_state=; HttpOnly; Secure; Path=/; Max-Age=0; SameSite=Lax',
        ],
      });
      res.end();
      return;
    } catch (err) {
      sendHtml(
        res,
        502,
        renderLayout(
          'Exchange Failed',
          `<div class="card">
            <h1>Welcome Hub Unreachable</h1>
            <p>${escapeHtml(err instanceof Error ? err.message : String(err))}</p>
            <div class="row"><a class="btn secondary" href="/">Back</a></div>
          </div>`,
        ),
      );
      return;
    }
  }

  // 3. Live server-to-server access check (simulates pre-action check)
  if (req.method === 'POST' && url.pathname === '/check') {
    if (!session) {
      res.writeHead(302, { Location: '/' });
      res.end();
      return;
    }

    try {
      const checkRes = await fetch(`${WELCOME_HUB_API_BASE}/app-access-check`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-app-key': APP_KEY,
        },
        body: JSON.stringify({ auth_user_id: session.auth_user_id }),
      });

      const payload = await checkRes.json().catch(() => ({ error: 'Invalid JSON response' }));

      if (!checkRes.ok || !payload.member_active || !payload.access?.enabled) {
        sessions.delete(sessionId);
        sendHtml(
          res,
          403,
          renderLayout(
            'Session Ended',
            `<div class="card">
              <h1>Session Ended <span class="badge err">${escapeHtml(payload.reason ?? `HTTP ${checkRes.status}`)}</span></h1>
              <p>Live check returned access disabled. Your local mock session was terminated immediately.</p>
              <pre>${escapeHtml(JSON.stringify(payload, null, 2))}</pre>
              <div class="row"><a class="btn" href="/">Back to Login</a></div>
            </div>`,
            { 'Set-Cookie': 'mock_session=; HttpOnly; Secure; Path=/; Max-Age=0; SameSite=Lax' },
          ),
        );
        return;
      }

      session.access = payload.access;
      session.full_name = payload.full_name ?? session.full_name;
      session.avatar_url = payload.avatar_url ?? session.avatar_url;
      session.lastPayload = payload;
      res.writeHead(302, { Location: '/' });
      res.end();
      return;
    } catch (err) {
      sendHtml(
        res,
        502,
        renderLayout(
          'Check Failed',
          `<div class="card">
            <h1>Live Check Failed (Fail-Closed)</h1>
            <p>${escapeHtml(err instanceof Error ? err.message : String(err))}</p>
            <div class="row"><a class="btn secondary" href="/">Back</a></div>
          </div>`,
        ),
      );
      return;
    }
  }

  // 4. Sign out
  if (req.method === 'POST' && url.pathname === '/logout') {
    if (sessionId) sessions.delete(sessionId);
    res.writeHead(302, {
      Location: '/',
      'Set-Cookie': 'mock_session=; HttpOnly; Secure; Path=/; Max-Age=0; SameSite=Lax',
    });
    res.end();
    return;
  }

  // 5. Revocation webhook receiver
  if (req.method === 'POST' && url.pathname === '/api/webhooks/welcome-hub') {
    const rawBody = await readBody(req);
    const eventId = String(req.headers['x-welcome-hub-event-id'] ?? '');
    const sigHeader = String(req.headers['x-welcome-hub-signature'] ?? '');
    const sigCheck = verifyWebhookSignature(sigHeader, rawBody, WEBHOOK_SECRET);

    let parsed = null;
    try {
      parsed = JSON.parse(rawBody);
    } catch {
      parsed = { raw: rawBody };
    }

    const isDuplicate = Boolean(eventId && seenWebhookEvents.has(eventId));
    let terminatedSessions = 0;

    if (sigCheck.valid && !isDuplicate && parsed?.auth_user_id) {
      if (eventId) seenWebhookEvents.add(eventId);
      for (const [sid, s] of sessions.entries()) {
        if (s.auth_user_id === parsed.auth_user_id) {
          sessions.delete(sid);
          terminatedSessions += 1;
        }
      }
    }

    webhookLogs.unshift({
      received_at: new Date().toISOString(),
      event_id: eventId || null,
      signature_valid: sigCheck.valid,
      signature_error: sigCheck.reason,
      duplicate: isDuplicate,
      terminated_sessions: terminatedSessions,
      payload: parsed,
    });
    if (webhookLogs.length > 20) webhookLogs.length = 20;

    if (!sigCheck.valid) {
      sendJson(res, 401, { ok: false, error: sigCheck.reason });
      return;
    }

    sendJson(res, 200, {
      ok: true,
      duplicate: isDuplicate,
      terminated_sessions: terminatedSessions,
    });
    return;
  }

  // 6. Home dashboard (auto-initiates Welcome Hub SSO when launched with ?sso=welcome-hub)
  if (req.method === 'GET' && url.pathname === '/') {
    if (!session && url.searchParams.get('sso') === 'welcome-hub') {
      startWelcomeHubLogin(res);
      return;
    }

    const maskedKey = APP_KEY.length > 14 ? `${APP_KEY.slice(0, 14)}…` : '***';

    const initials = escapeHtml(
      (session?.full_name ?? session?.email ?? '?').slice(0, 2).toUpperCase(),
    );
    const fallbackAvatarStyle =
      'width:52px;height:52px;border-radius:999px;background:#334155;align-items:center;justify-content:center;font-weight:700;color:#e2e8f0;flex-shrink:0;';
    const avatarHtml = session?.avatar_url
      ? `<img src="${escapeHtml(session.avatar_url)}" alt="${escapeHtml(session.full_name ?? session.email ?? 'Member')} avatar" style="width:52px;height:52px;border-radius:999px;object-fit:cover;border:1px solid #475569;flex-shrink:0;" onerror="this.style.display='none';this.nextElementSibling.style.display='flex';" /><div style="display:none;${fallbackAvatarStyle}">${initials}</div>`
      : `<div style="display:flex;${fallbackAvatarStyle}">${initials}</div>`;

    const sessionHtml = session
      ? `<div class="card">
          <div style="display:flex;align-items:center;gap:0.9rem;margin-bottom:0.75rem;">
            ${avatarHtml}
            <div>
              <h1 style="margin:0;">${escapeHtml(session.full_name ?? 'Signed in via Welcome Hub')} <span class="badge">Active Session</span></h1>
              <p class="muted" style="margin:0.15rem 0 0;">${escapeHtml(session.email)}</p>
            </div>
          </div>
          <p><strong>Member ID:</strong> <code>${escapeHtml(session.member_id)}</code></p>
          <p><strong>Auth User ID:</strong> <code>${escapeHtml(session.auth_user_id)}</code></p>
          <p><strong>Roles:</strong> <code>${escapeHtml(JSON.stringify(session.access?.roles ?? []))}</code></p>
          <div class="row">
            <form method="POST" action="/check"><button class="btn" type="submit">Run Live Access Check</button></form>
            <form method="POST" action="/logout"><button class="btn secondary" type="submit">Sign Out</button></form>
          </div>
          <h2 style="margin-top:1.25rem">Latest Welcome Hub Response</h2>
          <pre>${escapeHtml(JSON.stringify(session.lastPayload, null, 2))}</pre>
        </div>`
      : `<div class="card">
          <h1>Connected App Local Mock</h1>
          <p>Simulates a portfolio partner app authenticating through Welcome Hub&apos;s broker flow with zero Supabase keys.</p>
          <div class="row">
            <welcome-hub-signin href="/login"></welcome-hub-signin>
          </div>
        </div>`;

    const sdkShowcaseHtml = `<div class="card">
      <h2>Shared Sign-in Component Showcase</h2>
      <p class="muted">Loaded live from <code>${escapeHtml(WELCOME_HUB_URL)}/sdk/v1/signin-button.js</code> via Shadow DOM Web Component (<code>&lt;welcome-hub-signin&gt;</code>).</p>
      <div class="showcase-grid">
        <div class="showcase-row">
          <span class="showcase-label">Themes on dark surface (brand, dark, auto)</span>
          <welcome-hub-signin href="/login" theme="brand"></welcome-hub-signin>
          <welcome-hub-signin href="/login" theme="dark"></welcome-hub-signin>
          <welcome-hub-signin href="/login" theme="auto"></welcome-hub-signin>
        </div>
        <div class="showcase-row light-surface">
          <span class="showcase-label">Themes on light surface (brand, light, auto)</span>
          <welcome-hub-signin href="/login" theme="brand"></welcome-hub-signin>
          <welcome-hub-signin href="/login" theme="light"></welcome-hub-signin>
          <welcome-hub-signin href="/login" theme="auto"></welcome-hub-signin>
        </div>
        <div class="showcase-row">
          <span class="showcase-label">Sizes (sm, md, lg)</span>
          <welcome-hub-signin href="/login" size="sm"></welcome-hub-signin>
          <welcome-hub-signin href="/login" size="md"></welcome-hub-signin>
          <welcome-hub-signin href="/login" size="lg"></welcome-hub-signin>
        </div>
        <div class="showcase-row">
          <span class="showcase-label">Custom label, states &amp; JS event</span>
          <welcome-hub-signin id="mock-event-demo" label="Continue with Welcome Hub"></welcome-hub-signin>
          <welcome-hub-signin label="Signing in…" loading></welcome-hub-signin>
          <welcome-hub-signin disabled></welcome-hub-signin>
        </div>
        <div class="showcase-row">
          <span class="showcase-label">Full-width</span>
          <welcome-hub-signin href="/login" full-width></welcome-hub-signin>
        </div>
      </div>
      <p id="mock-event-log" class="muted" style="margin-top:0.75rem;">Tip: Click &ldquo;Continue with Welcome Hub&rdquo; to test the <code>welcome-hub-signin</code> custom event without navigation.</p>
      <script>
        (function () {
          var el = document.getElementById('mock-event-demo');
          var log = document.getElementById('mock-event-log');
          if (!el || !log) return;
          el.addEventListener('welcome-hub-signin', function () {
            log.textContent = 'Received "welcome-hub-signin" CustomEvent at ' + new Date().toLocaleTimeString();
          });
        })();
      </script>
    </div>`;

    const configHtml = `<div class="card">
      <h2>Mock App Configuration</h2>
      <p class="muted"><strong>App Slug:</strong> <code>${escapeHtml(APP_SLUG)}</code></p>
      <p class="muted"><strong>Welcome Hub URL:</strong> <code>${escapeHtml(WELCOME_HUB_URL)}</code></p>
      <p class="muted"><strong>Sign-in SDK URL:</strong> <code>${escapeHtml(WELCOME_HUB_URL)}/sdk/v1/signin-button.js</code></p>
      <p class="muted"><strong>API Base:</strong> <code>${escapeHtml(WELCOME_HUB_API_BASE)}</code></p>
      <p class="muted"><strong>Redirect URI:</strong> <code>${escapeHtml(REDIRECT_URI)}</code></p>
      <p class="muted"><strong>API Key:</strong> <code>${escapeHtml(maskedKey)}</code></p>
      <p class="muted"><strong>Webhook Endpoint:</strong> <code>http://host.docker.internal:${PORT}/api/webhooks/welcome-hub</code></p>
    </div>`;

    const webhookHtml = `<div class="card">
      <h2>Received Revocation Webhooks (${webhookLogs.length})</h2>
      ${
        webhookLogs.length === 0
          ? '<p class="muted">No webhooks received yet.</p>'
          : `<pre>${escapeHtml(JSON.stringify(webhookLogs, null, 2))}</pre>`
      }
    </div>`;

    sendHtml(
      res,
      200,
      renderLayout(
        'Connected App Local Mock',
        sessionHtml + sdkShowcaseHtml + configHtml + webhookHtml,
      ),
    );
    return;
  }

  sendJson(res, 404, { error: 'Not found' });
});

server.listen(PORT, () => {
  console.log(`\n🔌 Connected App Local Mock running at http://localhost:${PORT}`);
  console.log(`   App Slug:     ${APP_SLUG}`);
  console.log(`   Redirect URI: ${REDIRECT_URI}`);
  console.log(`   Welcome Hub:  ${WELCOME_HUB_URL}`);
  console.log(`   API Base:     ${WELCOME_HUB_API_BASE}\n`);
});
