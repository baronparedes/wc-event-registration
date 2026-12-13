# WC / CCF VMT Data Reconciliation Tool

Reconciles Welcome Center (`wc_vmt.csv` or Supabase `public.users`) and CCF VMT (`ccf_vmt.csv`, optionally downloaded automatically via Playwright) using a 4-tier matching engine (Email → Phone → Exact Name/Nickname → Fuzzy Name) and outputs a 13-sheet Excel workbook (`wc_ccf_reconciliation.xlsx`).

## Usage

```bash
# Offline reconciliation from local CSVs (./wc_vmt.csv, ./ccf_vmt.csv -> ./wc_ccf_reconciliation.xlsx)
npm run sync:vmt-data

# Snapshot downloads only: downloads CCF VMT CSV + fetches WC CSV into tools/vmt-data-sync/data/<YYYY-MM-DD_HH-mm-ss>/
npm run sync:vmt-data:download

# Fully automated: snapshot CCF + WC CSVs and generate workbook in tools/vmt-data-sync/data/<YYYY-MM-DD_HH-mm-ss>/
npm run sync:vmt-data:auto

# Preview what 09_Matched_Upload would update in WelcomeHub (dry run, no DB writes)
npm run sync:vmt-data:push -- --dry-run

# Full end-to-end: download CCF + fetch WC + reconcile + upload 09_Matched_Upload to WelcomeHub
npm run sync:vmt-data:push

# Download only CCF VMT CSV into a timestamped snapshot folder
npm run sync:vmt-data -- --download-ccf --download-only

# Download fresh CCF VMT CSV and reconcile against a local wc_vmt.csv
npm run sync:vmt-data -- --download-ccf --wc ./wc_vmt.csv

# Custom paths and fuzzy threshold
npm run sync:vmt-data -- \
  --wc ./wc_vmt.csv \
  --ccf ./ccf_vmt.csv \
  --output ./wc_ccf_reconciliation.xlsx \
  --threshold 0.90

# Show help
npm run sync:vmt-data -- --help
```

## Snapshot Folders

Whenever `--download-ccf` or `--fetch-wc` is used, each run creates a timestamped snapshot folder under `tools/vmt-data-sync/data/<YYYY-MM-DD_HH-mm-ss>/` (gitignored, overridable via `--data-dir`):

```text
tools/vmt-data-sync/data/2026-12-09_11-25-00/
├── ccf_vmt.csv                  # saved when --download-ccf is set
├── wc_vmt.csv                   # saved when --fetch-wc is set
├── wc_ccf_reconciliation.xlsx   # saved unless --download-only or explicit --output is passed
└── report.html                  # interactive change & reconciliation report (unless --no-report)
```

Any explicit `--wc`, `--ccf`, or `--output` path overrides the snapshot folder path for that file.

## CLI Options

| Flag                    | Default                                                                                              | Description                                                                                 |
| ----------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `--wc <path>`           | `./wc_vmt.csv` (or `<run-dir>/wc_vmt.csv` with `--fetch-wc`)                                         | Path to WC VMT CSV file                                                                     |
| `--ccf <path>`          | `./ccf_vmt.csv` (or `<run-dir>/ccf_vmt.csv` with `--download-ccf`)                                   | Path to CCF VMT CSV file                                                                    |
| `--output <path>`, `-o` | `./wc_ccf_reconciliation.xlsx` (or `<run-dir>/wc_ccf_reconciliation.xlsx` when downloading/fetching) | Output `.xlsx` workbook path                                                                |
| `--data-dir <dir>`      | `tools/vmt-data-sync/data`                                                                           | Base directory for timestamped snapshot folders                                             |
| `--threshold <0..1>`    | `0.90`                                                                                               | Fuzzy name match ratio threshold                                                            |
| `--download-ccf`        | `false`                                                                                              | Automate downloading the latest CCF VMT CSV via Playwright                                  |
| `--fetch-wc`            | `false`                                                                                              | Fetch WC members from Supabase (`public.users`) and snapshot `wc_vmt.csv`                   |
| `--download-only`       | `false`                                                                                              | Stop after saving downloaded/fetched CSV snapshot(s) without reconciling                    |
| `--upload`              | `false`                                                                                              | Upload `09_Matched_Upload` CCF metadata fields to WelcomeHub via `apply_bulk_member_upsert` |
| `--dry-run`             | `false`                                                                                              | Preview WelcomeHub upload diffs without writing to Supabase (requires `--upload`)           |
| `--no-report`           | `false`                                                                                              | Skip generating `report.html` alongside the workbook                                        |
| `--headed`              | `false`                                                                                              | Launch visible Chromium browser when using `--download-ccf`                                 |
| `--slow-mo <ms>`        | `0`                                                                                                  | Slow down Playwright actions by `<ms>` milliseconds                                         |
| `--timeout <ms>`        | `30000`                                                                                              | Playwright action timeout in ms                                                             |
| `-h`, `--help`          | —                                                                                                    | Display help text                                                                           |

