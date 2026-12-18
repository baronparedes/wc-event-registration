import { escapeHtml } from '../lib/http.mjs';

export function renderLayout({ title, welcomeHubUrl, bodyHtml }) {
  const sdkScriptUrl = `${welcomeHubUrl}/sdk/v1/signin-button.js`;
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
    a { color: #38bdf8; }
    .muted { color: #94a3b8; font-size: 0.875rem; }
    .row { display: flex; flex-wrap: wrap; gap: 0.75rem; align-items: center; margin-top: 1rem; }
    .showcase-grid { display: grid; gap: 0.85rem; margin-top: 0.9rem; }
    .showcase-row { display: flex; flex-wrap: wrap; gap: 0.75rem; align-items: center; padding: 0.9rem 1rem; border-radius: 10px; border: 1px solid #334155; background: #0f172a; }
    .showcase-row.light-surface { background: #f8fafc; border-color: #cbd5e1; color: #0f172a; }
    .showcase-label { width: 100%; font-size: 0.75rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; color: #94a3b8; }
    .showcase-row.light-surface .showcase-label { color: #475569; }
    a.btn, button.btn { display: inline-flex; align-items: center; gap: 0.4rem; padding: 0.6rem 1rem; border-radius: 8px; border: 1px solid #475569; background: #0ea5e9; color: #0f172a; font-weight: 600; text-decoration: none; cursor: pointer; font-size: 0.9rem; }
    a.btn.secondary, button.btn.secondary { background: transparent; color: #e2e8f0; }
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

export function renderErrorCard({ title, badge, message, payload, actionsHtml }) {
  return `<div class="card">
    <h1>${escapeHtml(title)}${badge ? ` <span class="badge err">${escapeHtml(badge)}</span>` : ''}</h1>
    <p>${escapeHtml(message)}</p>
    ${payload ? `<pre>${escapeHtml(JSON.stringify(payload, null, 2))}</pre>` : ''}
    <div class="row">${actionsHtml}</div>
  </div>`;
}
