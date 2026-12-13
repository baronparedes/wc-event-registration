import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  DEFAULT_TARGET_PATH,
  DEFAULT_TIMEOUT_MS,
  DEFAULT_VMT_URL,
  loadEnvFiles,
  parseNonNegativeInt,
  parsePositiveInt,
} from '../vmt-status-sync/config.js';
import { formatRunTimestamp } from '../vmt-status-sync/logger.js';
import { DEFAULT_FUZZY_THRESHOLD } from './reconcile.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const DEFAULT_DATA_DIR = path.join(__dirname, 'data');

export const HELP_TEXT = `
WC / CCF VMT Data Reconciliation Tool

Usage:
  npm run sync:vmt-data -- [options]
  npm run sync:vmt-data:auto -- [options]
  npm run sync:vmt-data:download -- [options]
  npm run sync:vmt-data:push -- [options]
  node tools/vmt-data-sync/cli.js [options]

Options:
  --wc <path>          Path to WC VMT CSV file (default: ./wc_vmt.csv, or <run-dir>/wc_vmt.csv with --fetch-wc)
  --ccf <path>         Path to CCF VMT CSV file (default: ./ccf_vmt.csv, or <run-dir>/ccf_vmt.csv with --download-ccf)
  --output <path>, -o  Output .xlsx workbook path (default: ./wc_ccf_reconciliation.xlsx, or <run-dir>/wc_ccf_reconciliation.xlsx when downloading/fetching)
  --data-dir <dir>     Base directory for timestamped snapshot folders (default: tools/vmt-data-sync/data)
  --threshold <0..1>   Fuzzy name match threshold (default: ${DEFAULT_FUZZY_THRESHOLD})
  --download-ccf       Download fresh CCF VMT CSV via Playwright into the timestamped snapshot folder
  --fetch-wc           Fetch WC members from Supabase (public.users) and snapshot wc_vmt.csv
  --download-only      Only download/fetch CSV snapshot(s) without running reconciliation
  --upload             Upload 09_Matched_Upload CCF metadata fields to WelcomeHub via apply_bulk_member_upsert
  --dry-run            Preview WelcomeHub upload diffs without writing to Supabase (requires --upload)
  --no-report          Skip generating report.html alongside the workbook
  --headed             Launch visible Chromium browser when using --download-ccf
  --slow-mo <ms>       Slow down Playwright actions by <ms> milliseconds
  --timeout <ms>       Playwright action timeout in ms (default: ${DEFAULT_TIMEOUT_MS})
  -h, --help           Show this help message

Credentials (only required for --download-ccf / --fetch-wc / --upload):
  Loads from process.env, tools/vmt-data-sync/.env, tools/vmt-status-sync/.env,
  .env.local, and .env (in that priority order).
  - --download-ccf:      CCF_VMT_EMAIL, CCF_VMT_PASSWORD (optional: CCF_VMT_URL, CCF_VMT_TARGET_PATH)
  - --fetch-wc/--upload: SUPABASE_URL (or VITE_SUPABASE_URL) plus either:
                         (a) Bot user (recommended for CI): SUPABASE_ANON_KEY (or VITE_SUPABASE_PUBLISHABLE_KEY / VITE_SUPABASE_ANON_KEY), SUPABASE_SYNC_EMAIL, SUPABASE_SYNC_PASSWORD
                         (b) Local fallback: SUPABASE_SERVICE_ROLE_KEY

Examples:
  # Offline reconciliation from local CSVs
  npm run sync:vmt-data

  # Download CCF VMT CSV + fetch WC CSV into tools/vmt-data-sync/data/<timestamp>/ (no reconciliation)
  npm run sync:vmt-data:download

  # Fully automated: snapshot CCF + WC CSVs and generate workbook in tools/vmt-data-sync/data/<timestamp>/
  npm run sync:vmt-data:auto

  # Preview what would be uploaded to WelcomeHub without writing
  npm run sync:vmt-data:push -- --dry-run

  # Full end-to-end: download CCF + fetch WC + reconcile + upload matched CCF fields to WelcomeHub
  npm run sync:vmt-data:push
`.trim();

function consumeFlagValue(argv, index, flagName) {
  const value = argv[index + 1];
  if (value === undefined || value.startsWith('-')) {
    throw new Error(`Missing value for ${flagName}`);
  }
  return value;
}

export function getDefaultEnvPaths() {
  const repoRoot = path.resolve(__dirname, '..', '..');
  return [
    path.join(__dirname, '.env'),
    path.resolve(__dirname, '..', 'vmt-status-sync', '.env'),
    path.join(repoRoot, '.env.local'),
    path.join(repoRoot, '.env'),
  ];
}

