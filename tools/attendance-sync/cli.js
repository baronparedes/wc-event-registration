#!/usr/bin/env node
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

import { getAppBaseDirectory, getManilaDateString, parseConfig } from './config.js';
import { createSnapshotDatabase, getDatabaseSignature } from './db.js';
import { logger } from './logger.js';
import { createRetryController } from './retry.js';
import { executeSyncRun } from './sync.js';
import { createSystemTray } from './tray.js';

function recordStartupFailure(msg) {
  logger.error(msg);
  try {
    const logsDir = path.resolve(process.cwd(), 'logs');
    if (!fs.existsSync(logsDir)) {
      fs.mkdirSync(logsDir, { recursive: true });
    }
    fs.appendFileSync(
      path.join(logsDir, 'startup-error.log'),
      `[${new Date().toISOString()}] ${msg}\n`,
      'utf-8',
    );
  } catch {
    // Ignore log directory write errors on read-only filesystems
  }
}

async function main() {
  // Ensure process working directory aligns with the app root even when launched from System32
  const appBase = getAppBaseDirectory();
  if (appBase && appBase !== process.cwd()) {
    try {
      process.chdir(appBase);
    } catch {
      // Fall back to current working directory
    }
  }

  const config = parseConfig();

  console.log(`
=====================================================
  Word Community - Service Attendance Sync Tool
=====================================================
Database:    ${path.resolve(config.dbPath)}
Endpoint:    ${config.endpoint}
Date:        ${config.targetDate}
Mode:        ${config.once ? 'Single-Run (--once)' : config.tray ? `System Tray & Watch (${config.pollIntervalMs / 1000}s interval)` : `Continuous Watch (${config.pollIntervalMs / 1000}s interval)`}
Sync Key:    ${config.syncKey ? 'Configured (***)' : 'MISSING (Must configure SYNC_API_KEY)'}
${config.dryRun ? 'DRY RUN:     ENABLED (No data will be sent)\n' : ''}=====================================================
`);

  if (!config.syncKey && !config.dryRun) {
    recordStartupFailure(
      'Missing SYNC_API_KEY. Configure SYNC_API_KEY in .env or pass --key <key>',
    );
    process.exit(1);
  }

  if (!fs.existsSync(config.dbPath)) {
    recordStartupFailure(`SQLite database file not found at: ${config.dbPath}`);
    process.exit(1);
  }
  logger.info('Live SQLite database verified. Zero-locking Snapshot Mode active.');

  let isRunning = true;
  let isSyncing = false;
  let intervalId = null;
  let tray = null;
  let lastSignature = '';
  const retryController = createRetryController({ baseDelayMs: 5000, maxDelayMs: 60000 });

  const cleanup = (exitCode = 0) => {
    if (!isRunning) return;
    isRunning = false;
    if (intervalId) {
      clearInterval(intervalId);
      intervalId = null;
    }
    if (tray) {
      tray.close();
      tray = null;
    }
    logger.info('Shutting down attendance sync service...');
    process.exit(exitCode);
  };

  process.on('SIGINT', () => cleanup(0));
  process.on('SIGTERM', () => cleanup(0));

  // Keep continuous watch/tray mode alive on unexpected runtime errors
  if (!config.once) {
    process.on('uncaughtException', (err) => {
      logger.error('Uncaught exception (service kept alive):', err);
    });
    process.on('unhandledRejection', (reason) => {
      logger.error('Unhandled promise rejection (service kept alive):', reason);
    });
  }

  const handleCycleFailure = (errorMessage, isNetworkError) => {
    const failureInfo = retryController.recordFailure({
      error: errorMessage,
      isNetworkError,
    });
    const delaySeconds = Math.round(failureInfo.delayMs / 1000);

    logger.warn(
      `Sync attempt #${failureInfo.consecutiveFailures} failed (${errorMessage}). Retrying in ${delaySeconds}s...`,
    );

    if (tray) {
      const statusPrefix = failureInfo.isOffline ? 'Offline' : 'Error';
      tray.updateStatus(
        `Status: ${statusPrefix} (Retrying in ${delaySeconds}s)`,
        `WC Attendance Sync - ${statusPrefix}`,
      );

      if (failureInfo.shouldNotify) {
        tray.notify({
          title: failureInfo.isOffline ? 'Attendance Sync Offline' : 'Attendance Sync Error',
          message: `${errorMessage}. Will automatically retry until restored.`,
          type: failureInfo.isOffline ? 'Warning' : 'Error',
        });
      }
    }
  };

  // Helper to run one sync cycle; returns true on success, false on failure
  const runCycle = async () => {
    if (isSyncing || !isRunning) return true;
    isSyncing = true;
    if (tray) {
      tray.updateStatus('Status: Syncing...', `WC Attendance Sync - Syncing ${config.targetDate}`);
    }
    let snapshot = null;
    try {
      // Auto-update targetDate to today if not pinned by CLI flag or env
      const currentDate = getManilaDateString();
      if (
        !process.argv.includes('--date') &&
        !process.env.TARGET_DATE &&
        config.targetDate !== currentDate
      ) {
        logger.info(
          `Date changed from ${config.targetDate} to ${currentDate}. Updating sync target.`,
        );
        config.targetDate = currentDate;
        if (tray) {
          tray.updateDate(currentDate);
        }
      }

      const signatureBeforeCycle = getDatabaseSignature(config.dbPath);
      snapshot = createSnapshotDatabase(config.dbPath);
      const result = await executeSyncRun(snapshot.db, config);

      if (result?.error) {
        handleCycleFailure(result.error, Boolean(result.isNetworkError));
        return false;
      }

      // Only advance lastSignature after a successful sync cycle
      lastSignature = signatureBeforeCycle;
      const { recovered, previousFailures } = retryController.recordSuccess();

      if (recovered) {
        logger.success(
          `Connection restored after ${previousFailures} failed attempt(s). Attendance sync is back online.`,
        );
      }

      if (tray) {
        const timeStr = new Date().toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: true,
        });

        if (recovered) {
          const syncedCount = result?.syncedCount || 0;
          tray.updateStatus(
            syncedCount > 0
              ? `Status: Idle (Synced ${timeStr})`
              : `Status: Watching (Last check ${timeStr})`,
            'WC Attendance Sync - Active',
          );
          tray.notify({
            title: 'Attendance Sync Restored',
            message:
              syncedCount > 0
                ? `Back online. Synced ${syncedCount} record(s) for ${config.targetDate}.`
                : `Connection restored. All records for ${config.targetDate} are up to date.`,
            type: 'Info',
          });
        } else if (result && result.syncedCount > 0) {
          tray.updateStatus(`Status: Idle (Synced ${timeStr})`, 'WC Attendance Sync - Active');
          tray.notify({
            title: 'Attendance Records Synced',
            message: `Successfully synced ${result.syncedCount} record(s) for ${config.targetDate}.`,
            type: 'Info',
          });
        } else {
          tray.updateStatus(
            `Status: Watching (Last check ${timeStr})`,
            'WC Attendance Sync - Active',
          );
        }
      }

      return true;
    } catch (err) {
      logger.error('Unexpected error during sync cycle', err);
      handleCycleFailure(err?.message || 'Unexpected sync error', false);
      return false;
    } finally {
      if (snapshot) {
        snapshot.close();
      }
      isSyncing = false;
    }
  };

  if (config.tray) {
    const openLogsDir = () => {
      const logsDir = path.resolve(process.cwd(), 'logs');
      if (!fs.existsSync(logsDir)) {
        fs.mkdirSync(logsDir, { recursive: true });
      }
      if (process.platform === 'win32') {
        spawn('explorer.exe', [logsDir], { detached: true, stdio: 'ignore' }).unref();
      } else if (process.platform === 'darwin') {
        spawn('open', [logsDir], { detached: true, stdio: 'ignore' }).unref();
      } else if (process.platform === 'linux') {
        spawn('xdg-open', [logsDir], { detached: true, stdio: 'ignore' }).unref();
      }
    };

    const openConfigFile = () => {
      const envPath = path.resolve(process.cwd(), '.env');
      if (process.platform === 'win32') {
        spawn('notepad.exe', [envPath], { detached: true, stdio: 'ignore' }).unref();
      } else if (process.platform === 'darwin') {
        spawn('open', ['-t', envPath], { detached: true, stdio: 'ignore' }).unref();
      } else if (process.platform === 'linux') {
        spawn('xdg-open', [envPath], { detached: true, stdio: 'ignore' }).unref();
      }
    };

    tray = createSystemTray({
      targetDate: config.targetDate,
      onSyncNow: () => {
        retryController.resetSchedule();
        void runCycle();
      },
      onViewLogs: openLogsDir,
      onOpenConfig: openConfigFile,
      onExit: () => cleanup(0),
    });
    tray.init();
  }

  // Run initial pass
  const initialSuccess = await runCycle();

  if (config.once) {
    cleanup(initialSuccess ? 0 : 1);
    return;
  }

  logger.info(`Watching for new attendance records... (Press Ctrl+C to stop)`);

  // Watch for changes via polling + signature check + exponential backoff retries
  intervalId = setInterval(async () => {
    if (!isRunning || isSyncing) return;

    try {
      if (retryController.shouldRetryNow()) {
        await runCycle();
        return;
      }

      if (retryController.getState().isFailing) {
        return;
      }

      if (fs.existsSync(config.dbPath)) {
        const currentSignature = getDatabaseSignature(config.dbPath);
        const currentDate = getManilaDateString();
        const dateChanged =
          !process.argv.includes('--date') &&
          !process.env.TARGET_DATE &&
          config.targetDate !== currentDate;

        if (currentSignature !== lastSignature || dateChanged) {
          await runCycle();
        }
      }
    } catch (err) {
      logger.warn(`Poll tick error (will retry on next tick): ${err?.message || err}`);
    }
  }, config.pollIntervalMs);
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
