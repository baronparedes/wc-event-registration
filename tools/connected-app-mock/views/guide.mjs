import { escapeHtml } from '../lib/http.mjs';

export function renderGuidePage({ config }) {
  const sdkSnippet = `<script src="${config.welcomeHubUrl}/sdk/v1/signin-button.js" async></script>\n<welcome-hub-signin href="/auth/welcome-hub/start"></welcome-hub-signin>`;
  const plainHtmlSnippet = `<a href="/auth/welcome-hub/start">Sign in with Welcome Hub</a>`;

  const step2Snippet = `// GET /auth/welcome-hub/start (see integration/welcomeHubClient.mjs)
const state = crypto.randomBytes(16).toString('hex');
const url = new URL('${config.welcomeHubUrl}/connect/${config.appSlug}');
url.searchParams.set('redirect_uri', '${config.redirectUri}');
url.searchParams.set('state', state);

// Store state in an HttpOnly cookie, then 302 redirect to url`;

  const step3Snippet = `// GET /auth/welcome-hub/callback
// 1. Verify query.state === cookies.oauth_state
// 2. Exchange the 60s single-use code server-to-server:
const res = await fetch('${config.welcomeHubApiBase}/app-auth-exchange', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'x-app-key': process.env.WELCOME_HUB_APP_KEY, // server env only!
  },
  body: JSON.stringify({
    code: query.code,
    redirect_uri: '${config.redirectUri}',
  }),
});
const data = await res.json();

// 3. Fail-closed check:
if (!res.ok || !data.member_active || !data.access?.enabled) {
  return denyAccess(data.reason);
}
// 4. First sign-in: match verified email -> store data.auth_user_id permanently.
//    Returning sign-ins: match ONLY on data.auth_user_id.`;

  const step4Snippet = `// Live check before sensitive actions (after cache_ttl_seconds expires):
POST ${config.welcomeHubApiBase}/app-access-check
Headers: { "Content-Type": "application/json", "x-app-key": "<wh_app_...>" }
Body:    { "auth_user_id": "<stored auth_user_id>" }

// Revocation webhook (see integration/webhook.mjs):
// Verify header "x-welcome-hub-signature: t=<ts>,v1=<hex>"
// HMAC-SHA256(\`\${t}.\${rawBody}\`, process.env.WELCOME_HUB_WEBHOOK_SECRET)
// Terminate active sessions for payload.auth_user_id immediately.`;

  return `<div class="card">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:1rem;flex-wrap:wrap;">
      <h1 style="margin:0;">Getting Started — Partner App Integration</h1>
      <div style="display:flex;gap:0.5rem;flex-wrap:wrap;">
        <a class="btn secondary" href="/">Home</a>
        <a class="btn secondary" href="/showcase">Button Showcase</a>
      </div>
    </div>
    <p style="margin-top:0.6rem;">Welcome Hub acts as your identity and access broker. Your app keeps its own database, roles, and sessions — and <strong>never</strong> needs Welcome Hub&apos;s Supabase URL, anon key, or user JWTs.</p>
    <pre>1. User clicks "Sign in with Welcome Hub"  ->  GET /auth/welcome-hub/start
2. Your server sets CSRF state cookie      ->  302 ${escapeHtml(config.welcomeHubUrl)}/connect/${escapeHtml(config.appSlug)}
3. Welcome Hub signs user in &amp; redirects   ->  GET ${escapeHtml(config.redirectUri)}?code=...&amp;state=...
4. Your server exchanges code (x-app-key)  ->  POST /functions/v1/app-auth-exchange</pre>
  </div>

  <div class="card">
    <h2>Where to Look in This Codebase</h2>
    <p class="muted">You only need 3 files from <code>tools/connected-app-mock/</code> to understand or copy the full integration:</p>
    <ul style="margin:0.6rem 0 0;padding-left:1.25rem;color:#cbd5e1;">
      <li><code>integration/welcomeHubClient.mjs</code> — Redirect URL builder, <code>app-auth-exchange</code>, <code>app-access-check</code>, and fail-closed guard</li>
      <li><code>integration/webhook.mjs</code> — <code>access.revoked</code> HMAC-SHA256 verification &amp; 5-minute replay check</li>
      <li><code>server.mjs</code> — Route wiring for <code>/login</code>, <code>/auth/welcome-hub/callback</code>, <code>/check</code>, and <code>/api/webhooks/welcome-hub</code></li>
    </ul>
  </div>

  <div class="card">
    <h2>Step 1 — Add the Sign-in Button</h2>
    <p class="muted"><strong>Option A (Recommended — Hosted SDK):</strong> Always stays in sync with Welcome Hub branding via Shadow DOM.</p>
    <pre><code>${escapeHtml(sdkSnippet)}</code></pre>
    <p class="muted" style="margin-top:0.85rem;"><strong>Option B (No SDK — Plain HTML):</strong> Use your own button/link pointing to your login start route.</p>
    <pre><code>${escapeHtml(plainHtmlSnippet)}</code></pre>
  </div>

  <div class="card">
    <h2>Step 2 — Start Login &amp; Set CSRF State</h2>
    <p class="muted">Generate a random <code>state</code> token on your server, save it in an <code>HttpOnly</code> cookie, and redirect to Welcome Hub.</p>
    <pre><code>${escapeHtml(step2Snippet)}</code></pre>
  </div>

  <div class="card">
    <h2>Step 3 — Handle Callback &amp; Exchange Code</h2>
    <p class="muted">Validate <code>state</code>, exchange the 60-second single-use <code>code</code> server-to-server, and enforce fail-closed access.</p>
    <pre><code>${escapeHtml(step3Snippet)}</code></pre>
  </div>

  <div class="card">
    <h2>Step 4 — Live Access Check &amp; Revocation Webhook</h2>
    <p class="muted">Re-check access after <code>cache_ttl_seconds</code> (300s) and terminate sessions immediately when Welcome Hub sends <code>access.revoked</code>.</p>
    <pre><code>${escapeHtml(step4Snippet)}</code></pre>
    <div class="row">
      <welcome-hub-signin href="/login" label="Try Live Sign-in Flow"></welcome-hub-signin>
      <a class="btn secondary" href="/showcase">Explore Button Variants</a>
    </div>
  </div>`;
}
