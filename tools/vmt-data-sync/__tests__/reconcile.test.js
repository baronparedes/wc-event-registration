import ExcelJS from 'exceljs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { downloadCcfExportFromPage } from '../ccfDownloader.js';
import { parseCliArgs, parseConfig, resolveRunPaths } from '../config.js';
import { parseCsvText, readCsvFile, serializeCsv, writeCsvFile } from '../csv.js';
import {
  formatDgroupSince,
  getNameAliases,
  normalizeEmail,
  normalizeName,
  normalizePhone,
  parseDateValue,
  sequenceMatcherRatio,
  toSnakeCase,
} from '../normalize.js';
import { reconcileVmtData } from '../reconcile.js';
import { buildDataSyncReportPayload, buildReportHtml, writeReportHtml } from '../reportViewer.js';
import { createAuthenticatedSupabaseClient } from '../supabaseClient.js';
import { buildUploadPlan, formatIsoDateOnly, uploadMatchedRows } from '../uploader.js';
import { formatRoleValue, mapUserRowToWcRecord } from '../wcFetcher.js';
import { writeReconciliationWorkbook } from '../workbook.js';

const CCF_HEADERS = [
  'Form Response Code',
  'Date',
  'First Name',
  'Nickname',
  'Last Name',
  'Email Address',
  'Contact Number',
  'Dgroup Status',
  'Dgroup Leader Name',
  'Dgroup Leader Contact Number',
  'Dgroup Leader Email Address',
  'Dgroup Member Since Month (with CURRENT DLeader)',
  'Dgroup Member Since Year (with CURRENT DLeader)',
  'Civil Status',
  'Profession/Occupation/Company',
  'Languages/Dialects Spoken',
  'City of Residence',
];

function makeCcfRow(overrides = {}) {
  return {
    'Form Response Code': 'CCF-001',
    Date: '2025-03-15',
    'First Name': 'Test Alpha',
    Nickname: '',
    'Last Name': 'Santos',
    'Email Address': 'alpha@example.com',
    'Contact Number': '+63 917 111 2222',
    'Dgroup Status': 'Member',
    'Dgroup Leader Name': 'Test Leader',
    'Dgroup Leader Contact Number': '09170000001',
    'Dgroup Leader Email Address': 'leader@example.com',
    'Dgroup Member Since Month (with CURRENT DLeader)': 'January',
    'Dgroup Member Since Year (with CURRENT DLeader)': '2023',
    'Civil Status': 'Single',
    'Profession/Occupation/Company': 'Engineer',
    'Languages/Dialects Spoken': 'English, Tagalog',
    'City of Residence': 'Pasig',
    ...overrides,
  };
}

test('parseCsvText handles BOM, quoted commas, escaped quotes, and embedded newlines', () => {
  const csv =
    '\uFEFFmember_id,first_name,notes\r\n' +
    'WC-1,"Test ""Quoted"" Name","Line 1\nLine 2, with comma"\r\n' +
    'WC-2,Test Plain,Simple\r\n';

  const parsed = parseCsvText(csv);
  assert.deepEqual(parsed.headers, ['member_id', 'first_name', 'notes']);
  assert.equal(parsed.rows.length, 2);
  assert.equal(parsed.rows[0].first_name, 'Test "Quoted" Name');
  assert.equal(parsed.rows[0].notes, 'Line 1\nLine 2, with comma');
  assert.equal(parsed.rows[1].member_id, 'WC-2');
});

test('normalization helpers match reconcile.py behavior', () => {
  assert.equal(normalizeEmail('  USER@Example.COM '), 'user@example.com');
  assert.equal(normalizeEmail(''), '');

  assert.equal(normalizePhone('+63 917-123-4567'), '9171234567');
  assert.equal(normalizePhone('0917 123 4567'), '9171234567');
  assert.equal(normalizePhone('9171234567'), '9171234567');
  assert.equal(normalizePhone(null), '');

  assert.equal(normalizeName('Test Juan Jr.', 'Dela-Cruz III'), 'TEST JUAN DELACRUZ');
  assert.equal(normalizeName('Sample Maria Sr', "O'Connor"), 'SAMPLE MARIA OCONNOR');

  const aliases = getNameAliases('Test Jonathan', 'Test Jon', 'Reyes');
  assert.deepEqual(
    [...aliases.entries()],
    [
      ['TEST JONATHAN REYES', 'First Name'],
      ['TEST JON REYES', 'Nickname'],
    ],
  );

  assert.equal(toSnakeCase('Profession/Occupation/Company'), 'profession_occupation_company');
  assert.equal(formatDgroupSince('January', '2023'), 'Jan-23');
  assert.equal(formatDgroupSince('Sept', '2023'), '');
  assert.equal(formatDgroupSince('Sep', '2024'), 'Sep-24');
  assert.equal(formatDgroupSince('', '2024'), '');

  const date = parseDateValue('2025-03-15');
  assert.ok(date instanceof Date);
  assert.equal(date.getUTCFullYear(), 2025);
  assert.equal(parseDateValue('not-a-date'), null);
});