## Credentials

Offline CSV runs require **no environment variables**. When using `--download-ccf` or `--fetch-wc`, credentials are loaded in priority order from:

1. `process.env`
2. `tools/vmt-data-sync/.env`
3. `tools/vmt-status-sync/.env` (shared with `npm run sync:vmt-status`)
4. `.env.local`
5. `.env`

Required variables by flag:

- `--download-ccf`: `CCF_VMT_EMAIL`, `CCF_VMT_PASSWORD` (optional: `CCF_VMT_URL`, `CCF_VMT_TARGET_PATH`, `CCF_VMT_TIMEOUT_MS`)
- `--fetch-wc` / `--upload`: `SUPABASE_URL` (or `VITE_SUPABASE_URL`) plus either:
  - **Bot user (recommended for CI)**: `SUPABASE_ANON_KEY` (or `VITE_SUPABASE_PUBLISHABLE_KEY` / `VITE_SUPABASE_ANON_KEY`), `SUPABASE_SYNC_EMAIL`, `SUPABASE_SYNC_PASSWORD` (a dedicated Supabase Auth user assigned the `vmt` or `admin` role)
  - **Local fallback**: `SUPABASE_SERVICE_ROLE_KEY`

## Workbook Sheets

1. `00_Summary` — Counts across all match tiers, unmatched rows, and duplicates
2. `01_Email_Matches` — Exact normalized email matches (confidence `100`)
3. `02_Phone_Matches` — Exact normalized PH phone matches (confidence `95`)
4. `03_Name_Matches` — Exact normalized First Name / Nickname + Last Name matches (confidence `80`)
5. `04_Possible_Matches` — Fuzzy name matches meeting `--threshold`
6. `05_Not_In_CCF` — WC records with no match in CCF
7. `06_Duplicate_Emails` — WC records sharing a normalized email
8. `07_Duplicate_Phones` — WC records sharing a normalized phone
9. `08_Crosswalk` — Confirmed match crosswalk (`wc_member_id`, `match_type`, `confidence`)
10. `09_Matched_Upload` — Combined WC + CCF upload-ready rows (with `ccf_vmt_date` and `dgroup_since`)
11. `10_WC_VMT_Snapshot` — Original WC CSV rows
12. `11_CCF_VMT_Snapshot` — Original CCF CSV rows
13. `12_Not_In_WC` — Unmatched CCF rows with `snake_case` headers

## Running via GitHub Actions

A manual workflow is available at [`.github/workflows/vmt-data-sync.yml`](../../.github/workflows/vmt-data-sync.yml) (`workflow_dispatch`).

- **Modes**: `dry-run` (default), `push`, or `reconcile-only`.
- **Required GitHub Repository Secrets**:
  - `CCF_VMT_EMAIL`, `CCF_VMT_PASSWORD`
  - `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SYNC_EMAIL`, `SUPABASE_SYNC_PASSWORD` (dedicated Supabase Auth user with `vmt` or `admin` role — no `service_role` key required)
  - `CF_R2_ACCOUNT_ID`, `CF_R2_VMT_BUCKET_NAME`
  - `CF_R2_VMT_ACCESS_KEY_ID`, `CF_R2_VMT_SECRET_ACCESS_KEY` (optional if your existing `CF_R2_ACCESS_KEY_ID` / `CF_R2_SECRET_ACCESS_KEY` token has access to the VMT bucket; falls back automatically)
- **Outputs**: Zips the timestamped snapshot (`ccf_vmt.csv`, `wc_vmt.csv`, `wc_ccf_reconciliation.xlsx`, `report.html`) and uploads `vmt-data-sync-<YYYY-MM-DD_HH-mm-ss>.zip` to the root of the Cloudflare R2 bucket, and writes aggregate counts to the GitHub Actions job summary.

```bash
# Trigger a dry run from the CLI
gh workflow run vmt-data-sync.yml -f mode=dry-run

# Trigger a live push
gh workflow run vmt-data-sync.yml -f mode=push
```

## Tests

```bash
node --test tools/vmt-data-sync/__tests__/reconcile.test.js
```
