import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';

import { sendAttendanceBatch } from '../client.js';
import {
  getAppBaseDirectory,
  getManilaDateString,
  parseConfig,
  resolveDefaultDbPath,
} from '../config.js';
import { fetchNewAttendanceRecords, getDatabaseSignature } from '../db.js';
import { appendRuntimeLog } from '../logger.js';
import { createRetryController } from '../retry.js';
import { loadSyncState, saveSyncState } from '../state.js';
import { executeSyncRun } from '../sync.js';
import { createSystemTray } from '../tray.js';

// Prevent unit tests from writing into the repository root logs/ directory
process.env.ATTENDANCE_SYNC_DISABLE_FILE_LOG = '1';

test('getAppBaseDirectory and resolveDefaultDbPath return non-empty strings', () => {
  const baseDir = getAppBaseDirectory();
  assert.ok(typeof baseDir === 'string' && baseDir.length > 0);
  const dbPath = resolveDefaultDbPath();
  assert.ok(typeof dbPath === 'string' && dbPath.length > 0);
});

test('getManilaDateString produces valid YYYY-MM-DD date format', () => {
  const result = getManilaDateString(new Date('2026-10-18T00:00:00Z'));
  assert.match(result, /^\d{4}-\d{2}-\d{2}$/);
});

test('parseConfig parses CLI flags accurately', () => {
  const args = [
    '--db',
    '/tmp/test.db',
    '--endpoint',
    'https://example.com/sync',
    '--key',
    'test-key-123',
    '--date',
    '2026-10-18',
    '--interval',
    '5',
    '--batch-size',
    '250',
    '--once',
    '--dry-run',
  ];

  const config = parseConfig(args);
  assert.equal(config.dbPath, '/tmp/test.db');
  assert.equal(config.endpoint, 'https://example.com/sync');
  assert.equal(config.syncKey, 'test-key-123');
  assert.equal(config.targetDate, '2026-10-18');
  assert.equal(config.pollIntervalMs, 5000);
  assert.equal(config.batchSize, 250);
  assert.equal(config.once, true);
  assert.equal(config.watch, false);
  assert.equal(config.dryRun, true);
  assert.equal(config.tray, false);

  const trayConfig = parseConfig(['--tray']);
  assert.equal(trayConfig.tray, true);
  assert.equal(trayConfig.watch, true);
  assert.equal(trayConfig.once, false);
});