export function parseCliArgs(argv = process.argv.slice(2), cwd = process.cwd()) {
  const options = {
    wcFile: 'wc_vmt.csv',
    ccfFile: 'ccf_vmt.csv',
    outputFile: 'wc_ccf_reconciliation.xlsx',
    dataDir: DEFAULT_DATA_DIR,
    wcExplicit: false,
    ccfExplicit: false,
    outputExplicit: false,
    fuzzyThreshold: DEFAULT_FUZZY_THRESHOLD,
    downloadCcf: false,
    fetchWc: false,
    downloadOnly: false,
    upload: false,
    dryRun: false,
    noReport: false,
    headed: false,
    slowMo: 0,
    timeoutMs: undefined,
    help: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];

    if (arg === '-h' || arg === '--help') {
      options.help = true;
      continue;
    }

    if (arg === '--download-ccf') {
      options.downloadCcf = true;
      continue;
    }

    if (arg === '--fetch-wc') {
      options.fetchWc = true;
      continue;
    }

    if (arg === '--download-only') {
      options.downloadOnly = true;
      continue;
    }

    if (arg === '--upload') {
      options.upload = true;
      continue;
    }

    if (arg === '--dry-run') {
      options.dryRun = true;
      continue;
    }

    if (arg === '--no-report') {
      options.noReport = true;
      continue;
    }

    if (arg === '--headed') {
      options.headed = true;
      continue;
    }

    if (arg === '--wc') {
      options.wcFile = consumeFlagValue(argv, i, '--wc');
      options.wcExplicit = true;
      i += 1;
      continue;
    }

    if (arg.startsWith('--wc=')) {
      options.wcFile = arg.slice('--wc='.length);
      options.wcExplicit = true;
      continue;
    }

    if (arg === '--ccf') {
      options.ccfFile = consumeFlagValue(argv, i, '--ccf');
      options.ccfExplicit = true;
      i += 1;
      continue;
    }

    if (arg.startsWith('--ccf=')) {
      options.ccfFile = arg.slice('--ccf='.length);
      options.ccfExplicit = true;
      continue;
    }

    if (arg === '--output' || arg === '-o') {
      options.outputFile = consumeFlagValue(argv, i, arg);
      options.outputExplicit = true;
      i += 1;
      continue;
    }

    if (arg.startsWith('--output=')) {
      options.outputFile = arg.slice('--output='.length);
      options.outputExplicit = true;
      continue;
    }

    if (arg === '--data-dir') {
      options.dataDir = path.resolve(cwd, consumeFlagValue(argv, i, '--data-dir'));
      i += 1;
      continue;
    }

    if (arg.startsWith('--data-dir=')) {
      options.dataDir = path.resolve(cwd, arg.slice('--data-dir='.length));
      continue;
    }

    if (arg === '--threshold') {
      const raw = consumeFlagValue(argv, i, '--threshold');
      options.fuzzyThreshold = Number(raw);
      i += 1;
      continue;
    }

    if (arg.startsWith('--threshold=')) {
      options.fuzzyThreshold = Number(arg.slice('--threshold='.length));
      continue;
    }

    if (arg === '--slow-mo') {
      const raw = consumeFlagValue(argv, i, '--slow-mo');
      options.slowMo = parseNonNegativeInt(raw, '--slow-mo');
      i += 1;
      continue;
    }

    if (arg.startsWith('--slow-mo=')) {
      options.slowMo = parseNonNegativeInt(arg.slice('--slow-mo='.length), '--slow-mo');
      continue;
    }

    if (arg === '--timeout') {
      const raw = consumeFlagValue(argv, i, '--timeout');
      options.timeoutMs = parsePositiveInt(raw, '--timeout');
      i += 1;
      continue;
    }

    if (arg.startsWith('--timeout=')) {
      options.timeoutMs = parsePositiveInt(arg.slice('--timeout='.length), '--timeout');
      continue;
    }

    throw new Error(`Unknown argument: ${arg}`);
  }

  if (
    !Number.isFinite(options.fuzzyThreshold) ||
    options.fuzzyThreshold < 0 ||
    options.fuzzyThreshold > 1
  ) {
    throw new Error('--threshold must be a number between 0 and 1');
  }

  if (options.downloadOnly && !options.downloadCcf && !options.fetchWc) {
    throw new Error('--download-only requires --download-ccf and/or --fetch-wc');
  }

  if (options.downloadOnly && options.upload) {
    throw new Error('Cannot combine --download-only with --upload');
  }

  if (options.dryRun && !options.upload) {
    throw new Error('--dry-run requires --upload');
  }

  return {
    ...options,
    wcPath: path.resolve(cwd, options.wcFile),
    ccfPath: path.resolve(cwd, options.ccfFile),
    outputPath: path.resolve(cwd, options.outputFile),
  };
}

/**
 * Resolve final run paths, placing unspecified automated download/fetch/output files
 * into `<dataDir>/<timestamp>/` while preserving explicit CLI overrides and offline defaults.
 */
