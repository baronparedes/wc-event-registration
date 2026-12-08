# CCF VMT Volunteer Status Sync CLI

Playwright-powered command-line tool that syncs volunteer **Active / Inactive** status from our Supabase `public.users` table (`is_active`) to the **CCF VMT Admin Portal** (`https://volunteer-management-admin.ccf.org.ph/`).

## How It Works

1. Reads members from Supabase `public.users` (`is_active`, `email`, `full_name`, `metadata`).
2. Extracts `ccf_vmt_id` from `metadata` (supporting `ccf_vmt_id`, `ccf-vmt-id`, and `CCF VMT ID`).
3. Logs into the CCF VMT Admin Portal and navigates to **Ministry Volunteers**.
4. For each member:
   - Searches by `ccf_vmt_id` first, falling back to `email` if not found.
   - Filters strictly to the configured **Ministry** (default: `Welcome Center`) and **Satellite** (default: `Main`).
   - Checks the table row's current status badge first — if it already matches `Active`/`Inactive`, skips opening the edit modal.
   - Otherwise opens the edit modal, locates the exact ministry block for `Welcome Center`, updates `Select Status` to `Active` or `Inactive`, and clicks `SUBMIT`.
5. Captures failure screenshots on per-member errors and prints a summary (plus optional JSON report).

## Local Setup

1. Copy the example environment file:
   ```bash
   cp tools/vmt-status-sync/.env.example tools/vmt-status-sync/.env
   ```
2. Fill in `CCF_VMT_EMAIL`, `CCF_VMT_PASSWORD`, `SUPABASE_URL`, and `SUPABASE_SERVICE_ROLE_KEY`.
3. Ensure Playwright's Chromium binary is installed (once per machine):
   ```bash
   npx playwright install chromium
   ```

## Usage

### Safe First Test (Single Member, Headed, Dry Run)

```bash
npm run sync:vmt-status -- --dry-run --headed --member VMT-12345
```

### Dry Run Across First 10 Members (with Local Log File)

```bash
npm run sync:vmt-status -- --dry-run --limit 10 --save-logs
```

### Full Live Sync (Headless)

```bash
npm run sync:vmt-status -- --save-logs
```

Every run automatically creates a timestamped folder under `logs/vmt-status-sync/<YYYY-MM-DD_HH-MM-SS>/` containing:

- `report.json` (saved automatically unless `--no-report` is passed)
- `report.html` (interactive tandem HTML viewer generated right beside `report.json`)
- `run.log` (saved when `--save-logs` or `CCF_VMT_SAVE_LOGS=true` is set)
- `screenshots/` (failure screenshots if any member errors occur)

### Protect Specific Statuses From Overwrite

If you want to avoid overwriting volunteers currently in `Form Received` or `On Leave`:

```bash
npm run sync:vmt-status -- --skip-statuses "form received,on leave"
```

## CLI Options

| Flag                     | Description                                                                         |
| ------------------------ | ----------------------------------------------------------------------------------- |
| `--dry-run`              | Inspect CCF VMT and log planned updates without clicking `SUBMIT`                   |
| `--apply`                | Apply updates (overrides `CCF_VMT_DRY_RUN=true`)                                    |
| `--manual-submit`        | Select status in the modal and pause for you to click `SUBMIT` (implies `--headed`) |
| `--headed`               | Launch visible Chromium browser (headless by default for CI)                        |
| `--slow-mo <ms>`         | Slow down Playwright actions by `<ms>` milliseconds                                 |
| `--timeout <ms>`         | Playwright timeout in ms (default: `30000`)                                         |
| `--member <id-or-email>` | Sync only a single member matching `ccf_vmt_id`, `email`, or `member_id`            |
| `--limit <n>`            | Process at most `<n>` members                                                       |
| `--only-active`          | Process only members with `is_active = true`                                        |
| `--only-inactive`        | Process only members with `is_active = false`                                       |
| `--ministry <name>`      | Override target ministry (default: `Welcome Center`)                                |
| `--satellite <name>`     | Override target satellite (default: `Main`, pass `""` for any)                      |
| `--skip-statuses <csv>`  | Comma-separated CCF VMT statuses to skip                                            |
| `--save-logs`            | Also save terminal logs to `<run-dir>/run.log`                                      |
| `--output-dir <dir>`     | Base directory for timestamped run folders (default: `logs/vmt-status-sync`)        |
| `--report <path>`        | Custom JSON report path (default: `<run-dir>/report.json`)                          |
| `--no-report`            | Skip writing `report.json`                                                          |
| `--artifacts-dir <dir>`  | Custom directory for error screenshots (default: `<run-dir>/screenshots`)           |
| `--fail-on-not-found`    | Exit with code `1` if any member is not found in CCF VMT                            |

## Running in CI (GitHub Actions Example)

`process.env` always takes precedence over `.env` files, and the browser runs headless by default.

```yaml
- name: Install Playwright Chromium
  run: npx playwright install --with-deps chromium

- name: Sync CCF VMT Volunteer Statuses
  env:
    CCF_VMT_URL: https://volunteer-management-admin.ccf.org.ph/
    CCF_VMT_EMAIL: ${{ secrets.CCF_VMT_EMAIL }}
    CCF_VMT_PASSWORD: ${{ secrets.CCF_VMT_PASSWORD }}
    CCF_VMT_MINISTRY_NAME: Welcome Center
    CCF_VMT_SATELLITE: Main
    SUPABASE_URL: ${{ secrets.SUPABASE_URL }}
    SUPABASE_SERVICE_ROLE_KEY: ${{ secrets.SUPABASE_SERVICE_ROLE_KEY }}
  run: npm run sync:vmt-status -- --report logs/vmt-sync-report.json

- name: Upload Sync Report & Error Screenshots
  if: always()
  uses: actions/upload-artifact@v4
  with:
    name: vmt-status-sync-artifacts
    path: |
      logs/vmt-sync-report.json
      logs/vmt-status-sync-artifacts/
    if-no-files-found: ignore
```

## Unit Tests

```bash
node --test tools/vmt-status-sync/__tests__/sync.test.js
```
