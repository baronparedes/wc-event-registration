import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

import { createVmtClient } from '../vmt-status-sync/vmtClient.js';

const DEFAULT_EXPORT_WAIT_MS = 90000;

/**
 * Drive the `/recruitmentFormResponses` Export dialog on an authenticated page
 * and save the resulting CSV file to `outputPath`.
 */
export async function downloadCcfExportFromPage({ page, config, outputPath, logger = console }) {
  const timeout = config.timeoutMs;
  const exportWaitTimeout = Math.max(timeout, DEFAULT_EXPORT_WAIT_MS);
  const targetUrl = new URL(
    config.targetPath || '/recruitmentFormResponses',
    config.vmtUrl,
  ).toString();

  logger.info(`[vmt-data-sync] Navigating to ${targetUrl}`);
  await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout });
  await page.locator('table tbody').waitFor({ state: 'visible', timeout });

  const toolbarExportBtn = page.getByRole('button', { name: 'Export', exact: true }).first();
  await toolbarExportBtn.waitFor({ state: 'visible', timeout });
  await toolbarExportBtn.click();

  const dialog = page.locator('[role="dialog"]').first();
  await dialog.waitFor({ state: 'visible', timeout });

  logger.info('[vmt-data-sync] Triggering CCF VMT recruitment form responses export...');
  const dialogExportBtn = dialog.getByRole('button', { name: 'Export', exact: true }).first();
  await dialogExportBtn.waitFor({ state: 'visible', timeout });
  await dialogExportBtn.click();

  const downloadExportBtn = page.getByRole('button', { name: 'Download Export' }).first();
  await downloadExportBtn.waitFor({ state: 'visible', timeout: exportWaitTimeout });

  logger.info('[vmt-data-sync] Export ready. Downloading CSV...');
  const downloadPromise = page.waitForEvent('download', { timeout: exportWaitTimeout });
  await downloadExportBtn.click();
  const download = await downloadPromise;

  const resolvedOutput = path.resolve(outputPath);
  fs.mkdirSync(path.dirname(resolvedOutput), { recursive: true });
  await download.saveAs(resolvedOutput);

  const suggestedFilename = download.suggestedFilename();
  logger.info(`[vmt-data-sync] Saved CCF VMT CSV (${suggestedFilename}) to ${resolvedOutput}`);

  return {
    outputPath: resolvedOutput,
    suggestedFilename,
  };
}

/**
 * Launch Chromium, log in to CCF VMT Admin portal, and download the latest
 * recruitment form responses CSV export.
 */
export async function downloadCcfVmtCsv({ config, outputPath, logger = console }) {
  const browser = await chromium.launch({
    headless: !config.headed,
    slowMo: config.slowMo || 0,
  });

  try {
    const context = await browser.newContext({ acceptDownloads: true });
    const page = await context.newPage();

    const vmtClient = createVmtClient({ page, config, logger });
    await vmtClient.login();

    return await downloadCcfExportFromPage({
      page,
      config,
      outputPath,
      logger,
    });
  } finally {
    await browser.close();
  }
}