test('sequenceMatcherRatio matches Python difflib.SequenceMatcher ratios', () => {
  assert.equal(sequenceMatcherRatio('SAMPLE SANTOS', 'SAMPLE SANTOS'), 1);
  assert.equal(sequenceMatcherRatio('', ''), 1);
  assert.equal(
    Number(sequenceMatcherRatio('TEST CHRISTOPHER REYES', 'TEST CHRISOPHER REYES').toFixed(4)),
    0.9767,
  );
  assert.equal(Number(sequenceMatcherRatio('PRIVATE THREAD', 'PRIVATE TREAD').toFixed(4)), 0.963);
  assert.equal(Number(sequenceMatcherRatio('ABC', 'XYZ').toFixed(4)), 0);
});

test('reconcileVmtData executes all 4 match tiers, duplicates, upload rows, and unmatched CCF', () => {
  const wcHeaders = ['VolunteerID', 'Firstname', 'Surname', 'nickname', 'email', 'phone', 'role'];
  const wcRows = [
    // Rule 1: Email match
    {
      VolunteerID: 'WC-01',
      Firstname: 'Test EmailMatch',
      Surname: 'Alpha',
      nickname: '',
      email: 'EMAIL.MATCH@example.com',
      phone: '09170000011',
      role: 'Usher',
    },
    // Rule 2: Phone match (also shares email with WC-06 for duplicate check)
    {
      VolunteerID: 'WC-02',
      Firstname: 'Test PhoneMatch',
      Surname: 'Beta',
      nickname: '',
      email: 'dup@example.com',
      phone: '+63 918 222 3333',
      role: 'Prayer Coach',
    },
    // Rule 3: Exact name match via WC Nickname -> CCF First Name
    {
      VolunteerID: 'WC-03',
      Firstname: 'Test Formal',
      Surname: 'Gamma',
      nickname: 'Test Nick',
      email: '',
      phone: '09179999999',
      role: 'OIC',
    },
    // Rule 4: Fuzzy match (>= 0.90)
    {
      VolunteerID: 'WC-04',
      Firstname: 'Test Christopher',
      Surname: 'Delta',
      nickname: '',
      email: '',
      phone: '09179999999',
      role: 'Usher',
    },
    // Not found in CCF
    {
      VolunteerID: 'WC-05',
      Firstname: 'Test Unmatched',
      Surname: 'Epsilon',
      nickname: '',
      email: 'dup@example.com',
      phone: '',
      role: 'Backroom Support',
    },
  ];

  const ccfRows = [
    makeCcfRow({
      'Form Response Code': 'CCF-E1',
      'First Name': 'Test Different',
      'Last Name': 'Alpha',
      'Email Address': 'email.match@example.com',
      'Contact Number': '09170000099',
      'Dgroup Member Since Month (with CURRENT DLeader)': 'Feb',
      'Dgroup Member Since Year (with CURRENT DLeader)': '2022',
    }),
    makeCcfRow({
      'Form Response Code': 'CCF-P1',
      'First Name': 'Test Phone',
      'Last Name': 'Beta',
      'Email Address': 'other@example.com',
      'Contact Number': '0918-222-3333',
    }),
    makeCcfRow({
      'Form Response Code': 'CCF-N1',
      'First Name': 'Test Nick',
      'Last Name': 'Gamma',
      'Email Address': 'gamma@example.com',
      'Contact Number': '09190000000',
    }),
    makeCcfRow({
      'Form Response Code': 'CCF-F1',
      'First Name': 'Test Chrisopher',
      'Last Name': 'Delta',
      'Email Address': 'delta@example.com',
      'Contact Number': '09200000000',
    }),
    makeCcfRow({
      'Form Response Code': 'CCF-UNMATCHED',
      'First Name': 'Test OnlyInCcf',
      'Last Name': 'Zeta',
      'Email Address': 'zeta@example.com',
      'Contact Number': '09210000000',
    }),
  ];

  const result = reconcileVmtData({
    wcHeaders,
    wcRows,
    ccfHeaders: CCF_HEADERS,
    ccfRows,
  });

  assert.equal(result.emailMatches.length, 1);
  assert.equal(result.emailMatches[0].wc_member_id, 'WC-01');
  assert.equal(result.emailMatches[0].confidence, 100);

  assert.equal(result.phoneMatches.length, 1);
  assert.equal(result.phoneMatches[0].wc_member_id, 'WC-02');
  assert.equal(result.phoneMatches[0].confidence, 95);

  assert.equal(result.nameMatches.length, 1);
  assert.equal(result.nameMatches[0].wc_member_id, 'WC-03');
  assert.equal(
    result.nameMatches[0].match_basis,
    'WC Nickname + Last Name / CCF First Name + Last Name',
  );
  assert.equal(result.nameMatches[0].confidence, 80);

  assert.equal(result.possibleMatches.length, 1);
  assert.equal(result.possibleMatches[0].wc_member_id, 'WC-04');
  assert.ok(result.possibleMatches[0].score >= 0.9);

  assert.equal(result.notFound.length, 1);
  assert.equal(result.notFound[0].wc_member_id, 'WC-05');
  assert.equal(result.notFound[0].role, 'Backroom Support');

  assert.equal(result.crosswalk.length, 3);
  assert.equal(result.matchedUploadRows.length, 3);
  assert.equal(result.matchedUploadRows[0].volunteerid, 'WC-01');
  assert.equal(result.matchedUploadRows[0].ccf_vmt_id, 'CCF-E1');
  assert.equal(result.matchedUploadRows[0].dgroup_since, 'Feb-22');
  assert.ok(result.matchedUploadRows[0].ccf_vmt_date instanceof Date);

  assert.equal(result.duplicateEmails.length, 2);
  assert.equal(result.duplicatePhones.length, 2);

  // CCF-F1 (fuzzy only, not confirmed) + CCF-UNMATCHED remain in notInWc
  assert.equal(result.notInWc.length, 2);
  assert.equal(result.notInWc[0].form_response_code, 'CCF-F1');
  assert.equal(result.notInWc[1].form_response_code, 'CCF-UNMATCHED');
});

