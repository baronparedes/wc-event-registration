import http from 'node:http';
import { URL } from 'node:url';

import { config } from './config.mjs';
import { verifyWebhookSignature } from './integration/webhook.mjs';
import {
  buildConnectRedirect,
  checkMemberAccess,
  exchangeAuthCode,
  isAccessGranted,
} from './integration/welcomeHubClient.mjs';
import { parseCookies, readBody, redirect, sendHtml, sendJson } from './lib/http.mjs';
import {
  createSession,
  deleteSession,
  getSession,
  getWebhookLogs,
  isDuplicateWebhookEvent,
  markWebhookEventSeen,
  recordWebhookLog,
  revokeSessionsForUser,
} from './lib/store.mjs';
import { renderGuidePage } from './views/guide.mjs';
import { renderHomePage } from './views/home.mjs';
import { renderErrorCard, renderLayout } from './views/layout.mjs';
import { renderShowcasePage } from './views/showcase.mjs';

const COOKIE_OPTS = 'HttpOnly; Secure; Path=/; SameSite=Lax';

function renderPage(title, bodyHtml) {
  return renderLayout({ title, welcomeHubUrl: config.welcomeHubUrl, bodyHtml });
}

function startLogin(res) {
  const { state, url } = buildConnectRedirect({
    welcomeHubUrl: config.welcomeHubUrl,
    appSlug: config.appSlug,
    redirectUri: config.redirectUri,
  });
  redirect(res, url, `mock_oauth_state=${state}; ${COOKIE_OPTS}`);
}

async function handleCallback(res, url, cookies) {
  const code = url.searchParams.get('code') ?? '';
  const state = url.searchParams.get('state') ?? '';

  if (!state || state !== (cookies.mock_oauth_state ?? '')) {
    sendHtml(
      res,
      400,
      renderPage(
        'CSRF State Mismatch',
        renderErrorCard({
          title: 'Sign-in rejected',
          badge: 'CSRF State Mismatch',
          message: 'The state parameter did not match your browser cookie.',
          actionsHtml: '<a class="btn" href="/">Back to Mock App</a>',
        }),
      ),
    );
    return;
  }

  try {
    const result = await exchangeAuthCode({
      apiBase: config.welcomeHubApiBase,
      appKey: config.appKey,
      code,
      redirectUri: config.redirectUri,
    });

    if (!isAccessGranted(result)) {
      sendHtml(
        res,
        403,
        renderPage(
          'Access Refused',
          renderErrorCard({
            title: 'Access Refused',
            badge: result.payload?.reason ?? `HTTP ${result.status}`,
            message: 'Welcome Hub denied access for this account (fail-closed).',
            payload: result.payload,
            actionsHtml:
              '<a class="btn" href="/login">Try Again</a><a class="btn secondary" href="/">Home</a>',
          }),
        ),
      );
      return;
    }

    const sessionId = createSession(result.payload);
    redirect(res, '/', [
      `mock_session=${sessionId}; ${COOKIE_OPTS}`,
      `mock_oauth_state=; ${COOKIE_OPTS}; Max-Age=0`,
    ]);
  } catch (err) {
    sendHtml(
      res,
      502,
      renderPage(
        'Exchange Failed',
        renderErrorCard({
          title: 'Welcome Hub Unreachable',
          message: err instanceof Error ? err.message : String(err),
          actionsHtml: '<a class="btn secondary" href="/">Back</a>',
        }),
      ),
    );
  }
}

async function handleLiveAccessCheck(res, sessionId, session) {
  if (!session) {
    redirect(res, '/');
    return;
  }

  try {
    const result = await checkMemberAccess({
      apiBase: config.welcomeHubApiBase,
      appKey: config.appKey,
      authUserId: session.auth_user_id,
    });

    if (!isAccessGranted(result)) {
      deleteSession(sessionId);
      sendHtml(
        res,
        403,
        renderPage(
          'Session Ended',
          renderErrorCard({
            title: 'Session Ended',
            badge: result.payload?.reason ?? `HTTP ${result.status}`,
            message:
              'Live check returned access disabled. Your local mock session was terminated immediately.',
            payload: result.payload,
            actionsHtml: '<a class="btn" href="/">Back to Login</a>',
          }),
        ),
        { 'Set-Cookie': `mock_session=; ${COOKIE_OPTS}; Max-Age=0` },
      );
      return;
    }

    session.access = result.payload.access;
    session.full_name = result.payload.full_name ?? session.full_name;
    session.avatar_url = result.payload.avatar_url ?? session.avatar_url;
    session.lastPayload = result.payload;
    redirect(res, '/');
  } catch (err) {
    sendHtml(
      res,
      502,
      renderPage(
        'Check Failed',
        renderErrorCard({
          title: 'Live Check Failed (Fail-Closed)',
          message: err instanceof Error ? err.message : String(err),
          actionsHtml: '<a class="btn secondary" href="/">Back</a>',
        }),
      ),
    );
  }
}

