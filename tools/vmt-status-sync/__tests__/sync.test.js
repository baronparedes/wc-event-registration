import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { parseCliArgs, parseConfig, parseDotEnv } from '../config.js';
import { createRunLogger, formatRunTimestamp } from '../logger.js';
import { decideStatusAction, selectMatchingRow } from '../matcher.js';
import { extractCcfVmtId, filterMembers, normalizeMemberRecord } from '../members.js';
import { buildReportHtml, writeReportHtml } from '../reportViewer.js';
import { executeVmtStatusSync } from '../sync.js';

const silentLogger = {
  info: () => {},
  warn: () => {},
  error: () => {},
};

test('parseDotEnv strips quotes, skips comments, and preserves values with =', () => {
  const parsed = parseDotEnv(`
    # Comment line
    CCF_VMT_EMAIL="admin@example.com"
    CCF_VMT_PASSWORD='secret=pass=123'
    CCF_VMT_MINISTRY_NAME=Welcome Center
  `);

  assert.equal(parsed.CCF_VMT_EMAIL, 'admin@example.com');
  assert.equal(parsed.CCF_VMT_PASSWORD, 'secret=pass=123');
  assert.equal(parsed.CCF_VMT_MINISTRY_NAME, 'Welcome Center');
});

test('parseConfig prioritizes process.env over .env files for CI compatibility', () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vmt-config-test-'));
  const envFile = path.join(tempDir, '.env');
  fs.writeFileSync(
    envFile,
    [
      'CCF_VMT_EMAIL=file@example.com',
      'CCF_VMT_PASSWORD=file-pass',
      'SUPABASE_URL=https://file.supabase.co',
      'SUPABASE_SERVICE_ROLE_KEY=file-key',
      'CCF_VMT_DRY_RUN=true',
    ].join('\n'),
    'utf-8',
  );

  try {
    const config = parseConfig({
      argv: ['--apply', '--limit', '5', '--skip-statuses', 'Form Received, On Leave'],
      env: {
        CCF_VMT_EMAIL: 'ci@example.com',
        SUPABASE_SERVICE_ROLE_KEY: 'ci-secret-key',
      },
      envFilePaths: [envFile],
    });

    assert.equal(config.vmtEmail, 'ci@example.com');
    assert.equal(config.vmtPassword, 'file-pass');
    assert.equal(config.supabaseServiceRoleKey, 'ci-secret-key');
    assert.equal(config.ministryName, 'Welcome Center');
    assert.equal(config.satellite, 'Main');
    assert.equal(config.dryRun, false);
    assert.equal(config.limit, 5);
    assert.deepEqual(config.skipStatuses, ['form received', 'on leave']);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('parseConfig throws descriptive error when required credentials are missing', () => {
  assert.throws(
    () =>
      parseConfig({
        argv: [],
        env: {},
        envFilePaths: [],
      }),
    /Missing required configuration: CCF_VMT_EMAIL, CCF_VMT_PASSWORD/,
  );
});

test('parseCliArgs rejects conflicting active/inactive flags', () => {
  assert.throws(
    () => parseCliArgs(['--only-active', '--only-inactive']),
    /Cannot combine --only-active and --only-inactive/,
  );
  assert.throws(
    () => parseCliArgs(['--manual-submit', '--dry-run']),
    /Cannot combine --manual-submit and --dry-run/,
  );

  const manual = parseCliArgs(['--manual-submit', '--save-logs', '--no-report']);
  assert.equal(manual.manualSubmit, true);
  assert.equal(manual.headed, true);
  assert.equal(manual.saveLogs, true);
  assert.equal(manual.noReport, true);
});

test('formatRunTimestamp and createRunLogger write timestamped log entries when enabled', () => {
  const stamp = formatRunTimestamp(new Date(2026, 11, 8, 9, 5, 3));
  assert.equal(stamp, '2026-12-08_09-05-03');

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vmt-log-test-'));
  const logFilePath = path.join(tempDir, 'nested', 'run.log');
  try {
    const logger = createRunLogger({ logFilePath });
    logger.info('hello sync');
    logger.warn('watch out');
    const content = fs.readFileSync(logFilePath, 'utf-8');
    assert.match(content, /\[INFO\] hello sync/);
    assert.match(content, /\[WARN\] watch out/);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('extractCcfVmtId supports all metadata aliases and ignores blank values', () => {
  assert.equal(extractCcfVmtId({ ccf_vmt_id: ' VMT-1001 ' }), 'VMT-1001');
  assert.equal(extractCcfVmtId({ 'ccf-vmt-id': 'VMT-1002' }), 'VMT-1002');
  assert.equal(extractCcfVmtId({ 'CCF VMT ID': 'VMT-1003' }), 'VMT-1003');
  assert.equal(extractCcfVmtId({ ccf_vmt_id: '   ' }), null);
  assert.equal(extractCcfVmtId(null), null);
});

test('normalizeMemberRecord and filterMembers handle filtering and missing identifiers', () => {
  const members = [
    normalizeMemberRecord({
      id: 'u1',
      member_id: 'M-1',
      full_name: 'Test Active',
      first_name: 'Test',
      last_name: 'Active',
      email: 'active@example.com',
      is_active: true,
      metadata: { ccf_vmt_id: 'VMT-1' },
    }),
    normalizeMemberRecord({
      id: 'u2',
      member_id: 'M-2',
      full_name: 'Test Inactive',
      first_name: 'Test',
      last_name: 'Inactive',
      email: 'inactive@example.com',
      is_active: false,
      metadata: {},
    }),
    normalizeMemberRecord({
      id: 'u3',
      member_id: 'M-3',
      full_name: 'Test Missing Id',
      email: null,
      is_active: true,
      metadata: {},
    }),
  ];

  const allResult = filterMembers(members);
  assert.equal(allResult.processable.length, 2);
  assert.equal(allResult.skippedNoIdentifier.length, 1);
  assert.equal(allResult.processable[0].targetStatus, 'Active');
  assert.equal(allResult.processable[1].targetStatus, 'Inactive');

  const singleResult = filterMembers(members, { member: 'inactive@example.com' });
  assert.equal(singleResult.processable.length, 1);
  assert.equal(singleResult.processable[0].id, 'u2');
});

test('selectMatchingRow filters strictly by ministry and matches ccf_vmt_id 1:1', () => {
  const rows = [
    {
      index: 0,
      cells: [
        '',
        '',
        'id1',
        'Test',
        'User',
        '',
        'VMT-999',
        'Main',
        'Across Family Ministry',
        '',
        'Active',
      ],
      firstName: 'Test',
      lastName: 'User',
      ccfVmtId: 'VMT-999',
      satellite: 'Main',
      ministry: 'Across Family Ministry',
      status: 'Active',
    },
    {
      index: 1,
      cells: [
        '',
        '',
        'id1',
        'Test',
        'User',
        '',
        'VMT-999',
        'Main',
        'Welcome Center',
        '',
        'form received',
      ],
      firstName: 'Test',
      lastName: 'User',
      ccfVmtId: 'VMT-999',
      satellite: 'Main',
      ministry: 'Welcome Center',
      status: 'form received',
    },
  ];

  const member = {
    id: 'u1',
    fullName: 'Test User',
    firstName: 'Test',
    lastName: 'User',
    email: 'test.user@example.com',
    ccfVmtId: 'VMT-999',
    targetStatus: 'Active',
  };

  const result = selectMatchingRow(rows, member, {
    ministryName: 'Welcome Center',
    satellite: 'Main',
    searchMode: 'ccf_vmt_id',
  });

  assert.equal(result.match?.index, 1);
  assert.equal(result.matchedBy, 'ccf_vmt_id');
});

test('selectMatchingRow resolves Welcome Center [Main] status from recruitmentFormResponses ministryEntries', () => {
  const rows = [
    {
      index: 0,
      cells: ['', '', 'C4WkFkuAGLLs', '---', '---'],
      firstName: 'Test',
      lastName: 'Volunteer',
      email: 'test.volunteer@example.com',
      ccfVmtId: 'C4WkFkuAGLLs',
      ministryEntries: [
        { ministry: 'Welcome Center', satellite: 'Main', status: 'active' },
        { ministry: 'Others (IT)', satellite: 'Main', status: 'endorsed by dleader' },
      ],
    },
  ];

  const member = {
    id: 'u1',
    fullName: 'Test Volunteer',
    firstName: 'Test',
    lastName: 'Volunteer',
    email: 'test.volunteer@example.com',
    ccfVmtId: 'C4WkFkuAGLLs',
    targetStatus: 'Inactive',
  };

  const result = selectMatchingRow(rows, member, {
    ministryName: 'Welcome Center',
    satellite: 'Main',
    searchMode: 'ccf_vmt_id',
  });

  assert.equal(result.match?.index, 0);
  assert.equal(result.match?.status, 'active');
  assert.equal(result.matchedBy, 'ccf_vmt_id');
});

test('selectMatchingRow rejects ambiguous email fallback matches', () => {
  const rows = [
    {
      index: 0,
      cells: [],
      firstName: 'Test',
      lastName: 'One',
      email: 'shared@example.com',
      ccfVmtId: 'VMT-1',
      satellite: 'Main',
      ministry: 'Welcome Center',
      status: 'Active',
    },
    {
      index: 1,
      cells: [],
      firstName: 'Test',
      lastName: 'Two',
      email: 'shared@example.com',
      ccfVmtId: 'VMT-2',
      satellite: 'Main',
      ministry: 'Welcome Center',
      status: 'Active',
    },
  ];

  const result = selectMatchingRow(
    rows,
    {
      fullName: 'Test Other',
      firstName: 'Test',
      lastName: 'Other',
      email: 'shared@example.com',
      ccfVmtId: null,
    },
    {
      ministryName: 'Welcome Center',
      satellite: 'Main',
      searchMode: 'email',
    },
  );

  assert.equal(result.match, null);
  assert.equal(result.reason, 'ambiguous_match');
});

test('selectMatchingRow ignores rows where email only appears in dgroup leader or parent columns', () => {
  const rows = [
    {
      index: 0,
      cells: ['', '', 'VMT-MEMBER', 'Test', 'Member', 'member@example.com', 'leader@example.com'],
      firstName: 'Test',
      lastName: 'Member',
      email: 'member@example.com',
      ccfVmtId: 'VMT-MEMBER',
      ministryEntries: [{ ministry: 'Welcome Center', satellite: 'Main', status: 'active' }],
    },
  ];

  const result = selectMatchingRow(
    rows,
    {
      fullName: 'Test Leader',
      firstName: 'Test',
      lastName: 'Leader',
      email: 'leader@example.com',
      ccfVmtId: null,
    },
    {
      ministryName: 'Welcome Center',
      satellite: 'Main',
      searchMode: 'email',
    },
  );

  assert.equal(result.match, null);
  assert.equal(result.reason, 'not_found');
});

test('decideStatusAction handles already_in_sync, protected statuses, and updates', () => {
  assert.equal(decideStatusAction('Active', 'Active', []), 'already_in_sync');
  assert.equal(decideStatusAction('  inactive ', 'Inactive', []), 'already_in_sync');
  assert.equal(
    decideStatusAction('form received', 'Active', ['form received']),
    'skipped_protected_status',
  );
  assert.equal(decideStatusAction('form received', 'Active', []), 'update');
  assert.equal(decideStatusAction('Active', 'Inactive', []), 'update');
});

test('executeVmtStatusSync skips modal when in sync, falls back to email, and recovers on errors', async () => {
  const searchedQueries = [];
  const updatedCalls = [];
  let closedModalCount = 0;

  const mockRowsByQuery = {
    'VMT-SYNCED': [
      {
        index: 0,
        cells: [],
        firstName: 'Test',
        lastName: 'Synced',
        ccfVmtId: 'VMT-SYNCED',
        satellite: 'Main',
        ministry: 'Welcome Center',
        status: 'Active',
      },
    ],
    'VMT-MISSING': [],
    'fallback@example.com': [
      {
        index: 0,
        cells: [],
        firstName: 'Test',
        lastName: 'Fallback',
        email: 'fallback@example.com',
        ccfVmtId: 'VMT-OTHER',
        satellite: 'Main',
        ministry: 'Welcome Center',
        status: 'Active',
      },
    ],
    'VMT-ERROR': [
      {
        index: 0,
        cells: [],
        firstName: 'Test',
        lastName: 'Broken',
        ccfVmtId: 'VMT-ERROR',
        satellite: 'Main',
        ministry: 'Welcome Center',
        status: 'Active',
      },
    ],
  };

  let activeQuery = '';
  const mockVmtClient = {
    login: async () => {},
    openMinistryVolunteers: async () => {},
    searchTable: async (query) => {
      activeQuery = query;
      searchedQueries.push(query);
    },
    readVisibleRows: async () => mockRowsByQuery[activeQuery] || [],
    updateRowStatus: async (rowIndex, targetStatus) => {
      if (activeQuery === 'VMT-ERROR') {
        throw new Error('Simulated modal timeout');
      }
      updatedCalls.push({ activeQuery, rowIndex, targetStatus });
      return { outcome: 'updated', previousStatus: 'Active', targetStatus };
    },
    closeModalIfOpen: async () => {
      closedModalCount += 1;
    },
    captureScreenshot: async (filePath) => filePath,
  };

  const summary = await executeVmtStatusSync({
    members: [
      {
        id: 'u1',
        fullName: 'Test Synced',
        firstName: 'Test',
        lastName: 'Synced',
        email: 'synced@example.com',
        ccfVmtId: 'VMT-SYNCED',
        isActive: true,
        targetStatus: 'Active',
      },
      {
        id: 'u2',
        fullName: 'Test Fallback',
        firstName: 'Test',
        lastName: 'Fallback',
        email: 'fallback@example.com',
        ccfVmtId: 'VMT-MISSING',
        isActive: false,
        targetStatus: 'Inactive',
      },
      {
        id: 'u3',
        fullName: 'Test Broken',
        firstName: 'Test',
        lastName: 'Broken',
        email: 'broken@example.com',
        ccfVmtId: 'VMT-ERROR',
        isActive: false,
        targetStatus: 'Inactive',
      },
    ],
    skippedNoIdentifier: [
      {
        id: 'u4',
        fullName: 'Test No Id',
        ccfVmtId: null,
        email: null,
        targetStatus: 'Active',
      },
    ],
    vmtClient: mockVmtClient,
    config: {
      ministryName: 'Welcome Center',
      satellite: 'Main',
      dryRun: false,
      skipStatuses: [],
      artifactsDir: '/tmp/vmt-test-artifacts',
    },
    logger: silentLogger,
  });

  assert.deepEqual(searchedQueries, [
    'VMT-SYNCED',
    'VMT-MISSING',
    'fallback@example.com',
    'VMT-ERROR',
  ]);
  assert.equal(updatedCalls.length, 1);
  assert.equal(updatedCalls[0].activeQuery, 'fallback@example.com');
  assert.equal(updatedCalls[0].targetStatus, 'Inactive');
  assert.equal(closedModalCount, 1);
  assert.equal(summary.counts.total, 4);
  assert.equal(summary.counts.alreadyInSync, 1);
  assert.equal(summary.counts.updated, 1);
  assert.equal(summary.counts.errors, 1);
  assert.equal(summary.counts.skippedNoIdentifier, 1);
});

test('executeVmtStatusSync in dry-run mode reports planned updates without calling updateRowStatus', async () => {
  let updateCalled = false;
  const mockVmtClient = {
    login: async () => {},
    openMinistryVolunteers: async () => {},
    searchTable: async () => {},
    readVisibleRows: async () => [
      {
        index: 0,
        cells: [],
        firstName: 'Test',
        lastName: 'Dry',
        ccfVmtId: 'VMT-DRY',
        satellite: 'Main',
        ministry: 'Welcome Center',
        status: 'form received',
      },
    ],
    updateRowStatus: async () => {
      updateCalled = true;
      return { outcome: 'updated', previousStatus: 'form received', targetStatus: 'Active' };
    },
  };

  const summary = await executeVmtStatusSync({
    members: [
      {
        id: 'u1',
        fullName: 'Test Dry',
        firstName: 'Test',
        lastName: 'Dry',
        email: 'dry@example.com',
        ccfVmtId: 'VMT-DRY',
        isActive: true,
        targetStatus: 'Active',
      },
    ],
    vmtClient: mockVmtClient,
    config: {
      ministryName: 'Welcome Center',
      satellite: 'Main',
      dryRun: true,
      skipStatuses: [],
    },
    logger: silentLogger,
  });

  assert.equal(updateCalled, false);
  assert.equal(summary.counts.wouldUpdate, 1);
  assert.equal(summary.counts.updated, 0);
});

test('executeVmtStatusSync logs dirty form validation errors as skipped and moves on', async () => {
  const mockVmtClient = {
    login: async () => {},
    openMinistryVolunteers: async () => {},
    searchTable: async () => {},
    readVisibleRows: async () => [
      {
        index: 0,
        cells: [],
        firstName: 'Test',
        lastName: 'Dirty',
        ccfVmtId: 'VMT-DIRTY',
        satellite: 'Main',
        ministry: 'Welcome Center',
        status: 'Form Received',
      },
    ],
    updateRowStatus: async () => ({
      outcome: 'skipped_validation_error',
      previousStatus: 'Form Received',
      targetStatus: 'Active',
      validationErrors: ['Invalid mobile number'],
    }),
  };

  const summary = await executeVmtStatusSync({
    members: [
      {
        id: 'u1',
        fullName: 'Test Dirty',
        firstName: 'Test',
        lastName: 'Dirty',
        email: 'dirty@example.com',
        ccfVmtId: 'VMT-DIRTY',
        isActive: true,
        targetStatus: 'Active',
      },
    ],
    vmtClient: mockVmtClient,
    config: {
      ministryName: 'Welcome Center',
      satellite: 'Main',
      dryRun: false,
      skipStatuses: [],
    },
    logger: silentLogger,
  });

  assert.equal(summary.counts.skippedValidationError, 1);
  assert.equal(summary.counts.updated, 0);
  assert.equal(summary.counts.errors, 0);
  assert.deepEqual(summary.items[0].validationErrors, ['Invalid mobile number']);
});

test('writeReportHtml creates tandem report.html beside report.json with escaped embedded data', () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vmt-html-test-'));
  const reportPath = path.join(tempDir, 'report.json');
  const summary = {
    startedAt: '2026-12-08T14:00:00.000Z',
    finishedAt: '2026-12-08T14:01:00.000Z',
    dryRun: false,
    ministryName: 'Welcome Center',
    satellite: 'Main',
    counts: { total: 1, updated: 1, errors: 0 },
    items: [
      {
        userId: 'u1',
        fullName: 'Test </script> Viewer',
        ccfVmtId: 'VMT-1',
        outcome: 'updated',
      },
    ],
  };

  try {
    const htmlPath = writeReportHtml(reportPath, summary);
    assert.equal(htmlPath, path.join(tempDir, 'report.html'));
    const html = fs.readFileSync(htmlPath, 'utf-8');
    assert.match(html, /const REPORT_FILENAME = "report\.json"/);
    assert.match(html, /Test \\u003c\/script> Viewer/);
    assert.equal(buildReportHtml(summary).includes('</script> Viewer'), false);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