test('reconcileVmtData validates missing required WC and CCF columns', () => {
  assert.throws(
    () =>
      reconcileVmtData({
        wcHeaders: ['member_id', 'first_name'],
        wcRows: [],
        ccfHeaders: CCF_HEADERS,
        ccfRows: [],
      }),
    /missing required columns: last_name/,
  );

  assert.throws(
    () =>
      reconcileVmtData({
        wcHeaders: ['member_id', 'first_name', 'last_name'],
        wcRows: [],
        ccfHeaders: ['Form Response Code'],
        ccfRows: [],
      }),
    /missing required upload columns/,
  );
});

test('parseCliArgs parses defaults, flags, and rejects invalid arguments', () => {
  const defaults = parseCliArgs([], '/tmp/work');
  assert.equal(defaults.wcPath, path.resolve('/tmp/work', 'wc_vmt.csv'));
  assert.equal(defaults.ccfPath, path.resolve('/tmp/work', 'ccf_vmt.csv'));
  assert.equal(defaults.outputPath, path.resolve('/tmp/work', 'wc_ccf_reconciliation.xlsx'));
  assert.equal(defaults.fuzzyThreshold, 0.9);

  const custom = parseCliArgs(
    ['--wc', 'a.csv', '--ccf=b.csv', '-o', 'out/c.xlsx', '--threshold', '0.85'],
    '/tmp/work',
  );
  assert.equal(custom.wcPath, path.resolve('/tmp/work', 'a.csv'));
  assert.equal(custom.ccfPath, path.resolve('/tmp/work', 'b.csv'));
  assert.equal(custom.outputPath, path.resolve('/tmp/work', 'out/c.xlsx'));
  assert.equal(custom.fuzzyThreshold, 0.85);

  assert.throws(() => parseCliArgs(['--threshold', '1.5']), /between 0 and 1/);
  assert.throws(() => parseCliArgs(['--unknown']), /Unknown argument/);
});