export function resolveRunPaths(config, now = new Date()) {
  const usesSnapshotDir = config.downloadCcf || config.fetchWc;
  if (!usesSnapshotDir) {
    return {
      runDir: null,
      wcPath: config.wcPath,
      ccfPath: config.ccfPath,
      outputPath: config.outputPath,
      reportPath: config.noReport
        ? null
        : path.join(path.dirname(config.outputPath), 'report.html'),
    };
  }

  const runDir = path.join(path.resolve(config.dataDir), formatRunTimestamp(now));
  const outputPath = config.outputExplicit
    ? config.outputPath
    : path.join(runDir, 'wc_ccf_reconciliation.xlsx');
  return {
    runDir,
    wcPath: config.fetchWc && !config.wcExplicit ? path.join(runDir, 'wc_vmt.csv') : config.wcPath,
    ccfPath:
      config.downloadCcf && !config.ccfExplicit ? path.join(runDir, 'ccf_vmt.csv') : config.ccfPath,
    outputPath,
    reportPath: config.noReport ? null : path.join(path.dirname(outputPath), 'report.html'),
  };
}

export function parseConfig({
  argv = process.argv.slice(2),
  cwd = process.cwd(),
  env = process.env,
  envFilePaths = getDefaultEnvPaths(),
} = {}) {
  const cli = parseCliArgs(argv, cwd);
  if (cli.help) {
    return cli;
  }

  const fileEnv = loadEnvFiles(envFilePaths);
  const get = (key) => {
    const procVal = env[key];
    if (procVal !== undefined && procVal !== '') return procVal;
    const fileVal = fileEnv[key];
    if (fileVal !== undefined && fileVal !== '') return fileVal;
    return undefined;
  };

  const vmtUrl = get('CCF_VMT_URL') ?? DEFAULT_VMT_URL;
  const targetPath = get('CCF_VMT_TARGET_PATH') ?? DEFAULT_TARGET_PATH;
  const vmtEmail = get('CCF_VMT_EMAIL');
  const vmtPassword = get('CCF_VMT_PASSWORD');

  const supabaseUrl =
    get('SUPABASE_URL') ?? get('VITE_SUPABASE_URL') ?? get('NEXT_PUBLIC_SUPABASE_URL');
  const supabaseAnonKey =
    get('SUPABASE_ANON_KEY') ??
    get('VITE_SUPABASE_PUBLISHABLE_KEY') ??
    get('VITE_SUPABASE_ANON_KEY');
  const supabaseSyncEmail = get('SUPABASE_SYNC_EMAIL');
  const supabaseSyncPassword = get('SUPABASE_SYNC_PASSWORD');
  const supabaseServiceRoleKey = get('SUPABASE_SERVICE_ROLE_KEY');

  const timeoutMs =
    cli.timeoutMs ??
    (get('CCF_VMT_TIMEOUT_MS')
      ? parsePositiveInt(get('CCF_VMT_TIMEOUT_MS'), 'CCF_VMT_TIMEOUT_MS')
      : DEFAULT_TIMEOUT_MS);

  const missing = [];
  if (cli.downloadCcf) {
    if (!vmtEmail) missing.push('CCF_VMT_EMAIL');
    if (!vmtPassword) missing.push('CCF_VMT_PASSWORD');
  }
  if (cli.fetchWc || cli.upload) {
    if (!supabaseUrl) missing.push('SUPABASE_URL (or VITE_SUPABASE_URL)');

    const hasAnyBotCreds = Boolean(supabaseSyncEmail || supabaseSyncPassword);
    const hasFullBotCreds = Boolean(supabaseAnonKey && supabaseSyncEmail && supabaseSyncPassword);

    if (hasAnyBotCreds) {
      if (!supabaseAnonKey) {
        missing.push('SUPABASE_ANON_KEY (or VITE_SUPABASE_PUBLISHABLE_KEY)');
      }
      if (!supabaseSyncEmail) missing.push('SUPABASE_SYNC_EMAIL');
      if (!supabaseSyncPassword) missing.push('SUPABASE_SYNC_PASSWORD');
    } else if (!hasFullBotCreds && !supabaseServiceRoleKey) {
      missing.push(
        'SUPABASE_ANON_KEY + SUPABASE_SYNC_EMAIL + SUPABASE_SYNC_PASSWORD (or SUPABASE_SERVICE_ROLE_KEY)',
      );
    }
  }

  if (missing.length > 0) {
    throw new Error(
      `Missing required configuration: ${missing.join(', ')}. Set them as environment variables or in tools/vmt-status-sync/.env (or .env.local).`,
    );
  }

  return {
    ...cli,
    vmtUrl,
    targetPath,
    vmtEmail,
    vmtPassword,
    supabaseUrl,
    supabaseAnonKey,
    supabaseSyncEmail,
    supabaseSyncPassword,
    supabaseServiceRoleKey,
    timeoutMs,
  };
}
