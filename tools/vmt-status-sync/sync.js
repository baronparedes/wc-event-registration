import path from 'node:path';

import { decideStatusAction, selectMatchingRow } from './matcher.js';

function sanitizeFileSegment(value) {
  return String(value || 'unknown')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .slice(0, 64);
}

async function findMemberRow(vmtClient, member, config) {
  const attempts = [];
  if (member.ccfVmtId) {
    attempts.push({ mode: 'ccf_vmt_id', query: member.ccfVmtId });
  }
  if (member.email) {
    attempts.push({ mode: 'email', query: member.email });
  }

  let lastResult = { match: null, reason: 'not_found', candidates: [] };

  for (const attempt of attempts) {
    await vmtClient.searchTable(attempt.query);
    const rows = await vmtClient.readVisibleRows();
    const result = selectMatchingRow(rows, member, {
      ministryName: config.ministryName,
      satellite: config.satellite,
      searchMode: attempt.mode,
    });

    if (result.match) {
      return {
        ...result,
        searchMode: attempt.mode,
        searchQuery: attempt.query,
      };
    }

    lastResult = {
      ...result,
      searchMode: attempt.mode,
      searchQuery: attempt.query,
    };

    if (result.reason === 'ambiguous_match') {
      return lastResult;
    }
  }

  return lastResult;
}

