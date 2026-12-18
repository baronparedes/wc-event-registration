import { escapeHtml } from '../lib/http.mjs';

export function renderShowcasePage({ welcomeHubUrl }) {
  return `<div class="card">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:1rem;flex-wrap:wrap;">
      <h1 style="margin:0;">Shared Sign-in Button SDK Showcase</h1>
      <div style="display:flex;gap:0.5rem;flex-wrap:wrap;">
        <a class="btn secondary" href="/">Home</a>
        <a class="btn secondary" href="/guide">Getting Started Guide</a>
      </div>
    </div>
    <p class="muted" style="margin-top:0.5rem;">Loaded live from <code>${escapeHtml(welcomeHubUrl)}/sdk/v1/signin-button.js</code> via Shadow DOM Web Component (<code>&lt;welcome-hub-signin&gt;</code>).</p>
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
  </div>
  <div class="card">
    <h2>Without the SDK (Plain HTML Link)</h2>
    <p class="muted">The SDK is completely optional. Any plain link or button pointing to your app&apos;s server-side login start route (<code>/login</code>) triggers the exact same broker flow with zero external scripts.</p>
    <div class="showcase-grid">
      <div class="showcase-row">
        <span class="showcase-label">Live plain HTML &lt;a&gt; button (no external script required)</span>
        <a
          href="/login"
          style="display:inline-flex;align-items:center;gap:0.5rem;min-height:44px;padding:0 18px;border-radius:10px;border:1px solid #178a9b;background:#1ca0b3;color:#ffffff;font-weight:600;font-size:15px;text-decoration:none;"
        >Sign in with Welcome Hub</a>
      </div>
    </div>
    <pre style="margin-top:0.9rem;"><code>${escapeHtml('<a href="/auth/welcome-hub/start">Sign in with Welcome Hub</a>')}</code></pre>
  </div>`;
}
