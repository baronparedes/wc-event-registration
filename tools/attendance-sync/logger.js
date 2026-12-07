import fs from 'node:fs';
import path from 'node:path';

const isColorSupported = Boolean(process.stdout.isTTY) && process.env.NODE_DISABLE_COLORS !== '1';

const colors = {
  reset: isColorSupported ? '\x1b[0m' : '',
  gray: isColorSupported ? '\x1b[90m' : '',
  green: isColorSupported ? '\x1b[32m' : '',
  yellow: isColorSupported ? '\x1b[33m' : '',
  red: isColorSupported ? '\x1b[31m' : '',
  cyan: isColorSupported ? '\x1b[36m' : '',
  magenta: isColorSupported ? '\x1b[35m' : '',
  bold: isColorSupported ? '\x1b[1m' : '',
};

function timestamp() {
  return new Date().toLocaleTimeString('en-US', { hour12: false });
}

function getLogDateString(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function formatLogArg(arg) {
  if (arg instanceof Error) {
    return arg.stack || arg.message || String(arg);
  }
  if (typeof arg === 'object' && arg !== null) {
    try {
      return JSON.stringify(arg);
    } catch {
      return String(arg);
    }
  }
  return String(arg);
}

/**
 * Append a plain-text timestamped runtime log line to logs/sync-YYYY-MM-DD.log.
 * Never throws so logging I/O issues cannot interrupt synchronization.
 */
export function appendRuntimeLog(
  level,
  msg,
  args = [],
  logsDir = path.resolve(process.cwd(), 'logs'),
) {
  if (process.env.ATTENDANCE_SYNC_DISABLE_FILE_LOG === '1') return;

  try {
    if (!fs.existsSync(logsDir)) {
      fs.mkdirSync(logsDir, { recursive: true });
    }
    const now = new Date();
    const logFilePath = path.resolve(logsDir, `sync-${getLogDateString(now)}.log`);
    const extra = args.length > 0 ? ' ' + args.map(formatLogArg).join(' ') : '';
    const line = `[${now.toISOString()}] [${level}] ${String(msg)}${extra}\n`;
    fs.appendFileSync(logFilePath, line, 'utf-8');
  } catch {
    // Never let file logging errors crash the sync service
  }
}

export const logger = {
  info(msg, ...args) {
    console.log(
      `${colors.gray}[${timestamp()}]${colors.reset} ${colors.cyan}[INFO]${colors.reset} ${msg}`,
      ...args,
    );
    appendRuntimeLog('INFO', msg, args);
  },

  success(msg, ...args) {
    console.log(
      `${colors.gray}[${timestamp()}]${colors.reset} ${colors.green}[SUCCESS]${colors.reset} ${msg}`,
      ...args,
    );
    appendRuntimeLog('SUCCESS', msg, args);
  },

  sync(msg, ...args) {
    console.log(
      `${colors.gray}[${timestamp()}]${colors.reset} ${colors.magenta}[SYNC]${colors.reset} ${msg}`,
      ...args,
    );
    appendRuntimeLog('SYNC', msg, args);
  },

  warn(msg, ...args) {
    console.warn(
      `${colors.gray}[${timestamp()}]${colors.reset} ${colors.yellow}[WARN]${colors.reset} ${msg}`,
      ...args,
    );
    appendRuntimeLog('WARN', msg, args);
  },

  error(msg, ...args) {
    console.error(
      `${colors.gray}[${timestamp()}]${colors.reset} ${colors.red}[ERROR]${colors.reset} ${msg}`,
      ...args,
    );
    appendRuntimeLog('ERROR', msg, args);
  },
};

/**
 * Append unmatched attendance records to logs/unmatched-<date>.jsonl
 */
export function logUnmatchedRecords(
  date,
  unmatchedRows,
  logsDir = path.resolve(process.cwd(), 'logs'),
) {
  if (!unmatchedRows || unmatchedRows.length === 0) return;

  try {
    if (!fs.existsSync(logsDir)) {
      fs.mkdirSync(logsDir, { recursive: true });
    }

    const logFilePath = path.resolve(logsDir, `unmatched-${date}.jsonl`);
    const entries = unmatchedRows.map((row) =>
      JSON.stringify({ logged_at: new Date().toISOString(), ...row }),
    );

    fs.appendFileSync(logFilePath, entries.join('\n') + '\n', 'utf-8');
    logger.warn(
      `Recorded ${unmatchedRows.length} unmatched member(s) to ${path.relative(process.cwd(), logFilePath)}`,
    );
  } catch (err) {
    logger.error('Failed to write unmatched records to log file', err);
  }
}
