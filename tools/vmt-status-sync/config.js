import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const DEFAULT_VMT_URL = 'https://volunteer-management-admin.ccf.org.ph/';
export const DEFAULT_TARGET_PATH = '/recruitmentFormResponses';
export const DEFAULT_MINISTRY_NAME = 'Welcome Center';
export const DEFAULT_SATELLITE = 'Main';
export const DEFAULT_TIMEOUT_MS = 30000;

export function parseDotEnv(content) {
  const result = {};
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (key) {
      result[key] = value;
    }
  }
  return result;
}

export function loadEnvFiles(paths) {
  const merged = {};
  for (const filePath of paths) {
    if (!filePath || !fs.existsSync(filePath)) continue;
    try {
      const parsed = parseDotEnv(fs.readFileSync(filePath, 'utf-8'));
      for (const [key, value] of Object.entries(parsed)) {
        if (!(key in merged)) {
          merged[key] = value;
        }
      }
    } catch {
      // Ignore unreadable optional env files
    }
  }
  return merged;
}

export function parseBoolean(value, fallback = false) {
  if (typeof value === 'boolean') return value;
  if (value == null || value === '') return fallback;
  const normalized = String(value).trim().toLowerCase();
  if (['1', 'true', 'yes', 'y', 'on'].includes(normalized)) return true;
  if (['0', 'false', 'no', 'n', 'off'].includes(normalized)) return false;
  return fallback;
}

export function parsePositiveInt(value, flagName) {
  const parsed = Number.parseInt(String(value), 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(`Invalid value for ${flagName}: "${value}". Expected a positive integer.`);
  }
  return parsed;
}

export function parseNonNegativeInt(value, flagName) {
  const parsed = Number.parseInt(String(value), 10);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new Error(`Invalid value for ${flagName}: "${value}". Expected a non-negative integer.`);
  }
  return parsed;
}

export function parseCsvList(value) {
  if (!value) return [];
  return String(value)
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
}

export function parseCliArgs(argv) {
  const args = {
    help: false,
    dryRun: undefined,
    manualSubmit: false,
    headed: false,
    slowMo: 0,
    timeoutMs: undefined,
    limit: undefined,
    member: undefined,
    onlyActive: false,
    onlyInactive: false,
    skipStatuses: undefined,
    reportPath: undefined,
    noReport: false,
    saveLogs: undefined,
    outputDir: undefined,
    artifactsDir: undefined,
    failOnNotFound: false,
    ministryName: undefined,
    satellite: undefined,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    const nextValue = () => {
      if (i + 1 >= argv.length || argv[i + 1].startsWith('--')) {
        throw new Error(`Missing value for argument ${token}`);
      }
      i += 1;
      return argv[i];
    };

    switch (token) {
      case '-h':
      case '--help':
        args.help = true;
        break;
      case '--dry-run':
        args.dryRun = true;
        break;
      case '--apply':
        args.dryRun = false;
        break;
      case '--manual-submit':
        args.manualSubmit = true;
        args.headed = true;
        break;
      case '--headed':
        args.headed = true;
        break;
      case '--slow-mo':
        args.slowMo = parseNonNegativeInt(nextValue(), '--slow-mo');
        break;
      case '--timeout':
        args.timeoutMs = parsePositiveInt(nextValue(), '--timeout');
        break;
      case '--limit':
        args.limit = parsePositiveInt(nextValue(), '--limit');
        break;
      case '--member':
        args.member = nextValue().trim();
        break;
      case '--only-active':
        args.onlyActive = true;
        break;
      case '--only-inactive':
        args.onlyInactive = true;
        break;
      case '--skip-statuses':
        args.skipStatuses = parseCsvList(nextValue());
        break;
      case '--report':
        args.reportPath = nextValue();
        break;
      case '--no-report':
        args.noReport = true;
        break;
      case '--save-logs':
        args.saveLogs = true;
        break;
      case '--output-dir':
        args.outputDir = nextValue();
        break;
      case '--artifacts-dir':
        args.artifactsDir = nextValue();
        break;
      case '--fail-on-not-found':
        args.failOnNotFound = true;
        break;
      case '--ministry':
        args.ministryName = nextValue().trim();
        break;
      case '--satellite':
        args.satellite = nextValue().trim();
        break;
      default:
        throw new Error(`Unknown argument: ${token}. Run with --help to see supported options.`);
    }
  }

  if (args.onlyActive && args.onlyInactive) {
    throw new Error('Cannot combine --only-active and --only-inactive.');
  }
  if (args.manualSubmit && args.dryRun === true) {
    throw new Error('Cannot combine --manual-submit and --dry-run.');
  }

  return args;
}

export function getDefaultEnvPaths() {
  const repoRoot = path.resolve(__dirname, '..', '..');
  return [
    path.join(__dirname, '.env'),
    path.join(repoRoot, '.env.local'),
    path.join(repoRoot, '.env'),
  ];
}