export async function executeVmtStatusSync({
  members,
  skippedNoIdentifier = [],
  vmtClient,
  config,
  logger = console,
}) {
  const startedAt = new Date().toISOString();
  const items = [];

  for (const skipped of skippedNoIdentifier) {
    items.push({
      userId: skipped.id,
      fullName: skipped.fullName,
      ccfVmtId: skipped.ccfVmtId,
      email: skipped.email,
      targetStatus: skipped.targetStatus,
      outcome: 'skipped_no_identifier',
      message: 'Member has neither ccf_vmt_id nor email.',
    });
  }

  const counts = {
    total: members.length + skippedNoIdentifier.length,
    processed: members.length,
    updated: 0,
    wouldUpdate: 0,
    alreadyInSync: 0,
    skippedProtectedStatus: 0,
    skippedValidationError: 0,
    skippedNoIdentifier: skippedNoIdentifier.length,
    notFound: 0,
    ambiguous: 0,
    errors: 0,
  };

  if (members.length === 0) {
    return {
      startedAt,
      finishedAt: new Date().toISOString(),
      dryRun: config.dryRun,
      ministryName: config.ministryName,
      satellite: config.satellite,
      counts,
      items,
    };
  }

  await vmtClient.login();
  await vmtClient.openMinistryVolunteers();

  for (let i = 0; i < members.length; i += 1) {
    const member = members[i];
    const label = `${member.fullName || member.id} (${member.ccfVmtId || member.email})`;
    const progress = `[${i + 1}/${members.length}]`;

    try {
      const lookup = await findMemberRow(vmtClient, member, config);

      if (!lookup.match) {
        if (lookup.reason === 'ambiguous_match') {
          counts.ambiguous += 1;
          logger.warn(`${progress} AMBIGUOUS: ${label} (${lookup.candidates.length} rows matched)`);
          items.push({
            userId: member.id,
            fullName: member.fullName,
            ccfVmtId: member.ccfVmtId,
            email: member.email,
            targetStatus: member.targetStatus,
            outcome: 'ambiguous_match',
            searchMode: lookup.searchMode,
            message: `Multiple rows (${lookup.candidates.length}) matched search "${lookup.searchQuery}".`,
          });
        } else {
          counts.notFound += 1;
          logger.warn(`${progress} NOT FOUND: ${label}`);
          items.push({
            userId: member.id,
            fullName: member.fullName,
            ccfVmtId: member.ccfVmtId,
            email: member.email,
            targetStatus: member.targetStatus,
            outcome: 'not_found',
            searchMode: lookup.searchMode,
            message: `No matching "${config.ministryName}" row found in CCF VMT.`,
          });
        }
        continue;
      }

      const row = lookup.match;
      const tableAction = decideStatusAction(row.status, member.targetStatus, config.skipStatuses);

      if (tableAction === 'already_in_sync') {
        counts.alreadyInSync += 1;
        logger.info(`${progress} IN SYNC: ${label} -> ${row.status}`);
        items.push({
          userId: member.id,
          fullName: member.fullName,
          ccfVmtId: member.ccfVmtId,
          email: member.email,
          matchedBy: lookup.matchedBy,
          previousStatus: row.status,
          targetStatus: member.targetStatus,
          outcome: 'already_in_sync',
        });
        continue;
      }

      if (tableAction === 'skipped_protected_status') {
        counts.skippedProtectedStatus += 1;
        logger.info(
          `${progress} SKIPPED (protected status "${row.status}"): ${label} -> target ${member.targetStatus}`,
        );
        items.push({
          userId: member.id,
          fullName: member.fullName,
          ccfVmtId: member.ccfVmtId,
          email: member.email,
          matchedBy: lookup.matchedBy,
          previousStatus: row.status,
          targetStatus: member.targetStatus,
          outcome: 'skipped_protected_status',
        });
        continue;
      }

      if (config.dryRun) {
        counts.wouldUpdate += 1;
        logger.info(
          `${progress} DRY RUN (would update): ${label} (${row.status || 'unknown'} -> ${member.targetStatus})`,
        );
        items.push({
          userId: member.id,
          fullName: member.fullName,
          ccfVmtId: member.ccfVmtId,
          email: member.email,
          matchedBy: lookup.matchedBy,
          previousStatus: row.status,
          targetStatus: member.targetStatus,
          outcome: 'dry_run_would_update',
        });
        continue;
      }

      const updateResult = await vmtClient.updateRowStatus(row.index, member.targetStatus, {
        dryRun: config.dryRun,
        manualSubmit: config.manualSubmit,
      });

      if (updateResult.outcome === 'already_in_sync') {
        counts.alreadyInSync += 1;
        logger.info(`${progress} IN SYNC (modal): ${label} -> ${updateResult.previousStatus}`);
      } else if (updateResult.outcome === 'skipped_protected_status') {
        counts.skippedProtectedStatus += 1;
        logger.info(
          `${progress} SKIPPED (modal protected "${updateResult.previousStatus}"): ${label}`,
        );
      } else if (updateResult.outcome === 'skipped_validation_error') {
        counts.skippedValidationError += 1;
        const details = Array.isArray(updateResult.validationErrors)
          ? updateResult.validationErrors.join('; ')
          : 'Form validation failed';
        logger.warn(
          `${progress} SKIPPED (dirty form data): ${label} (${updateResult.previousStatus} -> ${member.targetStatus}) - ${details}`,
        );
      } else if (updateResult.outcome === 'dry_run_would_update') {
        counts.wouldUpdate += 1;
        logger.info(
          `${progress} DRY RUN (would update): ${label} (${updateResult.previousStatus} -> ${member.targetStatus})`,
        );
      } else {
        counts.updated += 1;
        logger.info(
          `${progress} UPDATED: ${label} (${updateResult.previousStatus} -> ${member.targetStatus})`,
        );
      }

      items.push({
        userId: member.id,
        fullName: member.fullName,
        ccfVmtId: member.ccfVmtId,
        email: member.email,
        matchedBy: lookup.matchedBy,
        previousStatus: updateResult.previousStatus,
        targetStatus: member.targetStatus,
        outcome: updateResult.outcome,
        ...(updateResult.validationErrors
          ? { validationErrors: updateResult.validationErrors }
          : {}),
      });
    } catch (error) {
      counts.errors += 1;
      const errorMessage = error instanceof Error ? error.message : String(error);
      logger.error(`${progress} ERROR: ${label} - ${errorMessage}`);

      let screenshotPath = null;
      if (config.artifactsDir && typeof vmtClient.captureScreenshot === 'function') {
        const filename = `error-${sanitizeFileSegment(member.ccfVmtId || member.email || member.id)}.png`;
        screenshotPath = await vmtClient.captureScreenshot(
          path.join(config.artifactsDir, filename),
        );
      }

      if (typeof vmtClient.closeModalIfOpen === 'function') {
        await vmtClient.closeModalIfOpen();
      }

      items.push({
        userId: member.id,
        fullName: member.fullName,
        ccfVmtId: member.ccfVmtId,
        email: member.email,
        targetStatus: member.targetStatus,
        outcome: 'error',
        message: errorMessage,
        screenshotPath,
      });
    }
  }

  return {
    startedAt,
    finishedAt: new Date().toISOString(),
    dryRun: config.dryRun,
    ministryName: config.ministryName,
    satellite: config.satellite,
    counts,
    items,
  };
}