test('writeReconciliationWorkbook writes all 13 expected sheets readable by ExcelJS', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vmt-data-sync-'));
  try {
    const result = reconcileVmtData({
      wcHeaders: ['member_id', 'first_name', 'last_name', 'email', 'phone'],
      wcRows: [
        {
          member_id: 'WC-100',
          first_name: 'Test One',
          last_name: 'Santos',
          email: 'alpha@example.com',
          phone: '09171112222',
        },
      ],
      ccfHeaders: CCF_HEADERS,
      ccfRows: [makeCcfRow()],
    });

    const outPath = path.join(tmpDir, 'reconciled.xlsx');
    await writeReconciliationWorkbook(result, outPath);
    assert.ok(fs.existsSync(outPath));

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(outPath);

    const sheetNames = workbook.worksheets.map((ws) => ws.name);
    assert.deepEqual(sheetNames, [
      '00_Summary',
      '01_Email_Matches',
      '02_Phone_Matches',
      '03_Name_Matches',
      '04_Possible_Matches',
      '05_Not_In_CCF',
      '06_Duplicate_Emails',
      '07_Duplicate_Phones',
      '08_Crosswalk',
      '09_Matched_Upload',
      '10_WC_VMT_Snapshot',
      '11_CCF_VMT_Snapshot',
      '12_Not_In_WC',
    ]);

    const summarySheet = workbook.getWorksheet('00_Summary');
    assert.equal(summarySheet.rowCount, 12); // header + 11 metrics
    assert.equal(summarySheet.getRow(2).getCell(1).value, 'WC VMT records');
    assert.equal(summarySheet.getRow(2).getCell(2).value, 1);

    const emailSheet = workbook.getWorksheet('01_Email_Matches');
    assert.equal(emailSheet.rowCount, 2);
    assert.equal(emailSheet.getRow(2).getCell(1).value, 'WC-100');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('parseConfig validates credentials conditionally and parses download/fetch flags', () => {
  // Offline mode needs no credentials
  const offline = parseConfig({ argv: [], cwd: '/tmp/work', env: {}, envFilePaths: [] });
  assert.equal(offline.downloadCcf, false);
  assert.equal(offline.fetchWc, false);

  // --download-only requires --download-ccf
  assert.throws(
    () => parseConfig({ argv: ['--download-only'], cwd: '/tmp/work', env: {}, envFilePaths: [] }),
    /--download-only requires --download-ccf/,
  );

  // --download-ccf requires CCF_VMT_EMAIL and CCF_VMT_PASSWORD
  assert.throws(
    () => parseConfig({ argv: ['--download-ccf'], cwd: '/tmp/work', env: {}, envFilePaths: [] }),
    /CCF_VMT_EMAIL, CCF_VMT_PASSWORD/,
  );

  // --fetch-wc requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY
  assert.throws(
    () => parseConfig({ argv: ['--fetch-wc'], cwd: '/tmp/work', env: {}, envFilePaths: [] }),
    /SUPABASE_URL.*SUPABASE_SERVICE_ROLE_KEY/,
  );

  const full = parseConfig({
    argv: ['--download-ccf', '--fetch-wc', '--headed', '--slow-mo', '250', '--timeout=45000'],
    cwd: '/tmp/work',
    env: {
      CCF_VMT_EMAIL: 'admin@example.com',
      CCF_VMT_PASSWORD: 'secret',
      VITE_SUPABASE_URL: 'https://example.supabase.co',
      SUPABASE_SERVICE_ROLE_KEY: 'service-key',
    },
    envFilePaths: [],
  });
  assert.equal(full.downloadCcf, true);
  assert.equal(full.fetchWc, true);
  assert.equal(full.headed, true);
  assert.equal(full.slowMo, 250);
  assert.equal(full.timeoutMs, 45000);
  assert.equal(full.supabaseUrl, 'https://example.supabase.co');
});

test('wcFetcher maps Supabase user rows cleanly', () => {
  assert.equal(formatRoleValue(['Usher', 'Prayer Coach']), 'Usher, Prayer Coach');
  assert.equal(formatRoleValue('OIC'), 'OIC');
  assert.equal(formatRoleValue(null), '');

  const mapped = mapUserRowToWcRecord({
    member_id: 'WC-777',
    first_name: ' Test Jane ',
    last_name: ' Doe ',
    nickname: ' Test J ',
    email: ' jane@example.com ',
    phone: ' 09171234567 ',
    role: ['Usher', 'OIC'],
    is_active: true,
  });
  assert.deepEqual(mapped, {
    member_id: 'WC-777',
    first_name: 'Test Jane',
    last_name: 'Doe',
    nickname: 'Test J',
    email: 'jane@example.com',
    phone: '09171234567',
    role: 'Usher, OIC',
    is_active: 'true',
  });
});

test('downloadCcfExportFromPage drives Export dialog and saves downloaded CSV', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vmt-download-test-'));
  const events = [];

  try {
    const makeLocator = (label) => ({
      first() {
        return this;
      },
      async waitFor() {
        events.push(`waitFor:${label}`);
      },
      async click() {
        events.push(`click:${label}`);
      },
      getByRole(role, opts) {
        return makeLocator(`${label}>${role}:${opts.name}`);
      },
    });

    const mockPage = {
      async goto(url) {
        events.push(`goto:${url}`);
      },
      locator(sel) {
        return makeLocator(`locator:${sel}`);
      },
      getByRole(role, opts) {
        return makeLocator(`${role}:${opts.name}`);
      },
      async waitForEvent(name) {
        events.push(`waitForEvent:${name}`);
        return {
          suggestedFilename: () => 'rec_form_responses-2026-12-09.csv',
          async saveAs(destPath) {
            events.push(`saveAs:${path.basename(destPath)}`);
            fs.writeFileSync(destPath, 'Date,Form Response Code\n2026-12-09,CCF-1\n', 'utf-8');
          },
        };
      },
    };

    const outputPath = path.join(tmpDir, 'nested', 'ccf_vmt.csv');
    const result = await downloadCcfExportFromPage({
      page: mockPage,
      config: {
        vmtUrl: 'https://volunteer-management-admin.ccf.org.ph/',
        targetPath: '/recruitmentFormResponses',
        timeoutMs: 10000,
      },
      outputPath,
      logger: { info: () => {}, warn: () => {}, error: () => {} },
    });

    assert.equal(result.suggestedFilename, 'rec_form_responses-2026-12-09.csv');
    assert.ok(fs.existsSync(outputPath));
    assert.deepEqual(events, [
      'goto:https://volunteer-management-admin.ccf.org.ph/recruitmentFormResponses',
      'waitFor:locator:table tbody',
      'waitFor:button:Export',
      'click:button:Export',
      'waitFor:locator:[role="dialog"]',
      'waitFor:locator:[role="dialog"]>button:Export',
      'click:locator:[role="dialog"]>button:Export',
      'waitFor:button:Download Export',
      'waitForEvent:download',
      'click:button:Download Export',
      'saveAs:ccf_vmt.csv',
    ]);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('serializeCsv and writeCsvFile round-trip special characters cleanly', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vmt-csv-write-'));
  try {
    const dataset = {
      headers: ['member_id', 'first_name', 'role'],
      rows: [
        { member_id: 'WC-1', first_name: 'Test "Nick"', role: 'Usher, Prayer Coach' },
        { member_id: 'WC-2', first_name: 'Test Line\nBreak', role: 'OIC' },
      ],
    };

    const csvText = serializeCsv(dataset);
    assert.ok(csvText.includes('"Test ""Nick"""'));
    assert.ok(csvText.includes('"Usher, Prayer Coach"'));

    const filePath = path.join(tmpDir, 'nested', 'wc_vmt.csv');
    writeCsvFile(filePath, dataset);
    const readBack = readCsvFile(filePath);
    assert.deepEqual(readBack, dataset);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('resolveRunPaths snapshots automated runs into timestamped data folder while respecting explicit overrides', () => {
  const fixedDate = new Date(2026, 11, 9, 11, 30, 5); // 2026-12-09_11-30-05

  // Offline mode: no snapshot folder
  const offlineCfg = parseCliArgs([], '/tmp/work');
  const offlinePaths = resolveRunPaths(offlineCfg, fixedDate);
  assert.equal(offlinePaths.runDir, null);
  assert.equal(offlinePaths.wcPath, path.resolve('/tmp/work', 'wc_vmt.csv'));
  assert.equal(offlinePaths.ccfPath, path.resolve('/tmp/work', 'ccf_vmt.csv'));
  assert.equal(offlinePaths.outputPath, path.resolve('/tmp/work', 'wc_ccf_reconciliation.xlsx'));

  // Automated mode: all unspecified files go into <dataDir>/2026-12-09_11-30-05/
  const autoCfg = parseCliArgs(
    ['--download-ccf', '--fetch-wc', '--data-dir', '/tmp/snapshots'],
    '/tmp/work',
  );
  const autoPaths = resolveRunPaths(autoCfg, fixedDate);
  const expectedDir = path.resolve('/tmp/snapshots', '2026-12-09_11-30-05');
  assert.equal(autoPaths.runDir, expectedDir);
  assert.equal(autoPaths.wcPath, path.join(expectedDir, 'wc_vmt.csv'));
  assert.equal(autoPaths.ccfPath, path.join(expectedDir, 'ccf_vmt.csv'));
  assert.equal(autoPaths.outputPath, path.join(expectedDir, 'wc_ccf_reconciliation.xlsx'));

  // Explicit --output overrides snapshot output path while keeping CSVs in snapshot folder
  const overrideCfg = parseCliArgs(
    ['--download-ccf', '--fetch-wc', '--data-dir', '/tmp/snapshots', '-o', 'custom.xlsx'],
    '/tmp/work',
  );
  const overridePaths = resolveRunPaths(overrideCfg, fixedDate);
  assert.equal(overridePaths.ccfPath, path.join(expectedDir, 'ccf_vmt.csv'));
  assert.equal(overridePaths.wcPath, path.join(expectedDir, 'wc_vmt.csv'));
  assert.equal(overridePaths.outputPath, path.resolve('/tmp/work', 'custom.xlsx'));

  // --download-only is valid with --fetch-wc alone
  const fetchOnlyCfg = parseCliArgs(['--fetch-wc', '--download-only'], '/tmp/work');
  assert.equal(fetchOnlyCfg.downloadOnly, true);
  assert.equal(fetchOnlyCfg.fetchWc, true);

  // --dry-run requires --upload; --download-only cannot combine with --upload
  assert.throws(() => parseCliArgs(['--dry-run'], '/tmp/work'), /--dry-run requires --upload/);
  assert.throws(
    () => parseCliArgs(['--download-ccf', '--download-only', '--upload'], '/tmp/work'),
    /Cannot combine --download-only with --upload/,
  );
  assert.throws(
    () => parseConfig({ argv: ['--upload'], cwd: '/tmp/work', env: {}, envFilePaths: [] }),
    /SUPABASE_URL.*SUPABASE_SERVICE_ROLE_KEY/,
  );
});

test('buildUploadPlan merges non-empty CCF metadata, skips blanks/unchanged/incomplete, and preserves core columns', () => {
  assert.equal(formatIsoDateOnly(new Date('2025-03-15T08:00:00.000Z')), '2025-03-15');
  assert.equal(formatIsoDateOnly('2025-04-20'), '2025-04-20');
  assert.equal(formatIsoDateOnly(''), '');

  const existingUsers = [
    {
      id: 'uuid-1',
      member_id: 'WC-01',
      first_name: 'Test Alpha',
      last_name: 'Santos',
      nickname: 'Test A',
      email: 'alpha@example.com',
      phone: '09171111111',
      date_of_birth: '1990-01-01',
      role: 'Usher',
      category: 'Active',
      metadata: {
        first_sunday: '9AM',
        ccf_vmt_id: 'OLD-ID',
        city: 'Makati',
      },
    },
    {
      id: 'uuid-2',
      member_id: 'WC-02',
      first_name: 'Test Beta',
      last_name: 'Reyes',
      nickname: 'Test B',
      email: 'beta@example.com',
      phone: null,
      date_of_birth: null,
      role: 'OIC',
      category: 'Active',
      metadata: {
        ccf_vmt_id: 'CCF-SAME',
        ccf_vmt_date: '2025-03-15',
      },
    },
    {
      id: 'uuid-3',
      member_id: 'WC-03',
      first_name: 'Test Incomplete',
      last_name: 'Cruz',
      nickname: '',
      email: null,
      phone: null,
      date_of_birth: null,
      role: 'Usher',
      category: '',
      metadata: {},
    },
  ];

  const matchedUploadRows = [
    {
      // Legacy volunteerid key works too
      volunteerid: 'WC-01',
      ccf_vmt_id: 'CCF-NEW',
      ccf_vmt_date: new Date('2025-03-15T00:00:00.000Z'),
      dgroup_status: 'Member',
      dgroup_leader: 'Test Leader',
      dgroup_leader_contact: '',
      dgroup_leader_email: '',
      dgroup_since: 'Jan-23',
      civil_status: 'Single',
      occupation: 'Engineer',
      languages_spoken: 'English',
      city: '', // Blank must NOT overwrite existing Makati
    },
    {
      member_id: 'WC-02',
      ccf_vmt_id: 'CCF-SAME',
      ccf_vmt_date: new Date('2025-03-15T00:00:00.000Z'),
    },
    {
      member_id: 'WC-03',
      ccf_vmt_id: 'CCF-INC',
    },
    {
      member_id: 'WC-MISSING',
      ccf_vmt_id: 'CCF-404',
    },
  ];

  const plan = buildUploadPlan(matchedUploadRows, existingUsers);
  assert.equal(plan.rpcRows.length, 1);
  assert.equal(plan.unchanged.length, 1);
  assert.deepEqual(plan.notFoundInDb, ['WC-MISSING']);
  assert.equal(plan.skippedIncomplete.length, 1);
  assert.deepEqual(plan.skippedIncomplete[0].missingRequired, ['nickname', 'category']);

  const row = plan.rpcRows[0];
  assert.equal(row.operation, 'update');
  assert.equal(row.target_id, 'uuid-1');
  assert.equal(row.role, 'Usher');
  assert.equal(row.category, 'Active');
  assert.deepEqual(row.metadata, {
    ccf_vmt_id: 'CCF-NEW',
    ccf_vmt_date: '2025-03-15',
    dgroup_status: 'Member',
    dgroup_leader: 'Test Leader',
    dgroup_since: 'Jan-23',
    civil_status: 'Single',
    occupation: 'Engineer',
    languages_spoken: 'English',
  });
});

test('uploadMatchedRows calls apply_bulk_member_upsert RPC in live mode and skips RPC in dry-run', async () => {
  const rpcCalls = [];
  const existingUsers = [
    {
      id: 'uuid-10',
      member_id: 'WC-10',
      first_name: 'Test Upload',
      last_name: 'Member',
      nickname: 'Test U',
      email: 'upload@example.com',
      phone: '09171234567',
      date_of_birth: null,
      role: 'Usher',
      category: 'Active',
      metadata: {},
    },
  ];

  const mockSupabase = {
    from() {
      return {
        select() {
          return this;
        },
        order() {
          return this;
        },
        async range(from) {
          return { data: from === 0 ? existingUsers : [], error: null };
        },
      };
    },
    async rpc(fnName, args) {
      rpcCalls.push({ fnName, args });
      return {
        data: [{ inserted_count: 0, updated_count: args.p_rows.length }],
        error: null,
      };
    },
  };

  const silentLogger = { info: () => {}, warn: () => {}, error: () => {} };
  const matchedUploadRows = [{ member_id: 'WC-10', ccf_vmt_id: 'CCF-10', city: 'Pasig' }];

  const dryResult = await uploadMatchedRows({
    matchedUploadRows,
    dryRun: true,
    supabaseClient: mockSupabase,
    logger: silentLogger,
  });
  assert.equal(dryResult.dryRun, true);
  assert.equal(dryResult.wouldUpdateCount, 1);
  assert.equal(rpcCalls.length, 0);

  const liveResult = await uploadMatchedRows({
    matchedUploadRows,
    dryRun: false,
    supabaseClient: mockSupabase,
    logger: silentLogger,
  });
  assert.equal(liveResult.dryRun, false);
  assert.equal(liveResult.updatedCount, 1);
  assert.equal(rpcCalls.length, 1);
  assert.equal(rpcCalls[0].fnName, 'apply_bulk_member_upsert');
  assert.equal(rpcCalls[0].args.p_rows[0].target_id, 'uuid-10');
  assert.deepEqual(rpcCalls[0].args.p_rows[0].metadata, {
    ccf_vmt_id: 'CCF-10',
    city: 'Pasig',
  });
});

test('buildReportHtml and writeReportHtml generate self-contained report with escaped JSON and --no-report support', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vmt-report-test-'));
  try {
    const result = reconcileVmtData({
      wcHeaders: ['member_id', 'first_name', 'last_name', 'email', 'phone'],
      wcRows: [
        {
          member_id: 'WC-100',
          first_name: 'Test <Script>',
          last_name: 'Santos',
          email: 'alpha@example.com',
          phone: '09171112222',
        },
      ],
      ccfHeaders: CCF_HEADERS,
      ccfRows: [makeCcfRow()],
    });

    const payload = buildDataSyncReportPayload({
      result,
      uploadResult: {
        dryRun: true,
        updatedCount: 0,
        wouldUpdateCount: 1,
        unchangedCount: 0,
        notFoundInDbCount: 0,
        skippedIncompleteCount: 0,
        skippedDuplicateCount: 0,
        diffs: [
          {
            memberId: 'WC-100',
            name: 'Test <Script> Santos',
            changes: { ccf_vmt_id: { from: null, to: 'CCF-001' } },
          },
        ],
        notFoundInDb: [],
        skippedIncomplete: [],
      },
      paths: { outputPath: path.join(tmpDir, 'wc_ccf_reconciliation.xlsx') },
      config: { fuzzyThreshold: 0.9 },
      generatedAt: '2026-12-09T04:00:00.000Z',
    });

    assert.equal(payload.mode, 'upload_dry_run');
    const html = buildReportHtml(payload);
    assert.ok(html.includes('<!doctype html>'));
    assert.ok(html.includes('WC / CCF VMT Data Sync Report'));
    assert.ok(html.includes('\\u003cScript>'));
    assert.ok(!html.includes('</script>Santos'));

    const reportPath = path.join(tmpDir, 'report.html');
    writeReportHtml(reportPath, payload);
    assert.ok(fs.existsSync(reportPath));

    const noReportCfg = parseCliArgs(['--no-report'], '/tmp/work');
    const noReportPaths = resolveRunPaths(noReportCfg);
    assert.equal(noReportPaths.reportPath, null);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('parseConfig supports bot-user auth without SUPABASE_SERVICE_ROLE_KEY and validates partial bot credentials', () => {
  const botCfg = parseConfig({
    argv: ['--fetch-wc', '--upload'],
    cwd: '/tmp/work',
    env: {
      SUPABASE_URL: 'https://example.supabase.co',
      SUPABASE_ANON_KEY: 'anon-key',
      SUPABASE_SYNC_EMAIL: 'vmt-bot@example.com',
      SUPABASE_SYNC_PASSWORD: 'secret-password',
    },
    envFilePaths: [],
  });

  assert.equal(botCfg.supabaseUrl, 'https://example.supabase.co');
  assert.equal(botCfg.supabaseAnonKey, 'anon-key');
  assert.equal(botCfg.supabaseSyncEmail, 'vmt-bot@example.com');
  assert.equal(botCfg.supabaseSyncPassword, 'secret-password');
  assert.equal(botCfg.supabaseServiceRoleKey, undefined);

  assert.throws(
    () =>
      parseConfig({
        argv: ['--fetch-wc'],
        cwd: '/tmp/work',
        env: {
          SUPABASE_URL: 'https://example.supabase.co',
          SUPABASE_SYNC_EMAIL: 'vmt-bot@example.com',
        },
        envFilePaths: [],
      }),
    /SUPABASE_ANON_KEY.*SUPABASE_SYNC_PASSWORD/,
  );
});

test('createAuthenticatedSupabaseClient signs in with bot user, cleans up session, and supports service_role fallback', async () => {
  const silentLogger = { info() {}, warn() {}, error() {} };
  const calls = [];
  let signedOut = false;

  const mockCreateClient = (url, key) => {
    calls.push({ url, key });
    return {
      auth: {
        async signInWithPassword({ email, password }) {
          if (password === 'bad') {
            return { data: { session: null }, error: { message: 'Invalid login credentials' } };
          }
          return { data: { session: { access_token: `token-for-${email}` } }, error: null };
        },
        async signOut() {
          signedOut = true;
          return { error: null };
        },
      },
    };
  };

  const botSession = await createAuthenticatedSupabaseClient({
    supabaseUrl: 'https://example.supabase.co',
    supabaseAnonKey: 'anon-key',
    supabaseSyncEmail: 'vmt-bot@example.com',
    supabaseSyncPassword: 'good',
    createClientFn: mockCreateClient,
    logger: silentLogger,
  });

  assert.equal(botSession.authMode, 'bot_user');
  assert.deepEqual(calls[0], { url: 'https://example.supabase.co', key: 'anon-key' });
  await botSession.cleanup();
  assert.equal(signedOut, true);

  await assert.rejects(
    () =>
      createAuthenticatedSupabaseClient({
        supabaseUrl: 'https://example.supabase.co',
        supabaseAnonKey: 'anon-key',
        supabaseSyncEmail: 'vmt-bot@example.com',
        supabaseSyncPassword: 'bad',
        createClientFn: mockCreateClient,
        logger: silentLogger,
      }),
    /Supabase bot sign-in failed: Invalid login credentials/,
  );

  const serviceSession = await createAuthenticatedSupabaseClient({
    supabaseUrl: 'https://example.supabase.co',
    supabaseServiceRoleKey: 'service-role-key',
    createClientFn: mockCreateClient,
    logger: silentLogger,
  });

  assert.equal(serviceSession.authMode, 'service_role');
  assert.deepEqual(calls[calls.length - 1], {
    url: 'https://example.supabase.co',
    key: 'service-role-key',
  });
});
