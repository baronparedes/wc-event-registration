#!/usr/bin/env node
import fs from 'node:fs';

import { downloadCcfVmtCsv } from './ccfDownloader.js';
import { HELP_TEXT, parseConfig, resolveRunPaths } from './config.js';
import { readCsvFile, writeCsvFile } from './csv.js';
import { reconcileVmtData } from './reconcile.js';
import { buildDataSyncReportPayload, writeReportHtml } from './reportViewer.js';
import { createAuthenticatedSupabaseClient } from './supabaseClient.js';
import { uploadMatchedRows } from './uploader.js';
import { fetchWcMembersFromSupabase } from './wcFetcher.js';
import { writeReconciliationWorkbook } from './workbook.js';

function formatSummary(summary) {
  const lines = [
    '',
    '=====================================================',
    '  WC / CCF VMT Data Reconciliation Summary',
    '=====================================================',
  ];

  for (const { Metric, Count } of summary) {
    lines.push(`${Metric.padEnd(36)} ${Count}`);
  }

  lines.push('=====================================================');
  return lines.join('\n');
}

async function main() {
  let config;
  try {
    config = parseConfig();
  } catch (error) {
    console.error(`[vmt-data-sync] Configuration error: ${error.message}`);
    console.error('Run with --help for usage information.');
    process.exitCode = 1;
    return;
  }

  if (config.help) {
    console.log(HELP_TEXT);
    return;
  }

  const paths = resolveRunPaths(config);
  if (paths.runDir) {
    console.log(`[vmt-data-sync] Snapshot directory: ${paths.runDir}`);
  }

  let supabaseSession = null;
  try {
    if (config.downloadCcf) {
      await downloadCcfVmtCsv({
        config,
        outputPath: paths.ccfPath,
      });
    }

    if (config.fetchWc || config.upload) {
      supabaseSession = await createAuthenticatedSupabaseClient({
        supabaseUrl: config.supabaseUrl,
        supabaseAnonKey: config.supabaseAnonKey,
        supabaseSyncEmail: config.supabaseSyncEmail,
        supabaseSyncPassword: config.supabaseSyncPassword,
        supabaseServiceRoleKey: config.supabaseServiceRoleKey,
      });
    }

    let wcCsv = null;
    if (config.fetchWc) {
      wcCsv = await fetchWcMembersFromSupabase({
        supabaseClient: supabaseSession.client,
      });
      const savedWcPath = writeCsvFile(paths.wcPath, wcCsv);
      console.log(`[vmt-data-sync] Saved WC VMT CSV to ${savedWcPath}`);
    }

    if (config.downloadOnly) {
      return;
    }

    if (!fs.existsSync(paths.ccfPath)) {
      throw new Error(`CCF CSV file not found: ${paths.ccfPath}`);
    }

    if (!wcCsv) {
      if (!fs.existsSync(paths.wcPath)) {
        throw new Error(`WC CSV file not found: ${paths.wcPath}`);
      }
      wcCsv = readCsvFile(paths.wcPath);
    }

    const ccfCsv = readCsvFile(paths.ccfPath);

    const result = reconcileVmtData({
      wcHeaders: wcCsv.headers,
      wcRows: wcCsv.rows,
      ccfHeaders: ccfCsv.headers,
      ccfRows: ccfCsv.rows,
      fuzzyThreshold: config.fuzzyThreshold,
      wcLabel: config.fetchWc ? 'Supabase public.users' : config.wcFile,
      ccfLabel: config.ccfFile,
    });

    const writtenPath = await writeReconciliationWorkbook(result, paths.outputPath);
    console.log(formatSummary(result.summary));
    console.log(`\nWorkbook created: ${writtenPath}`);

    let uploadResult = null;
    if (config.upload) {
      uploadResult = await uploadMatchedRows({
        matchedUploadRows: result.matchedUploadRows,
        supabaseClient: supabaseSession.client,
        dryRun: config.dryRun,
      });
    }

    if (paths.reportPath) {
      const reportPayload = buildDataSyncReportPayload({
        result,
        uploadResult,
        paths: { ...paths, outputPath: writtenPath },
        config,
      });
      const writtenReport = writeReportHtml(paths.reportPath, reportPayload);
      console.log(`HTML report created: ${writtenReport}`);
    }
  } catch (error) {
    console.error(`[vmt-data-sync] Error: ${error.message}`);
    process.exitCode = 1;
  } finally {
    await supabaseSession?.cleanup();
  }
}

await main();
