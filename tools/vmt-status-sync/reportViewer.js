import fs from 'node:fs';
import path from 'node:path';

function escapeJsonForScriptTag(data) {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

export function buildReportHtml(summary, reportFilename = 'report.json') {
  const embeddedJson = escapeJsonForScriptTag(summary);
  const safeReportFilename = JSON.stringify(reportFilename);

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>CCF VMT Status Sync Report</title>
    <style>
      :root {
        --bg: #f8fafc;
        --surface: #ffffff;
        --surface-subtle: #f1f5f9;
        --border: #e2e8f0;
        --text: #0f172a;
        --muted: #64748b;
        --primary: #2563eb;
        --primary-soft: #eff6ff;
        --green: #15803d;
        --green-bg: #dcfce7;
        --amber: #b45309;
        --amber-bg: #fef3c7;
        --rose: #be123c;
        --rose-bg: #ffe4e6;
        --indigo: #4338ca;
        --indigo-bg: #e0e7ff;
        --slate: #475569;
        --slate-bg: #e2e8f0;
      }
      @media (prefers-color-scheme: dark) {
        :root:not([data-theme='light']) {
          --bg: #0f172a;
          --surface: #1e293b;
          --surface-subtle: #0f172a;
          --border: #334155;
          --text: #f8fafc;
          --muted: #94a3b8;
          --primary: #60a5fa;
          --primary-soft: #1e3a5f;
          --green: #4ade80;
          --green-bg: #14532d;
          --amber: #fbbf24;
          --amber-bg: #451a03;
          --rose: #fb7185;
          --rose-bg: #4c0519;
          --indigo: #a5b4fc;
          --indigo-bg: #312e81;
          --slate: #cbd5e1;
          --slate-bg: #334155;
        }
      }
      :root[data-theme='dark'] {
        --bg: #0f172a;
        --surface: #1e293b;
        --surface-subtle: #0f172a;
        --border: #334155;
        --text: #f8fafc;
        --muted: #94a3b8;
        --primary: #60a5fa;
        --primary-soft: #1e3a5f;
        --green: #4ade80;
        --green-bg: #14532d;
        --amber: #fbbf24;
        --amber-bg: #451a03;
        --rose: #fb7185;
        --rose-bg: #4c0519;
        --indigo: #a5b4fc;
        --indigo-bg: #312e81;
        --slate: #cbd5e1;
        --slate-bg: #334155;
      }
      * {
        box-sizing: border-box;
      }
      body {
        margin: 0;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        background: var(--bg);
        color: var(--text);
        line-height: 1.45;
      }
      .container {
        max-width: 1280px;
        margin: 0 auto;
        padding: 24px 20px 48px;
      }
      .header {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        align-items: flex-start;
        gap: 16px;
        margin-bottom: 20px;
      }
      .title-row {
        display: flex;
        align-items: center;
        gap: 10px;
        flex-wrap: wrap;
      }
      h1 {
        margin: 0;
        font-size: 1.4rem;
        font-weight: 700;
      }
      .meta {
        margin-top: 6px;
        color: var(--muted);
        font-size: 0.875rem;
      }
      .actions {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
      }
      button,
      .file-label {
        background: var(--surface);
        color: var(--text);
        border: 1px solid var(--border);
        border-radius: 8px;
        padding: 7px 12px;
        font-size: 0.85rem;
        font-weight: 500;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }
      button:hover,
      .file-label:hover {
        border-color: var(--primary);
      }
      .stats {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
        gap: 10px;
        margin-bottom: 20px;
      }
      .stat-card {
        background: var(--surface);
        border: 1px solid var(--border);
        border-radius: 10px;
        padding: 12px 14px;
        text-align: left;
        transition: border-color 0.15s, transform 0.1s;
      }
      .stat-card.active {
        border-color: var(--primary);
        box-shadow: 0 0 0 2px var(--primary-soft);
      }
      .stat-label {
        font-size: 0.75rem;
        color: var(--muted);
        text-transform: uppercase;
        letter-spacing: 0.04em;
      }
      .stat-value {
        font-size: 1.5rem;
        font-weight: 700;
        margin-top: 2px;
      }
      .toolbar {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 14px;
      }
      .search-input {
        flex: 1;
        min-width: 240px;
        max-width: 420px;
        background: var(--surface);
        color: var(--text);
        border: 1px solid var(--border);
        border-radius: 8px;
        padding: 8px 12px;
        font-size: 0.9rem;
      }
      .search-input:focus {
        outline: 2px solid var(--primary);
        outline-offset: 1px;
      }
      .pills {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }
      .pill {
        border-radius: 999px;
        padding: 5px 11px;
        font-size: 0.8rem;
      }
      .pill.active {
        background: var(--primary);
        color: #fff;
        border-color: var(--primary);
      }
      .table-wrap {
        background: var(--surface);
        border: 1px solid var(--border);
        border-radius: 12px;
        overflow: hidden;
      }
      .table-scroll {
        overflow-x: auto;
      }
      table {
        width: 100%;
        border-collapse: collapse;
        font-size: 0.875rem;
      }
      thead {
        background: var(--surface-subtle);
      }
      th {
        text-align: left;
        padding: 10px 14px;
        font-size: 0.75rem;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: var(--muted);
        border-bottom: 1px solid var(--border);
        white-space: nowrap;
      }
      td {
        padding: 10px 14px;
        border-bottom: 1px solid var(--border);
        vertical-align: top;
      }
      tr:last-child td {
        border-bottom: none;
      }
      .badge {
        display: inline-block;
        padding: 2px 9px;
        border-radius: 999px;
        font-size: 0.75rem;
        font-weight: 600;
        white-space: nowrap;
      }
      .b-green {
        background: var(--green-bg);
        color: var(--green);
      }
      .b-amber {
        background: var(--amber-bg);
        color: var(--amber);
      }
      .b-rose {
        background: var(--rose-bg);
        color: var(--rose);
      }
      .b-indigo {
        background: var(--indigo-bg);
        color: var(--indigo);
      }
      .b-slate {
        background: var(--slate-bg);
        color: var(--slate);
      }
      .mono {
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 0.8rem;
      }
      .sub {
        color: var(--muted);
        font-size: 0.8rem;
        margin-top: 2px;
      }
      .err-list {
        margin: 0;
        padding-left: 16px;
        color: var(--amber);
        font-size: 0.8rem;
      }
      .empty {
        padding: 36px;
        text-align: center;
        color: var(--muted);
      }
      .count-caption {
        padding: 10px 14px;
        font-size: 0.8rem;
        color: var(--muted);
        border-top: 1px solid var(--border);
        background: var(--surface-subtle);
      }
    </style>
  </head>
  <body>
    <div class="container">
      <div class="header">
        <div>
          <div class="title-row">
            <h1>CCF VMT Status Sync Report</h1>
            <span id="modeBadge" class="badge b-slate"></span>
          </div>
          <div id="metaInfo" class="meta">Loading report...</div>
        </div>
        <div class="actions">
          <label class="file-label" title="Load a different report.json file">
            Load JSON
            <input id="fileInput" type="file" accept=".json,application/json" hidden />
          </label>
          <button id="exportCsvBtn" type="button">Export Filtered CSV</button>
          <button id="themeBtn" type="button">Toggle Theme</button>
        </div>
      </div>

      <div id="stats" class="stats"></div>

      <div class="toolbar">
        <input
          id="searchInput"
          class="search-input"
          type="search"
          placeholder="Search name, CCF VMT ID, email, or error..."
        />
        <div id="filterPills" class="pills"></div>
      </div>

      <div class="table-wrap">
        <div class="table-scroll">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Member</th>
                <th>CCF VMT ID</th>
                <th>Status Transition</th>
                <th>Outcome</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody id="tableBody"></tbody>
          </table>
        </div>
        <div id="countCaption" class="count-caption"></div>
      </div>
    </div>

    <script id="report-data" type="application/json">${embeddedJson}</script>
    <script>
      const REPORT_FILENAME = ${safeReportFilename};
      const OUTCOME_META = {
        updated: { label: 'Updated', badge: 'b-green' },
        dry_run_would_update: { label: 'Would Update', badge: 'b-indigo' },
        already_in_sync: { label: 'In Sync', badge: 'b-slate' },
        skipped_validation_error: { label: 'Dirty Form', badge: 'b-amber' },
        skipped_protected_status: { label: 'Protected', badge: 'b-slate' },
        skipped_no_identifier: { label: 'No ID / Email', badge: 'b-slate' },
        not_found: { label: 'Not Found', badge: 'b-amber' },
        ambiguous_match: { label: 'Ambiguous', badge: 'b-amber' },
        error: { label: 'Error', badge: 'b-rose' },
      };

      let reportData = null;
      let activeOutcome = 'all';
      let searchQuery = '';

      function escapeHtml(val) {
        return String(val ?? '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;');
      }

      function formatDuration(startIso, endIso) {
        if (!startIso || !endIso) return '';
        const ms = Math.max(0, new Date(endIso) - new Date(startIso));
        const sec = Math.floor(ms / 1000);
        const mins = Math.floor(sec / 60);
        const rem = sec % 60;
        return mins > 0 ? mins + 'm ' + rem + 's' : rem + 's';
      }

      function getFilteredItems() {
        const items = (reportData && reportData.items) || [];
        const q = searchQuery.trim().toLowerCase();
        return items.filter((item) => {
          if (activeOutcome !== 'all' && item.outcome !== activeOutcome) return false;
          if (!q) return true;
          const haystack = [
            item.fullName,
            item.ccfVmtId,
            item.email,
            item.previousStatus,
            item.targetStatus,
            item.outcome,
            item.matchedBy,
            item.message,
            ...(item.validationErrors || []),
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          return haystack.includes(q);
        });
      }

      function renderHeader() {
        const badge = document.getElementById('modeBadge');
        badge.textContent = reportData.dryRun ? 'DRY RUN' : 'APPLY';
        badge.className = 'badge ' + (reportData.dryRun ? 'b-indigo' : 'b-green');

        const started = reportData.startedAt ? new Date(reportData.startedAt).toLocaleString() : '—';
        const duration = formatDuration(reportData.startedAt, reportData.finishedAt);
        const ministry =
          (reportData.ministryName || 'Welcome Center') +
          (reportData.satellite ? ' (' + reportData.satellite + ')' : '');

        document.getElementById('metaInfo').textContent =
          ministry + '  •  Started: ' + started + (duration ? '  •  Duration: ' + duration : '');
      }

      function renderStats() {
        const c = reportData.counts || {};
        const cards = [
          { key: 'all', label: 'Total', value: c.total ?? 0 },
          { key: 'updated', label: 'Updated', value: c.updated ?? 0 },
          ...(reportData.dryRun
            ? [{ key: 'dry_run_would_update', label: 'Would Update', value: c.wouldUpdate ?? 0 }]
            : []),
          { key: 'already_in_sync', label: 'In Sync', value: c.alreadyInSync ?? 0 },
          { key: 'skipped_validation_error', label: 'Dirty Form', value: c.skippedValidationError ?? 0 },
          { key: 'not_found', label: 'Not Found', value: c.notFound ?? 0 },
          { key: 'skipped_no_identifier', label: 'No ID / Email', value: c.skippedNoIdentifier ?? 0 },
          { key: 'error', label: 'Errors', value: c.errors ?? 0 },
        ];

        const container = document.getElementById('stats');
        container.innerHTML = cards
          .map(
            (card) =>
              '<button type="button" class="stat-card' +
              (activeOutcome === card.key ? ' active' : '') +
              '" data-outcome="' +
              card.key +
              '">' +
              '<div class="stat-label">' +
              escapeHtml(card.label) +
              '</div><div class="stat-value">' +
              card.value +
              '</div></button>',
          )
          .join('');

        container.querySelectorAll('.stat-card').forEach((btn) => {
          btn.addEventListener('click', () => {
            activeOutcome = btn.dataset.outcome;
            renderAll();
          });
        });
      }

      function renderPills() {
        const items = reportData.items || [];
        const countsByOutcome = {};
        items.forEach((it) => {
          countsByOutcome[it.outcome] = (countsByOutcome[it.outcome] || 0) + 1;
        });

        const keys = ['all', ...Object.keys(OUTCOME_META).filter((k) => countsByOutcome[k] > 0)];
        const container = document.getElementById('filterPills');
        container.innerHTML = keys
          .map((k) => {
            const label =
              k === 'all'
                ? 'All (' + items.length + ')'
                : OUTCOME_META[k].label + ' (' + countsByOutcome[k] + ')';
            return (
              '<button type="button" class="pill' +
              (activeOutcome === k ? ' active' : '') +
              '" data-outcome="' +
              k +
              '">' +
              escapeHtml(label) +
              '</button>'
            );
          })
          .join('');

        container.querySelectorAll('.pill').forEach((btn) => {
          btn.addEventListener('click', () => {
            activeOutcome = btn.dataset.outcome;
            renderAll();
          });
        });
      }

      function renderTable() {
        const rows = getFilteredItems();
        const tbody = document.getElementById('tableBody');
        const total = (reportData.items || []).length;

        document.getElementById('countCaption').textContent =
          'Showing ' + rows.length + ' of ' + total + ' members';

        if (rows.length === 0) {
          tbody.innerHTML = '<tr><td colspan="6" class="empty">No matching records.</td></tr>';
          return;
        }

        tbody.innerHTML = rows
          .map((item, idx) => {
            const meta = OUTCOME_META[item.outcome] || { label: item.outcome, badge: 'b-slate' };
            const transition = item.previousStatus
              ? escapeHtml(item.previousStatus) + ' &rarr; <strong>' + escapeHtml(item.targetStatus) + '</strong>'
              : 'Target: <strong>' + escapeHtml(item.targetStatus || '—') + '</strong>';

            let detailsHtml = '';
            if (Array.isArray(item.validationErrors) && item.validationErrors.length > 0) {
              detailsHtml +=
                '<ul class="err-list">' +
                item.validationErrors.map((e) => '<li>' + escapeHtml(e) + '</li>').join('') +
                '</ul>';
            }
            if (item.message) {
              detailsHtml += '<div>' + escapeHtml(item.message) + '</div>';
            }
            if (item.matchedBy) {
              detailsHtml += '<div class="sub">Matched by: ' + escapeHtml(item.matchedBy) + '</div>';
            }
            if (!detailsHtml) detailsHtml = '<span class="sub">—</span>';

            return (
              '<tr>' +
              '<td class="sub">' +
              (idx + 1) +
              '</td>' +
              '<td><div><strong>' +
              escapeHtml(item.fullName || item.userId) +
              '</strong></div>' +
              (item.email ? '<div class="sub">' + escapeHtml(item.email) + '</div>' : '') +
              '</td>' +
              '<td class="mono">' +
              escapeHtml(item.ccfVmtId || '—') +
              '</td>' +
              '<td>' +
              transition +
              '</td>' +
              '<td><span class="badge ' +
              meta.badge +
              '">' +
              escapeHtml(meta.label) +
              '</span></td>' +
              '<td>' +
              detailsHtml +
              '</td>' +
              '</tr>'
            );
          })
          .join('');
      }

      function renderAll() {
        renderHeader();
        renderStats();
        renderPills();
        renderTable();
      }

      function exportFilteredCsv() {
        const rows = getFilteredItems();
        const headers = [
          'fullName',
          'email',
          'ccfVmtId',
          'previousStatus',
          'targetStatus',
          'outcome',
          'matchedBy',
          'details',
        ];
        const csvCell = (val) => '"' + String(val ?? '').replace(/"/g, '""') + '"';
        const lines = [headers.join(',')];
        rows.forEach((item) => {
          const details = [
            ...(item.validationErrors || []),
            item.message || '',
          ]
            .filter(Boolean)
            .join('; ');
          lines.push(
            [
              item.fullName,
              item.email,
              item.ccfVmtId,
              item.previousStatus,
              item.targetStatus,
              item.outcome,
              item.matchedBy,
              details,
            ]
              .map(csvCell)
              .join(','),
          );
        });
        const blob = new Blob([lines.join('\\n')], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'vmt-sync-' + activeOutcome + '.csv';
        a.click();
        URL.revokeObjectURL(url);
      }

      async function init() {
        try {
          const res = await fetch('./' + REPORT_FILENAME, { cache: 'no-store' });
          if (res.ok) {
            reportData = await res.json();
          }
        } catch {
          // Expected on file:// origins due to browser CORS; fall back to embedded JSON
        }

        if (!reportData) {
          const embeddedEl = document.getElementById('report-data');
          if (embeddedEl && embeddedEl.textContent) {
            reportData = JSON.parse(embeddedEl.textContent);
          }
        }

        if (reportData) {
          renderAll();
        }
      }

      document.getElementById('searchInput').addEventListener('input', (e) => {
        searchQuery = e.target.value;
        renderTable();
      });

      document.getElementById('exportCsvBtn').addEventListener('click', exportFilteredCsv);

      document.getElementById('themeBtn').addEventListener('click', () => {
        const root = document.documentElement;
        const current = root.getAttribute('data-theme');
        if (current === 'dark') {
          root.setAttribute('data-theme', 'light');
        } else {
          root.setAttribute('data-theme', 'dark');
        }
      });

      document.getElementById('fileInput').addEventListener('change', async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const text = await file.text();
        reportData = JSON.parse(text);
        activeOutcome = 'all';
        renderAll();
      });

      init();
    </script>
  </body>
</html>
`;
}

export function writeReportHtml(reportPath, summary) {
  const resolvedReport = path.resolve(reportPath);
  const reportDir = path.dirname(resolvedReport);
  const reportFilename = path.basename(resolvedReport);
  const htmlFilename = reportFilename.replace(/\.json$/i, '') + '.html';
  const htmlPath = path.join(reportDir, htmlFilename);

  fs.mkdirSync(reportDir, { recursive: true });
  fs.writeFileSync(htmlPath, buildReportHtml(summary, reportFilename), 'utf-8');
  return htmlPath;
}