test('state management saves and restores checkpoints by date', () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'attendance-state-test-'));
  try {
    const initialState = loadSyncState('2026-10-18', tempDir);
    assert.equal(initialState.Comm_Attend, 0);
    assert.equal(initialState.Walkin_Attend, 0);
    assert.equal(initialState.OIC_Attend, 0);

    saveSyncState(
      {
        date: '2026-10-18',
        Comm_Attend: 100,
        Walkin_Attend: 20,
        OIC_Attend: 5,
      },
      tempDir,
    );

    const loadedState = loadSyncState('2026-10-18', tempDir);
    assert.equal(loadedState.Comm_Attend, 100);
    assert.equal(loadedState.Walkin_Attend, 20);
    assert.equal(loadedState.OIC_Attend, 5);

    // If date changes, state resets to 0
    const differentDateState = loadSyncState('2026-10-19', tempDir);
    assert.equal(differentDateState.Comm_Attend, 0);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('fetchNewAttendanceRecords reads matching date records and advances checkpoints', () => {
  const memDb = new DatabaseSync(':memory:');
  memDb.exec(`
    CREATE TABLE Comm_Attend (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      Name TEXT, Role TEXT, Date TEXT, Time TEXT, Time_Slot TEXT,
      Override INTEGER, Manual_Entry INTEGER, RFID TEXT, VolunteerID TEXT, "Table" TEXT
    );
    CREATE TABLE Walkin_Attend (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      Name TEXT, Role TEXT, Date TEXT, Time TEXT, Time_Slot TEXT,
      Override INTEGER, Manual_Entry INTEGER, RFID TEXT, VolunteerID TEXT, "Table" TEXT
    );
    CREATE TABLE OIC_Attend (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      Name TEXT, Role TEXT, Date TEXT, Time TEXT, Time_Slot TEXT,
      RFID TEXT, VolunteerID TEXT, "Table" TEXT
    );

    INSERT INTO Comm_Attend (Name, Role, Date, Time, Time_Slot, RFID, "Table")
    VALUES ('Member 1', 'Prayer Coach', '2026-10-18', '16:00:00', '3PM', 'RFID1', '20');

    INSERT INTO Walkin_Attend (Name, Role, Date, Time, Time_Slot, RFID, "Table")
    VALUES ('Walkin 1', 'Usher', '2026-10-18', '16:05:00', '3PM', 'RFID2', '667');

    INSERT INTO Comm_Attend (Name, Role, Date, Time, Time_Slot, RFID, "Table")
    VALUES ('Past Member', 'Prayer Coach', '2026-10-11', '16:00:00', '3PM', 'RFID3', '20');
  `);

  const { records, newCheckpoint } = fetchNewAttendanceRecords(memDb, '2026-10-18', {
    Comm_Attend: 0,
    Walkin_Attend: 0,
    OIC_Attend: 0,
  });

  // Only 2 records match 2026-10-18 (the 2026-10-11 row is ignored)
  assert.equal(records.length, 2);
  assert.equal(records[0].name, 'Member 1');
  assert.equal(records[0].is_walk_in, false);
  assert.equal(records[1].name, 'Walkin 1');
  assert.equal(records[1].is_walk_in, true);

  assert.equal(newCheckpoint.Comm_Attend, 1);
  assert.equal(newCheckpoint.Walkin_Attend, 1);

  // Subsequent call with newCheckpoint yields 0 new rows
  const secondPass = fetchNewAttendanceRecords(memDb, '2026-10-18', newCheckpoint);
  assert.equal(secondPass.records.length, 0);

  memDb.close();
});

test('getDatabaseSignature detects modifications in SQLite database and WAL files', async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'attendance-sig-test-'));
  const dbPath = path.join(tempDir, 'test_wal_sig.db');

  try {
    const db = new DatabaseSync(dbPath);
    db.exec('PRAGMA journal_mode = WAL;');
    db.exec('CREATE TABLE test_tab (id INTEGER PRIMARY KEY, note TEXT);');

    const initialSig = getDatabaseSignature(dbPath);
    assert.ok(initialSig.length > 0);

    // Wait slightly to ensure filesystem timestamp ticks
    await new Promise((resolve) => setTimeout(resolve, 50));

    db.exec("INSERT INTO test_tab (note) VALUES ('WAL record');");
    const updatedSig = getDatabaseSignature(dbPath);

    assert.notEqual(initialSig, updatedSig, 'Signature should change after WAL insert');

    db.close();
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('createSystemTray initializes and responds to lifecycle methods safely', () => {
  let syncTriggered = false;
  let exitTriggered = false;

  const tray = createSystemTray({
    targetDate: '2026-10-18',
    onSyncNow: () => {
      syncTriggered = true;
    },
    onExit: () => {
      exitTriggered = true;
    },
  });

  assert.ok(tray);
  tray.init();

  // Test status and date update methods without throwing
  tray.updateStatus('Status: Testing', 'WC Sync - Test');
  tray.updateDate('2026-10-19');
  tray.notify({ title: 'Test Title', message: 'Test message body', type: 'Info' });

  // Test callback hooks
  tray.options.onSyncNow?.();
  tray.options.onExit?.();
  assert.equal(syncTriggered, true);
  assert.equal(exitTriggered, true);

  // Close safely
  tray.close();
});

test('createRetryController applies exponential backoff, caps at 60s, deduplicates notifications, and resets on recovery', () => {
  const retry = createRetryController({ baseDelayMs: 5000, maxDelayMs: 60000 });
  assert.equal(retry.shouldRetryNow(1000), false);
  assert.equal(retry.getState().isFailing, false);

  const f1 = retry.recordFailure({
    error: 'fetch failed (ENOTFOUND)',
    isNetworkError: true,
    now: 1000,
  });
  assert.equal(f1.consecutiveFailures, 1);
  assert.equal(f1.delayMs, 5000);
  assert.equal(f1.nextRetryAt, 6000);
  assert.equal(f1.isOffline, true);
  assert.equal(f1.shouldNotify, true);

  assert.equal(retry.shouldRetryNow(5999), false);
  assert.equal(retry.shouldRetryNow(6000), true);

  // Subsequent failures double delay up to 60s cap and do not re-trigger notifications
  const f2 = retry.recordFailure({ error: 'fetch failed', isNetworkError: true, now: 6000 });
  assert.equal(f2.delayMs, 10000);
  assert.equal(f2.shouldNotify, false);

  const f3 = retry.recordFailure({ error: 'fetch failed', isNetworkError: true, now: 16000 });
  assert.equal(f3.delayMs, 20000);
  assert.equal(f3.shouldNotify, false);

  const f4 = retry.recordFailure({ error: 'fetch failed', isNetworkError: true, now: 36000 });
  assert.equal(f4.delayMs, 40000);

  const f5 = retry.recordFailure({ error: 'fetch failed', isNetworkError: true, now: 76000 });
  assert.equal(f5.delayMs, 60000);

  const f6 = retry.recordFailure({ error: 'fetch failed', isNetworkError: true, now: 136000 });
  assert.equal(f6.delayMs, 60000);

  // Manual resetSchedule allows immediate retry
  retry.resetSchedule();
  assert.equal(retry.shouldRetryNow(136000), true);

  // Recovery resets all failure counters and notifies recovery
  const rec = retry.recordSuccess();
  assert.equal(rec.recovered, true);
  assert.equal(rec.previousFailures, 6);
  assert.equal(retry.getState().isFailing, false);
  assert.equal(retry.shouldRetryNow(999999), false);

  // Subsequent normal success does not report recovered
  const normal = retry.recordSuccess();
  assert.equal(normal.recovered, false);
  assert.equal(normal.previousFailures, 0);
});

test('sendAttendanceBatch classifies network errors, timeouts, and HTTP errors cleanly', async () => {
  const originalFetch = globalThis.fetch;
  try {
    // Network error with cause.code
    globalThis.fetch = async () => {
      const err = new TypeError('fetch failed');
      err.cause = { code: 'ENOTFOUND', message: 'getaddrinfo ENOTFOUND example.supabase.co' };
      throw err;
    };

    const netRes = await sendAttendanceBatch({
      endpoint: 'https://example.supabase.co/functions/v1/sync-kiosk-attendance',
      syncKey: 'secret',
      targetDate: '2026-10-18',
      records: [],
    });
    assert.equal(netRes.success, false);
    assert.equal(netRes.status, 0);
    assert.equal(netRes.isNetworkError, true);
    assert.match(netRes.error, /ENOTFOUND/);

    // Timeout (AbortError)
    globalThis.fetch = async () => {
      const err = new Error('The operation was aborted');
      err.name = 'AbortError';
      throw err;
    };

    const timeoutRes = await sendAttendanceBatch({
      endpoint: 'https://example.supabase.co/functions/v1/sync-kiosk-attendance',
      syncKey: 'secret',
      targetDate: '2026-10-18',
      records: [],
      timeoutMs: 5000,
    });
    assert.equal(timeoutRes.success, false);
    assert.equal(timeoutRes.status, 408);
    assert.equal(timeoutRes.isNetworkError, true);

    // HTTP 500 server error
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ error: 'Database unavailable' }), {
        status: 500,
        statusText: 'Internal Server Error',
      });

    const httpRes = await sendAttendanceBatch({
      endpoint: 'https://example.supabase.co/functions/v1/sync-kiosk-attendance',
      syncKey: 'secret',
      targetDate: '2026-10-18',
      records: [],
    });
    assert.equal(httpRes.success, false);
    assert.equal(httpRes.status, 500);
    assert.equal(httpRes.isNetworkError, false);
    assert.equal(httpRes.error, 'Database unavailable');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('executeSyncRun preserves checkpoint on network failure and advances checkpoint on retry success', async () => {
  const originalFetch = globalThis.fetch;
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'attendance-sync-retry-test-'));
  const memDb = new DatabaseSync(':memory:');

  try {
    memDb.exec(`
      CREATE TABLE Comm_Attend (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        Name TEXT, Role TEXT, Date TEXT, Time TEXT, Time_Slot TEXT,
        Override INTEGER, Manual_Entry INTEGER, RFID TEXT, VolunteerID TEXT, "Table" TEXT
      );
      CREATE TABLE Walkin_Attend (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        Name TEXT, Role TEXT, Date TEXT, Time TEXT, Time_Slot TEXT,
        Override INTEGER, Manual_Entry INTEGER, RFID TEXT, VolunteerID TEXT, "Table" TEXT
      );
      CREATE TABLE OIC_Attend (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        Name TEXT, Role TEXT, Date TEXT, Time TEXT, Time_Slot TEXT,
        RFID TEXT, VolunteerID TEXT, "Table" TEXT
      );

      INSERT INTO Comm_Attend (Name, Role, Date, Time, Time_Slot, RFID, "Table")
      VALUES ('Member 1', 'Prayer Coach', '2026-10-18', '16:00:00', '3PM', 'RFID1', '20');
    `);

    const config = {
      endpoint: 'https://example.supabase.co/functions/v1/sync-kiosk-attendance',
      syncKey: 'secret',
      targetDate: '2026-10-18',
      dryRun: false,
      resetState: false,
      batchSize: 500,
      stateBaseDir: tempDir,
    };

    // First attempt: offline failure
    globalThis.fetch = async () => {
      const err = new TypeError('fetch failed');
      err.cause = { code: 'ENOTFOUND' };
      throw err;
    };

    const failRun = await executeSyncRun(memDb, config);
    assert.equal(failRun.isNetworkError, true);
    assert.ok(failRun.error);
    assert.equal(loadSyncState('2026-10-18', tempDir).Comm_Attend, 0);

    // Second attempt: back online
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ inserted_count: 1, updated_count: 0, unmatched: [] }), {
        status: 200,
      });

    const successRun = await executeSyncRun(memDb, config);
    assert.equal(successRun.error, undefined);
    assert.equal(successRun.syncedCount, 1);
    assert.equal(loadSyncState('2026-10-18', tempDir).Comm_Attend, 1);

    // Third attempt: nothing new to sync
    const idleRun = await executeSyncRun(memDb, config);
    assert.equal(idleRun.syncedCount, 0);
  } finally {
    globalThis.fetch = originalFetch;
    memDb.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('appendRuntimeLog writes timestamped plain-text entries to daily log file', () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'attendance-logger-test-'));
  const prevDisable = process.env.ATTENDANCE_SYNC_DISABLE_FILE_LOG;
  try {
    delete process.env.ATTENDANCE_SYNC_DISABLE_FILE_LOG;
    appendRuntimeLog('WARN', 'Offline test message', [new Error('ENOTFOUND')], tempDir);

    const files = fs.readdirSync(tempDir);
    assert.equal(files.length, 1);
    assert.match(files[0], /^sync-\d{4}-\d{2}-\d{2}\.log$/);

    const content = fs.readFileSync(path.join(tempDir, files[0]), 'utf-8');
    assert.match(content, /\[WARN\] Offline test message/);
    assert.match(content, /ENOTFOUND/);
  } finally {
    process.env.ATTENDANCE_SYNC_DISABLE_FILE_LOG = prevDisable;
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