export function parseConfig({
  argv = process.argv.slice(2),
  env = process.env,
  envFilePaths = getDefaultEnvPaths(),
} = {}) {
  const cli = parseCliArgs(argv);
  if (cli.help) {
    return { help: true };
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
  const ministryName = cli.ministryName ?? get('CCF_VMT_MINISTRY_NAME') ?? DEFAULT_MINISTRY_NAME;
  const satellite = cli.satellite ?? get('CCF_VMT_SATELLITE') ?? DEFAULT_SATELLITE;

  const supabaseUrl =
    get('SUPABASE_URL') ?? get('VITE_SUPABASE_URL') ?? get('NEXT_PUBLIC_SUPABASE_URL');
  const supabaseServiceRoleKey = get('SUPABASE_SERVICE_ROLE_KEY');

  const dryRun = cli.manualSubmit
    ? false
    : cli.dryRun !== undefined
      ? cli.dryRun
      : parseBoolean(get('CCF_VMT_DRY_RUN'), false);
  const timeoutMs =
    cli.timeoutMs ??
    (get('CCF_VMT_TIMEOUT_MS')
      ? parsePositiveInt(get('CCF_VMT_TIMEOUT_MS'), 'CCF_VMT_TIMEOUT_MS')
      : DEFAULT_TIMEOUT_MS);
  const skipStatuses = cli.skipStatuses ?? parseCsvList(get('CCF_VMT_SKIP_STATUSES'));
  const outputDir =
    cli.outputDir ??
    get('CCF_VMT_OUTPUT_DIR') ??
    path.resolve(__dirname, '..', '..', 'logs', 'vmt-status-sync');
  const saveLogs =
    cli.saveLogs !== undefined ? cli.saveLogs : parseBoolean(get('CCF_VMT_SAVE_LOGS'), false);
  const artifactsDir = cli.artifactsDir ?? get('CCF_VMT_ARTIFACTS_DIR') ?? null;

  const missing = [];
  if (!vmtEmail) missing.push('CCF_VMT_EMAIL');
  if (!vmtPassword) missing.push('CCF_VMT_PASSWORD');
  if (!supabaseUrl) missing.push('SUPABASE_URL (or VITE_SUPABASE_URL)');
  if (!supabaseServiceRoleKey) missing.push('SUPABASE_SERVICE_ROLE_KEY');

  if (missing.length > 0) {
    throw new Error(
      `Missing required configuration: ${missing.join(', ')}. Set them as environment variables or in tools/vmt-status-sync/.env.`,
    );
  }

  return {
    help: false,
    vmtUrl,
    targetPath,
    vmtEmail,
    vmtPassword,
    ministryName,
    satellite,
    supabaseUrl,
    supabaseServiceRoleKey,
    dryRun,
    manualSubmit: cli.manualSubmit,
    headed: cli.headed,
    slowMo: cli.slowMo,
    timeoutMs,
    limit: cli.limit,
    member: cli.member,
    onlyActive: cli.onlyActive,
    onlyInactive: cli.onlyInactive,
    skipStatuses,
    reportPath: cli.reportPath,
    noReport: cli.noReport,
    saveLogs,
    outputDir,
    artifactsDir,
    failOnNotFound: cli.failOnNotFound,
  };
}

export const HELP_TEXT = `
CCF VMT Volunteer Status Sync CLI

Syncs volunteer Active/Inactive status from Supabase (public.users.is_active)
to the CCF VMT Admin portal for the configured ministry (default: Welcome Center).

Usage:
  npm run sync:vmt-status -- [options]
  node tools/vmt-status-sync/cli.js [options]

Options:
  --dry-run                Inspect CCF VMT and log planned updates without clicking SUBMIT
  --apply                  Apply updates (overrides CCF_VMT_DRY_RUN=true)
  --manual-submit          Fill the status in the modal and pause for you to click SUBMIT (implies --headed)
  --headed                 Launch visible Chromium browser (headless by default for CI)
  --slow-mo <ms>           Slow down Playwright actions by <ms> milliseconds
  --timeout <ms>           Playwright action timeout in ms (default: 30000)
  --member <id-or-email>   Sync only a single member matching ccf_vmt_id or email
  --limit <n>              Process at most <n> members
  --only-active            Process only members with is_active = true
  --only-inactive          Process only members with is_active = false
  --ministry <name>        Override target ministry (default: Welcome Center)
  --satellite <name>       Override target satellite (default: Main, "" for any)
  --skip-statuses <csv>    Comma-separated CCF VMT statuses to skip (e.g. "form received,on leave")
  --save-logs              Also save terminal logs to <run-dir>/run.log
  --output-dir <dir>       Base directory for timestamped run folders (default: logs/vmt-status-sync)
  --report <path>          Custom JSON report path (default: <run-dir>/report.json)
  --no-report              Skip writing report.json
  --artifacts-dir <dir>    Custom directory for failure screenshots (default: <run-dir>/screenshots)
  --fail-on-not-found      Exit with code 1 if any member was not found in CCF VMT
  -h, --help               Show this help message
`.trim();
