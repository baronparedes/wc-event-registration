import { escapeHtml } from '../lib/http.mjs';

function renderAvatar(session) {
  const initials = escapeHtml(
    (session.full_name ?? session.email ?? '?').slice(0, 2).toUpperCase(),
  );
  const fallbackStyle =
    'width:52px;height:52px;border-radius:999px;background:#334155;align-items:center;justify-content:center;font-weight:700;color:#e2e8f0;flex-shrink:0;';

  if (!session.avatar_url) {
    return `<div style="display:flex;${fallbackStyle}">${initials}</div>`;
  }

  return `<img src="${escapeHtml(session.avatar_url)}" alt="${escapeHtml(session.full_name ?? session.email ?? 'Member')} avatar" style="width:52px;height:52px;border-radius:999px;object-fit:cover;border:1px solid #475569;flex-shrink:0;" onerror="this.style.display='none';this.nextElementSibling.style.display='flex';" /><div style="display:none;${fallbackStyle}">${initials}</div>`;
}

export function renderHomePage({ session, config, webhookLogs }) {
  const maskedKey = config.appKey.length > 14 ? `${config.appKey.slice(0, 14)}…` : '***';

  const sessionCard = session
    ? `<div class="card">
        <div style="display:flex;align-items:center;gap:0.9rem;margin-bottom:0.75rem;">
          ${renderAvatar(session)}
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
          <a class="btn secondary" href="/guide">Getting Started Guide</a>
          <a class="btn secondary" href="/showcase">Button SDK Showcase</a>
        </div>
        <h2 style="margin-top:1.25rem">Latest Welcome Hub Response</h2>
        <pre>${escapeHtml(JSON.stringify(session.lastPayload, null, 2))}</pre>
      </div>`
    : `<div class="card">
        <h1>Connected App Local Mock</h1>
        <p>Minimal reference app authenticating through Welcome Hub&apos;s broker flow with zero Supabase keys.</p>
        <div class="row">
          <welcome-hub-signin href="/login"></welcome-hub-signin>
          <a class="btn secondary" href="/guide">Getting Started Guide</a>
          <a class="btn secondary" href="/showcase">Button SDK Showcase</a>
        </div>
      </div>`;

  const configCard = `<div class="card">
    <h2>Mock App Configuration</h2>
    <p class="muted"><strong>App Slug:</strong> <code>${escapeHtml(config.appSlug)}</code></p>
    <p class="muted"><strong>Welcome Hub URL:</strong> <code>${escapeHtml(config.welcomeHubUrl)}</code></p>
    <p class="muted"><strong>API Base:</strong> <code>${escapeHtml(config.welcomeHubApiBase)}</code></p>
    <p class="muted"><strong>Redirect URI:</strong> <code>${escapeHtml(config.redirectUri)}</code></p>
    <p class="muted"><strong>API Key:</strong> <code>${escapeHtml(maskedKey)}</code></p>
    <p class="muted"><strong>Webhook Endpoint:</strong> <code>http://host.docker.internal:${config.port}/api/webhooks/welcome-hub</code></p>
  </div>`;

  const webhookCard = `<div class="card">
    <h2>Received Revocation Webhooks (${webhookLogs.length})</h2>
    ${
      webhookLogs.length === 0
        ? '<p class="muted">No webhooks received yet.</p>'
        : `<pre>${escapeHtml(JSON.stringify(webhookLogs, null, 2))}</pre>`
    }
  </div>`;

  return sessionCard + configCard + webhookCard;
}
