import fs from 'node:fs';
import path from 'node:path';

function escapeJsonForScriptTag(data) {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

export function buildDataSyncReportPayload({
  result,
  uploadResult = null,
  paths = {},
  config = {},
  generatedAt = new Date().toISOString(),
}) {
  const mode = uploadResult
    ? uploadResult.dryRun
      ? 'upload_dry_run'
      : 'upload_live'
    : 'reconcile_only';

  return {
    generatedAt,
    mode,
    runDir: paths.runDir ?? null,
    outputPath: paths.outputPath ?? null,
    fuzzyThreshold: config.fuzzyThreshold ?? 0.9,
    counts: {
      wcRecords: result.wcSnapshot.length,
      ccfRecords: result.ccfSnapshot.length,
      emailMatches: result.emailMatches.length,
      phoneMatches: result.phoneMatches.length,
      nameMatches: result.nameMatches.length,
      confirmedMatches: result.matchedUploadRows.length,
      possibleMatches: result.possibleMatches.length,
      notFoundInCcf: result.notFound.length,
      notFoundInWc: result.notInWc.length,
      duplicateEmails: result.duplicateEmails.length,
      duplicatePhones: result.duplicatePhones.length,
    },
    upload: uploadResult
      ? {
          enabled: true,
          dryRun: Boolean(uploadResult.dryRun),
          updatedCount: uploadResult.updatedCount ?? 0,
          wouldUpdateCount: uploadResult.wouldUpdateCount ?? 0,
          unchangedCount: uploadResult.unchangedCount ?? 0,
          notFoundInDbCount: uploadResult.notFoundInDbCount ?? 0,
          skippedIncompleteCount: uploadResult.skippedIncompleteCount ?? 0,
          skippedDuplicateCount: uploadResult.skippedDuplicateCount ?? 0,
          diffs: uploadResult.diffs ?? [],
          notFoundInDb: uploadResult.notFoundInDb ?? [],
          skippedIncomplete: uploadResult.skippedIncomplete ?? [],
        }
      : {
          enabled: false,
          dryRun: false,
          updatedCount: 0,
          wouldUpdateCount: 0,
          unchangedCount: 0,
          notFoundInDbCount: 0,
          skippedIncompleteCount: 0,
          skippedDuplicateCount: 0,
          diffs: [],
          notFoundInDb: [],
          skippedIncomplete: [],
        },
    possibleMatches: result.possibleMatches,
    notFound: result.notFound,
  };
}

export function buildReportHtml(payload) {
  const embeddedJson = escapeJsonForScriptTag(payload);

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>WC / CCF VMT Data Sync Report</title>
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
        font-size: 0.85rem;
        word-break: break-all;
      }
      .badge {
        display: inline-flex;
        align-items: center;
        padding: 3px 10px;
        border-radius: 999px;
        font-size: 0.75rem;
        font-weight: 600;
      }
      .badge-green { background: var(--green-bg); color: var(--green); }
      .badge-amber { background: var(--amber-bg); color: var(--amber); }
      .badge-rose { background: var(--rose-bg); color: var(--rose); }
      .badge-indigo { background: var(--indigo-bg); color: var(--indigo); }
      .badge-slate { background: var(--slate-bg); color: var(--slate); }
      .btn {
        border: 1px solid var(--border);
        background: var(--surface);
        color: var(--text);
        border-radius: 8px;
        padding: 7px 12px;
        font-size: 0.85rem;
        font-weight: 500;
        cursor: pointer;
      }
      .btn:hover {
        background: var(--surface-subtle);
      }
      .cards {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
        gap: 12px;
        margin-bottom: 20px;
      }
      .card {
        background: var(--surface);
        border: 1px solid var(--border);
        border-radius: 10px;
        padding: 14px;
      }
      .card-label {
        font-size: 0.75rem;
        color: var(--muted);
        margin-bottom: 4px;
      }
      .card-value {
        font-size: 1.4rem;
        font-weight: 700;
      }
      .tabs {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin-bottom: 16px;
        border-bottom: 1px solid var(--border);
        padding-bottom: 10px;
      }
      .tab {
        border: 1px solid var(--border);
        background: var(--surface);
        color: var(--text);
        border-radius: 8px;
        padding: 7px 14px;
        font-size: 0.85rem;
        font-weight: 600;
        cursor: pointer;
      }
      .tab.active {
        background: var(--primary);
        border-color: var(--primary);
        color: #ffffff;
      }
      .toolbar {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
        margin-bottom: 14px;
        align-items: center;
      }
      .input, .select {
        border: 1px solid var(--border);
        background: var(--surface);
        color: var(--text);
        border-radius: 8px;
        padding: 8px 12px;
        font-size: 0.875rem;
      }
      .input {
        flex: 1 1 260px;
      }
      .panel {
        background: var(--surface);
        border: 1px solid var(--border);
        border-radius: 10px;
        overflow: hidden;
      }
      .table-wrap {
        overflow-x: auto;
      }
      table {
        width: 100%;
        border-collapse: collapse;
        font-size: 0.85rem;
      }
      th, td {
        text-align: left;
        padding: 10px 12px;
        border-bottom: 1px solid var(--border);
        vertical-align: top;
      }
      th {
        background: var(--surface-subtle);
        font-weight: 600;
        color: var(--muted);
        font-size: 0.75rem;
        text-transform: uppercase;
        letter-spacing: 0.03em;
      }
      tr:last-child td {
        border-bottom: none;
      }
      .diff-list {
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .diff-item {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px;
      }
      .field-key {
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 0.78rem;
        background: var(--surface-subtle);
        border: 1px solid var(--border);
        padding: 1px 6px;
        border-radius: 5px;
      }
      .val-old {
        background: var(--rose-bg);
        color: var(--rose);
        padding: 1px 6px;
        border-radius: 5px;
        text-decoration: line-through;
        font-size: 0.8rem;
      }
      .val-empty {
        color: var(--muted);
        font-style: italic;
        font-size: 0.8rem;
      }
      .val-new {
        background: var(--green-bg);
        color: var(--green);
        padding: 1px 6px;
        border-radius: 5px;
        font-weight: 600;
        font-size: 0.8rem;
      }
      .arrow {
        color: var(--muted);
      }
      .empty {
        padding: 28px;
        text-align: center;
        color: var(--muted);
      }
      .section-block {
        padding: 16px;
        border-bottom: 1px solid var(--border);
      }
      .section-block:last-child {
        border-bottom: none;
      }
      .section-title {
        margin: 0 0 10px;
        font-size: 0.95rem;
        font-weight: 600;
      }
      .mono {
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      }
    </style>
  </head>
  <body>
    <div class="container">
      <div class="header">
        <div>
          <div class="title-row">
            <h1>WC / CCF VMT Data Sync Report</h1>
            <span id="mode-badge" class="badge badge-slate"></span>
          </div>
          <div id="meta-line" class="meta"></div>
        </div>
        <div>
          <button id="theme-toggle" class="btn" type="button">Toggle Theme</button>
        </div>
      </div>

      <div id="kpi-cards" class="cards"></div>
      <div id="tabs" class="tabs"></div>
      <div id="toolbar" class="toolbar"></div>
      <div id="content" class="panel"></div>
    </div>

    <script id="report-data" type="application/json">${embeddedJson}</script>
    <script>
      (function () {
        const data = JSON.parse(document.getElementById('report-data').textContent);
        const root = document.documentElement;
        const themeToggle = document.getElementById('theme-toggle');

        function applySavedTheme() {
          const saved = localStorage.getItem('vmt-data-sync-theme');
          if (saved === 'light' || saved === 'dark') {
            root.setAttribute('data-theme', saved);
          }
        }
        applySavedTheme();

        themeToggle.addEventListener('click', () => {
          const current = root.getAttribute('data-theme');
          const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
          const next = current === 'dark' || (!current && prefersDark) ? 'light' : 'dark';
          root.setAttribute('data-theme', next);
          localStorage.setItem('vmt-data-sync-theme', next);
        });

        const modeBadge = document.getElementById('mode-badge');
        if (data.mode === 'upload_dry_run') {
          modeBadge.textContent = 'DRY RUN (NO DB WRITES)';
          modeBadge.className = 'badge badge-amber';
        } else if (data.mode === 'upload_live') {
          modeBadge.textContent = 'UPLOADED TO WELCOMEHUB';
          modeBadge.className = 'badge badge-green';
        } else {
          modeBadge.textContent = 'RECONCILE ONLY';
          modeBadge.className = 'badge badge-indigo';
        }

        const metaParts = ['Generated: ' + new Date(data.generatedAt).toLocaleString()];
        if (data.outputPath) metaParts.push('Workbook: ' + data.outputPath);
        document.getElementById('meta-line').textContent = metaParts.join(' • ');

        function el(tag, className, text) {
          const node = document.createElement(tag);
          if (className) node.className = className;
          if (text !== undefined && text !== null) node.textContent = String(text);
          return node;
        }

        const c = data.counts;
        const u = data.upload;
        const kpis = [
          { label: 'WC Records', value: c.wcRecords },
          { label: 'CCF Records', value: c.ccfRecords },
          { label: 'Confirmed Matches', value: c.confirmedMatches },
          ...(u.enabled
            ? [
                {
                  label: u.dryRun ? 'Would Update' : 'Updated in WelcomeHub',
                  value: u.dryRun ? u.wouldUpdateCount : u.updatedCount,
                },
                { label: 'Unchanged', value: u.unchangedCount },
              ]
            : []),
          { label: 'Possible Fuzzy', value: c.possibleMatches },
          { label: 'Not Found in CCF', value: c.notFoundInCcf },
          { label: 'Not Found in WC', value: c.notFoundInWc },
        ];

        const cardsRoot = document.getElementById('kpi-cards');
        kpis.forEach((kpi) => {
          const card = el('div', 'card');
          card.appendChild(el('div', 'card-label', kpi.label));
          card.appendChild(el('div', 'card-value', kpi.value));
          cardsRoot.appendChild(card);
        });

        const skippedCount =
          u.notFoundInDbCount + u.skippedIncompleteCount + c.duplicateEmails + c.duplicatePhones;

        const tabDefs = [
          { id: 'changes', label: 'Upload Changes (' + u.diffs.length + ')' },
          { id: 'fuzzy', label: 'Possible Fuzzy (' + data.possibleMatches.length + ')' },
          { id: 'notFound', label: 'Not Found in CCF (' + data.notFound.length + ')' },
          { id: 'skipped', label: 'Skipped & Issues (' + skippedCount + ')' },
        ];

        let activeTab = u.enabled ? 'changes' : 'fuzzy';
        let searchQuery = '';
        let fieldFilter = '';

        const allChangedFields = Array.from(
          new Set(u.diffs.flatMap((d) => Object.keys(d.changes || {})))
        ).sort();

        function renderTabs() {
          const tabsRoot = document.getElementById('tabs');
          tabsRoot.innerHTML = '';
          tabDefs.forEach((t) => {
            const btn = el('button', 'tab' + (activeTab === t.id ? ' active' : ''), t.label);
            btn.type = 'button';
            btn.addEventListener('click', () => {
              activeTab = t.id;
              searchQuery = '';
              fieldFilter = '';
              renderTabs();
              renderToolbar();
              renderContent();
            });
            tabsRoot.appendChild(btn);
          });
        }

        function renderToolbar() {
          const bar = document.getElementById('toolbar');
          bar.innerHTML = '';
          if (activeTab === 'skipped') return;

          const search = el('input', 'input');
          search.type = 'search';
          search.placeholder = 'Search by member ID, name, or value...';
          search.value = searchQuery;
          search.addEventListener('input', (e) => {
            searchQuery = e.target.value.trim().toLowerCase();
            renderContent();
          });
          bar.appendChild(search);

          if (activeTab === 'changes' && allChangedFields.length > 0) {
            const sel = el('select', 'select');
            sel.appendChild(el('option', '', 'All changed fields'));
            sel.firstChild.value = '';
            allChangedFields.forEach((field) => {
              const opt = el('option', '', field);
              opt.value = field;
              sel.appendChild(opt);
            });
            sel.value = fieldFilter;
            sel.addEventListener('change', (e) => {
              fieldFilter = e.target.value;
              renderContent();
            });
            bar.appendChild(sel);
          }
        }

        function renderChangesTab(container) {
          if (!u.enabled) {
            container.appendChild(
              el(
                'div',
                'empty',
                'Upload was not enabled for this run. Re-run with --upload --dry-run to preview WelcomeHub changes.'
              )
            );
            return;
          }

          const filtered = u.diffs.filter((diff) => {
            const entries = Object.entries(diff.changes || {});
            if (fieldFilter && !entries.some(([k]) => k === fieldFilter)) {
              return false;
            }
            if (!searchQuery) return true;
            const haystack = [
              diff.memberId,
              diff.name,
              ...entries.flatMap(([k, v]) => [k, v.from || '', v.to || '']),
            ]
              .join(' ')
              .toLowerCase();
            return haystack.includes(searchQuery);
          });

          if (filtered.length === 0) {
            container.appendChild(
              el(
                'div',
                'empty',
                u.diffs.length === 0
                  ? 'All matched members are already up to date in WelcomeHub.'
                  : 'No changes match your current filter.'
              )
            );
            return;
          }

          const wrap = el('div', 'table-wrap');
          const table = el('table');
          const thead = el('thead');
          const hr = el('tr');
          ['Member ID', 'Name', 'Field Changes'].forEach((h) => hr.appendChild(el('th', '', h)));
          thead.appendChild(hr);
          table.appendChild(thead);

          const tbody = el('tbody');
          filtered.forEach((diff) => {
            const tr = el('tr');
            tr.appendChild(el('td', 'mono', diff.memberId));
            tr.appendChild(el('td', '', diff.name));

            const tdChanges = el('td');
            const list = el('div', 'diff-list');
            Object.entries(diff.changes || {}).forEach(([field, change]) => {
              if (fieldFilter && field !== fieldFilter) return;
              const item = el('div', 'diff-item');
              item.appendChild(el('span', 'field-key', field));
              if (change.from) {
                item.appendChild(el('span', 'val-old', change.from));
              } else {
                item.appendChild(el('span', 'val-empty', '(empty)'));
              }
              item.appendChild(el('span', 'arrow', '→'));
              item.appendChild(el('span', 'val-new', change.to));
              list.appendChild(item);
            });
            tdChanges.appendChild(list);
            tr.appendChild(tdChanges);
            tbody.appendChild(tr);
          });
          table.appendChild(tbody);
          wrap.appendChild(table);
          container.appendChild(wrap);
        }

        function renderFuzzyTab(container) {
          const rows = data.possibleMatches.filter((r) => {
            if (!searchQuery) return true;
            return [r.wc_member_id, r.wc_name, r.possible_ccf_name]
              .join(' ')
              .toLowerCase()
              .includes(searchQuery);
          });

          if (rows.length === 0) {
            container.appendChild(el('div', 'empty', 'No possible fuzzy matches.'));
            return;
          }

          const wrap = el('div', 'table-wrap');
          const table = el('table');
          const thead = el('thead');
          const hr = el('tr');
          ['WC Member ID', 'WC Name', 'Possible CCF Name', 'Score'].forEach((h) =>
            hr.appendChild(el('th', '', h))
          );
          thead.appendChild(hr);
          table.appendChild(thead);

          const tbody = el('tbody');
          rows.forEach((r) => {
            const tr = el('tr');
            tr.appendChild(el('td', 'mono', r.wc_member_id));
            tr.appendChild(el('td', '', r.wc_name));
            tr.appendChild(el('td', '', r.possible_ccf_name));
            const tdScore = el('td');
            tdScore.appendChild(el('span', 'badge badge-amber', (r.score * 100).toFixed(1) + '%'));
            tr.appendChild(tdScore);
            tbody.appendChild(tr);
          });
          table.appendChild(tbody);
          wrap.appendChild(table);
          container.appendChild(wrap);
        }

        function renderNotFoundTab(container) {
          const rows = data.notFound.filter((r) => {
            if (!searchQuery) return true;
            return [r.wc_member_id, r.name, r.role, r.email, r.phone]
              .join(' ')
              .toLowerCase()
              .includes(searchQuery);
          });

          if (rows.length === 0) {
            container.appendChild(el('div', 'empty', 'No unmatched WC records.'));
            return;
          }

          const wrap = el('div', 'table-wrap');
          const table = el('table');
          const thead = el('thead');
          const hr = el('tr');
          ['WC Member ID', 'Name', 'Role', 'Email', 'Phone'].forEach((h) =>
            hr.appendChild(el('th', '', h))
          );
          thead.appendChild(hr);
          table.appendChild(thead);

          const tbody = el('tbody');
          rows.forEach((r) => {
            const tr = el('tr');
            tr.appendChild(el('td', 'mono', r.wc_member_id));
            tr.appendChild(el('td', '', r.name));
            tr.appendChild(el('td', '', r.role || '—'));
            tr.appendChild(el('td', '', r.email || '—'));
            tr.appendChild(el('td', '', r.phone || '—'));
            tbody.appendChild(tr);
          });
          table.appendChild(tbody);
          wrap.appendChild(table);
          container.appendChild(wrap);
        }

        function renderSkippedTab(container) {
          const dupBlock = el('div', 'section-block');
          dupBlock.appendChild(el('h3', 'section-title', 'Data Quality Summary'));
          dupBlock.appendChild(
            el(
              'p',
              '',
              'WC duplicate emails: ' +
                c.duplicateEmails +
                ' • WC duplicate phones: ' +
                c.duplicatePhones +
                ' • Match breakdown: ' +
                c.emailMatches +
                ' email, ' +
                c.phoneMatches +
                ' phone, ' +
                c.nameMatches +
                ' exact name.'
            )
          );
          container.appendChild(dupBlock);

          if (u.enabled) {
            const dbBlock = el('div', 'section-block');
            dbBlock.appendChild(
              el('h3', 'section-title', 'Not Found in WelcomeHub DB (' + u.notFoundInDb.length + ')')
            );
            dbBlock.appendChild(
              el(
                'p',
                u.notFoundInDb.length ? 'mono' : '',
                u.notFoundInDb.length ? u.notFoundInDb.join(', ') : 'None.'
              )
            );
            container.appendChild(dbBlock);

            const incBlock = el('div', 'section-block');
            incBlock.appendChild(
              el(
                'h3',
                'section-title',
                'Skipped — Incomplete WelcomeHub Profile (' + u.skippedIncomplete.length + ')'
              )
            );
            if (u.skippedIncomplete.length === 0) {
              incBlock.appendChild(el('p', '', 'None.'));
            } else {
              const ul = el('ul');
              u.skippedIncomplete.forEach((item) => {
                ul.appendChild(
                  el(
                    'li',
                    '',
                    item.memberId + ' — missing: ' + (item.missingRequired || []).join(', ')
                  )
                );
              });
              incBlock.appendChild(ul);
            }
            container.appendChild(incBlock);
          }
        }

        function renderContent() {
          const content = document.getElementById('content');
          content.innerHTML = '';
          if (activeTab === 'changes') renderChangesTab(content);
          else if (activeTab === 'fuzzy') renderFuzzyTab(content);
          else if (activeTab === 'notFound') renderNotFoundTab(content);
          else renderSkippedTab(content);
        }

        renderTabs();
        renderToolbar();
        renderContent();
      })();
    </script>
  </body>
</html>
`;
}

export function writeReportHtml(reportPath, payload) {
  const resolved = path.resolve(reportPath);
  fs.mkdirSync(path.dirname(resolved), { recursive: true });
  fs.writeFileSync(resolved, buildReportHtml(payload), 'utf-8');
  return resolved;
}
