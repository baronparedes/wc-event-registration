#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

import { HELP_TEXT, parseConfig } from './config.js';
import { createRunLogger, formatRunTimestamp } from './logger.js';
import { fetchMembersFromSupabase, filterMembers } from './members.js';
import { writeReportHtml } from './reportViewer.js';
import { executeVmtStatusSync } from './sync.js';
import { createVmtClient } from './vmtClient.js';

function formatSummary(summary) {
  const { counts } = summary;
  return `
=====================================================
  CCF VMT Status Sync Summary${summary.dryRun ? ' (DRY RUN)' : ''}
=====================================================
Ministry:                ${summary.ministryName}${summary.satellite ? ` (${summary.satellite})` : ''}
Total members matched:   ${counts.total}
Processed:               ${counts.processed}
Updated:                 ${counts.updated}
Would update (dry-run):  ${counts.wouldUpdate}
Already in sync:         ${counts.alreadyInSync}
Skipped (protected):     ${counts.skippedProtectedStatus}
Skipped (dirty form):    ${counts.skippedValidationError}
Skipped (no ID/email):   ${counts.skippedNoIdentifier}
Not found in CCF VMT:    ${counts.notFound}
Ambiguous matches:       ${counts.ambiguous}
Errors:                  ${counts.errors}
=====================================================`;
}

function writeReport(reportPath, summary, logger) {
  const resolved = path.resolve(reportPath);
  fs.mkdirSync(path.dirname(resolved), { recursive: true });
  fs.writeFileSync(resolved, `${JSON.stringify(summary, null, 2)}\n`, 'utf-8');
  logger.info(`[vmt-sync] Report saved to ${resolved}`);

  const htmlPath = writeReportHtml(resolved, summary);
  logger.info(`[vmt-sync] Report viewer saved to ${htmlPath}`);
}

async function main() {
  let config;
  try {
    config = parseConfig();
  } catch (error) {
    console.error(`[vmt-sync] Configuration error: ${error.message}`);
    process.exitCode = 1;
    return;
  }

  if (config.help) {
    console.log(HELP_TEXT);
    return;
  }

  const runDir = path.join(path.resolve(config.outputDir), formatRunTimestamp());
  const resolvedReportPath = config.noReport
    ? null
    : config.reportPath
      ? path.resolve(config.reportPath)
      : path.join(runDir, 'report.json');
  const resolvedArtifactsDir = config.artifactsDir
    ? path.resolve(config.artifactsDir)
    : path.join(runDir, 'screenshots');
  const resolvedLogPath = config.saveLogs ? path.join(runDir, 'run.log') : null;

  const runConfig = {
    ...config,
    runDir,
    reportPath: resolvedReportPath,
    artifactsDir: resolvedArtifactsDir,
    logPath: resolvedLogPath,
  };

  const logger = createRunLogger({ logFilePath: resolvedLogPath });

  logger.info(`
=====================================================
  CCF VMT Volunteer Status Sync
=====================================================
Portal URL:  ${runConfig.vmtUrl}
Ministry:    ${runConfig.ministryName}${runConfig.satellite ? ` (${runConfig.satellite})` : ''}
Mode:        ${runConfig.dryRun ? 'DRY RUN (no changes submitted)' : runConfig.manualSubmit ? 'MANUAL SUBMIT (pauses for you to click SUBMIT)' : 'APPLY (will submit status updates)'}
Browser:     ${runConfig.headed ? 'headed' : 'headless'}
Run folder:  ${runDir}
Save logs:   ${resolvedLogPath ? resolvedLogPath : 'disabled (pass --save-logs to enable)'}
=====================================================`);

  logger.info('[vmt-sync] Fetching members from Supabase...');
  const allMembers = await fetchMembersFromSupabase({
    supabaseUrl: runConfig.supabaseUrl,
    supabaseServiceRoleKey: runConfig.supabaseServiceRoleKey,
  });

  const { processable, skippedNoIdentifier } = filterMembers(allMembers, {
    member: runConfig.member,
    onlyActive: runConfig.onlyActive,
    onlyInactive: runConfig.onlyInactive,
    limit: runConfig.limit,
  });

  logger.info(
    `[vmt-sync] Loaded ${allMembers.length} users -> ${processable.length} to process` +
      (skippedNoIdentifier.length > 0
        ? `, ${skippedNoIdentifier.length} skipped (no ccf_vmt_id or email)`
        : ''),
  );

  if (processable.length === 0) {
    const emptySummary = await executeVmtStatusSync({
      members: [],
      skippedNoIdentifier,
      vmtClient: null,
      config: runConfig,
      logger,
    });
    logger.info(formatSummary(emptySummary));
    if (runConfig.reportPath) {
      writeReport(runConfig.reportPath, emptySummary, logger);
    }
    return;
  }

  const browser = await chromium.launch({
    headless: !runConfig.headed,
    slowMo: runConfig.slowMo,
  });

  try {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const page = await context.newPage();
    const vmtClient = createVmtClient({ page, config: runConfig, logger });

    const summary = await executeVmtStatusSync({
      members: processable,
      skippedNoIdentifier,
      vmtClient,
      config: runConfig,
      logger,
    });

    logger.info(formatSummary(summary));
    if (runConfig.reportPath) {
      writeReport(runConfig.reportPath, summary, logger);
    }

    if (summary.counts.errors > 0) {
      process.exitCode = 1;
    } else if (runConfig.failOnNotFound && summary.counts.notFound > 0) {
      process.exitCode = 1;
    }
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(`[vmt-sync] Fatal error: ${error instanceof Error ? error.stack : String(error)}`);
  process.exitCode = 1;
});