async function handleRevocationWebhook(req, res) {
  const rawBody = await readBody(req);
  const eventId = String(req.headers['x-welcome-hub-event-id'] ?? '');
  const sigHeader = String(req.headers['x-welcome-hub-signature'] ?? '');
  const sigCheck = verifyWebhookSignature(sigHeader, rawBody, config.webhookSecret);

  let parsed = null;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    parsed = { raw: rawBody };
  }

  const duplicate = isDuplicateWebhookEvent(eventId);
  let terminatedSessions = 0;

  if (sigCheck.valid && !duplicate && parsed?.auth_user_id) {
    markWebhookEventSeen(eventId);
    terminatedSessions = revokeSessionsForUser(parsed.auth_user_id);
  }

  recordWebhookLog({
    received_at: new Date().toISOString(),
    event_id: eventId || null,
    signature_valid: sigCheck.valid,
    signature_error: sigCheck.reason,
    duplicate,
    terminated_sessions: terminatedSessions,
    payload: parsed,
  });

  if (!sigCheck.valid) {
    sendJson(res, 401, { ok: false, error: sigCheck.reason });
    return;
  }

  sendJson(res, 200, { ok: true, duplicate, terminated_sessions: terminatedSessions });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://localhost:${config.port}`);
  const cookies = parseCookies(req);
  const sessionId = cookies.mock_session;
  const session = getSession(sessionId);

  // 1. Start Welcome Hub broker login
  if (req.method === 'GET' && url.pathname === '/login') {
    startLogin(res);
    return;
  }

  // 2. Broker callback -> verify CSRF state & exchange one-time code
  if (req.method === 'GET' && url.pathname === '/auth/welcome-hub/callback') {
    await handleCallback(res, url, cookies);
    return;
  }

  // 3. Live server-to-server access check
  if (req.method === 'POST' && url.pathname === '/check') {
    await handleLiveAccessCheck(res, sessionId, session);
    return;
  }

  // 4. Local sign out
  if (req.method === 'POST' && url.pathname === '/logout') {
    deleteSession(sessionId);
    redirect(res, '/', `mock_session=; ${COOKIE_OPTS}; Max-Age=0`);
    return;
  }

  // 5. Signed revocation webhook receiver
  if (req.method === 'POST' && url.pathname === '/api/webhooks/welcome-hub') {
    await handleRevocationWebhook(req, res);
    return;
  }

  // 6. Getting Started developer guide
  if (req.method === 'GET' && url.pathname === '/guide') {
    sendHtml(
      res,
      200,
      renderPage('Getting Started — Connected App Mock', renderGuidePage({ config })),
    );
    return;
  }

  // 7. Dedicated <welcome-hub-signin> SDK showcase
  if (req.method === 'GET' && url.pathname === '/showcase') {
    sendHtml(
      res,
      200,
      renderPage(
        'Welcome Hub Sign-in Button Showcase',
        renderShowcasePage({ welcomeHubUrl: config.welcomeHubUrl }),
      ),
    );
    return;
  }

  // 8. Home dashboard (auto-initiates Welcome Hub SSO when launched with ?sso=welcome-hub)
  if (req.method === 'GET' && url.pathname === '/') {
    if (!session && url.searchParams.get('sso') === 'welcome-hub') {
      startLogin(res);
      return;
    }

    sendHtml(
      res,
      200,
      renderPage(
        'Connected App Local Mock',
        renderHomePage({ session, config, webhookLogs: getWebhookLogs() }),
      ),
    );
    return;
  }

  sendJson(res, 404, { error: 'Not found' });
});

server.listen(config.port, () => {
  console.log(`\n🔌 Connected App Local Mock running at http://localhost:${config.port}`);
  console.log(`   App Slug:     ${config.appSlug}`);
  console.log(`   Redirect URI: ${config.redirectUri}`);
  console.log(`   Welcome Hub:  ${config.welcomeHubUrl}`);
  console.log(`   API Base:     ${config.welcomeHubApiBase}`);
  console.log(`   Guide:        http://localhost:${config.port}/guide`);
  console.log(`   SDK Showcase: http://localhost:${config.port}/showcase\n`);
});
