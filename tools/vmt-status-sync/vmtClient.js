import fs from 'node:fs';
import path from 'node:path';

import { decideStatusAction, normalizeText } from './matcher.js';

export function createVmtClient({ page, config, logger = console }) {
  const timeout = config.timeoutMs;
  page.setDefaultTimeout(timeout);

  const LOADER_SELECTOR =
    '[role="progressbar"], .mantine-LoadingOverlay-root, .mantine-Loader-root, .mantine-Skeleton-root';
  const TOAST_SELECTOR =
    '.mantine-Notification-root, .mantine-Notifications-root, .Toastify, [role="alert"], [role="status"]';

  async function waitForLoadersHidden() {
    await page
      .waitForFunction(
        ({ loaderSel, toastSel }) => {
          const els = Array.from(document.querySelectorAll(loaderSel));
          return els.every((el) => {
            if (el.closest(toastSel)) return true;
            const rect = el.getBoundingClientRect();
            return rect.width === 0 || rect.height === 0;
          });
        },
        { loaderSel: LOADER_SELECTOR, toastSel: TOAST_SELECTOR },
        { timeout },
      )
      .catch(() => {});
  }

  async function waitForTableReady() {
    await page.locator('table tbody').waitFor({ state: 'visible', timeout });
    await waitForLoadersHidden();
    // Wait until at least one real data row (with edit icon) or explicit empty state is rendered
    await page
      .waitForFunction(
        ({ loaderSel, toastSel }) => {
          const loaders = Array.from(document.querySelectorAll(loaderSel));
          const hasVisibleLoader = loaders.some((el) => {
            if (el.closest(toastSel)) return false;
            const rect = el.getBoundingClientRect();
            return rect.width > 0 && rect.height > 0;
          });
          if (hasVisibleLoader) return false;

          const tbody = document.querySelector('table tbody');
          if (!tbody) return false;
          if (tbody.querySelector('tr td button svg.tabler-icon-edit')) return true;

          const text = (tbody.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase();
          return text.includes('no records to display') || text.includes('no results found');
        },
        { loaderSel: LOADER_SELECTOR, toastSel: TOAST_SELECTOR },
        { timeout },
      )
      .catch(() => {});
    await page.waitForTimeout(200);
  }

  async function waitForTableSettle() {
    await page.waitForTimeout(100);
    await waitForLoadersHidden();
  }

  async function waitForSubmitOutcome(waitTimeout) {
    // Brief pause so client-side Mantine validation or submit network call can run
    await page.waitForTimeout(250);

    try {
      const handle = await page.waitForFunction(
        () => {
          const inputs = Array.from(
            document.querySelectorAll('input[placeholder="Select Ministry"]'),
          );
          const hasVisibleMinistryInput = inputs.some((el) => {
            const rect = el.getBoundingClientRect();
            return rect.width > 0 && rect.height > 0;
          });
          if (!hasVisibleMinistryInput) {
            return { closed: true, validationErrors: [] };
          }

          const errorEls = Array.from(
            document.querySelectorAll('.mantine-InputWrapper-error, .mantine-Select-error'),
          ).filter((el) => {
            const rect = el.getBoundingClientRect();
            return rect.width > 0 && rect.height > 0 && (el.textContent || '').trim().length > 0;
          });

          const invalidInputs = Array.from(
            document.querySelectorAll('[aria-invalid="true"]'),
          ).filter((el) => {
            const rect = el.getBoundingClientRect();
            return rect.width > 0 && rect.height > 0;
          });

          if (errorEls.length > 0 || invalidInputs.length > 0) {
            const messages = errorEls.map((el) =>
              (el.textContent || '').replace(/\s+/g, ' ').trim(),
            );
            const invalidFields = invalidInputs.map((el) => {
              const placeholder = el.getAttribute('placeholder') || el.getAttribute('name') || '';
              return placeholder ? `Invalid field: ${placeholder}` : 'Invalid form field';
            });
            const combined = Array.from(new Set(messages.length > 0 ? messages : invalidFields));
            return { closed: false, validationErrors: combined };
          }

          return false;
        },
        undefined,
        { timeout: waitTimeout },
      );

      return await handle.jsonValue();
    } catch {
      return { closed: false, validationErrors: ['Modal remained open after clicking SUBMIT'] };
    }
  }

  async function waitForSearchResults(query) {
    const normalizedQuery = normalizeText(query);
    const searchWaitTimeout = Math.min(timeout, 15000);

    // Give Mantine React Table debounce time to trigger filtering / network fetch
    await page.waitForTimeout(250);

    await page
      .waitForFunction(
        ({ q, loaderSel, toastSel }) => {
          const loaders = Array.from(document.querySelectorAll(loaderSel));
          const hasVisibleLoader = loaders.some((el) => {
            if (el.closest(toastSel)) return false;
            const rect = el.getBoundingClientRect();
            return rect.width > 0 && rect.height > 0;
          });
          if (hasVisibleLoader) return false;

          const tbody = document.querySelector('table tbody');
          if (!tbody) return false;

          const marks = Array.from(tbody.querySelectorAll('mark'));
          if (marks.some((m) => (m.textContent || '').trim().toLowerCase().includes(q))) {
            return true;
          }

          const text = (tbody.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase();
          if (text.includes('no records to display') || text.includes('no results found')) {
            return true;
          }

          // Check visible data rows for exact match
          const hasDataRows = Boolean(tbody.querySelector('tr td button svg.tabler-icon-edit'));
          if (hasDataRows && text.includes(q)) {
            return true;
          }

          return false;
        },
        { q: normalizedQuery, loaderSel: LOADER_SELECTOR, toastSel: TOAST_SELECTOR },
        { timeout: searchWaitTimeout },
      )
      .catch(() => {});

    await waitForLoadersHidden();
    await page.waitForTimeout(100);
  }

  async function login() {
    logger.info(`[vmt] Navigating to ${config.vmtUrl}`);
    await page.goto(config.vmtUrl, { waitUntil: 'domcontentloaded', timeout });

    const ministryBtn = page.getByRole('button', { name: 'Ministry Volunteers' });
    const emailInput = page.getByRole('textbox', { name: 'Email' });

    // Wait for either the login form or an already-authenticated dashboard
    await Promise.race([
      emailInput.waitFor({ state: 'visible', timeout }),
      ministryBtn.waitFor({ state: 'visible', timeout }),
    ]);

    if (await ministryBtn.isVisible().catch(() => false)) {
      logger.info('[vmt] Already authenticated.');
      return;
    }

    await emailInput.fill(config.vmtEmail);
    await page.getByRole('textbox', { name: 'Password' }).fill(config.vmtPassword);
    await page.getByRole('button', { name: 'Login' }).click();

    await ministryBtn.waitFor({ state: 'visible', timeout });
    logger.info('[vmt] Logged in successfully.');
  }

  async function openMinistryVolunteers() {
    const targetUrl = new URL(
      config.targetPath || '/recruitmentFormResponses',
      config.vmtUrl,
    ).toString();
    logger.info(`[vmt] Navigating to ${targetUrl}`);
    await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout });
    await waitForTableReady();

    const searchInput = page.getByRole('textbox', { name: 'Search' });
    if (!(await searchInput.isVisible().catch(() => false))) {
      const toggleBtn = page.getByRole('button', { name: 'Show/Hide search' });
      await toggleBtn.waitFor({ state: 'visible', timeout });
      await toggleBtn.click();
      await searchInput.waitFor({ state: 'visible', timeout });
    }
    logger.info(`[vmt] Opened ${targetUrl} with search enabled.`);
  }

  async function clearSearch() {
    const clearBtn = page.getByRole('button', { name: 'Clear search' });
    if (await clearBtn.isVisible().catch(() => false)) {
      await clearBtn.click();
    } else {
      const searchInput = page.getByRole('textbox', { name: 'Search' });
      if (await searchInput.isVisible().catch(() => false)) {
        await searchInput.fill('');
      }
    }
    await waitForTableSettle();
  }

  async function searchTable(query) {
    const searchInput = page.getByRole('textbox', { name: 'Search' });
    if (!(await searchInput.isVisible().catch(() => false))) {
      await page.getByRole('button', { name: 'Show/Hide search' }).click();
      await searchInput.waitFor({ state: 'visible', timeout });
    }

    const clearBtn = page.getByRole('button', { name: 'Clear search' });
    if (await clearBtn.isVisible().catch(() => false)) {
      await clearBtn.click();
      await waitForTableSettle();
    }

    await searchInput.fill(query);
    await waitForSearchResults(query);
  }

  async function readVisibleRows() {
    return page.evaluate(() => {
      const table = document.querySelector('table');
      if (!table) return [];

      const headers = Array.from(table.querySelectorAll('thead th')).map((th) =>
        (th.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase(),
      );

      const findHeaderIndex = (patterns, fallbackIndex) => {
        const idx = headers.findIndex((header) => patterns.some((p) => header.includes(p)));
        return idx >= 0 ? idx : fallbackIndex;
      };

      const findExactEmailIndex = () => {
        const excluded = [
          'leader',
          'dleader',
          'dgroup',
          'parent',
          'guardian',
          'spouse',
          'emergency',
        ];
        const idx = headers.findIndex(
          (header) => header.includes('email') && !excluded.some((word) => header.includes(word)),
        );
        return idx >= 0 ? idx : -1;
      };

      const firstNameIdx = findHeaderIndex(['first name', 'firstname'], 8);
      const lastNameIdx = findHeaderIndex(['last name', 'lastname'], 9);
      const emailIdx = findExactEmailIndex();
      const vmtIdIdx = findHeaderIndex(['vmt id', 'volunteer id', 'ccf vmt', 'id'], 2);
      const satelliteIdx = findHeaderIndex(['satellite'], 7);
      const ministryIdx = findHeaderIndex(['ministry'], 8);
      const statusIdx = findHeaderIndex(['status'], 10);

      const trs = Array.from(table.querySelectorAll('tbody tr'));
      const results = [];

      trs.forEach((tr, index) => {
        const tds = Array.from(tr.querySelectorAll('td'));
        if (tds.length < 5) return;

        const cells = tds.map((td) => (td.textContent || '').replace(/\s+/g, ' ').trim());
        const joined = cells.join(' ').toLowerCase();
        if (joined.includes('no records to display') || joined.includes('no results found')) {
          return;
        }

        const firstTd = tds[0];
        const hasEditButton = Boolean(
          firstTd && firstTd.querySelector('button svg.tabler-icon-edit'),
        );
        if (!hasEditButton) return;

        // Parse "/recruitmentFormResponses" combined "<Ministry> [<Satellite>]" + adjacent status pill pairs
        const ministryEntries = [];
        for (let c = 0; c < cells.length - 1; c += 1) {
          const match = cells[c].match(/^(.+?)\s*\[([^\]]+)\]$/);
          if (!match) continue;
          const ministry = match[1].trim();
          const satellite = match[2].trim();
          if (ministry === '---' && satellite === '---') continue;
          ministryEntries.push({
            ministry,
            satellite,
            status: cells[c + 1] || '',
          });
        }

        const resolvedEmail =
          emailIdx >= 0
            ? cells[emailIdx] || ''
            : cells.length > 13 && cells[13].includes('@')
              ? cells[13]
              : '';

        results.push({
          index,
          cells,
          internalId: cells[2] || '',
          firstName: cells[firstNameIdx] || '',
          lastName: cells[lastNameIdx] || '',
          email: resolvedEmail,
          ccfVmtId: cells[vmtIdIdx] || cells[2] || '',
          satellite: cells[satelliteIdx] || '',
          ministry: cells[ministryIdx] || '',
          status: cells[statusIdx] || '',
          ministryEntries,
        });
      });

      return results;
    });
  }

  async function closeModalIfOpen() {
    const closeBtn = page
      .locator('button.mantine-Modal-close, button[aria-label="Close"], .mantine-CloseButton-root')
      .first();
    if (await closeBtn.isVisible().catch(() => false)) {
      await closeBtn.click().catch(() => {});
      await page.waitForTimeout(250);
      return;
    }

    const submitBtn = page.getByRole('button', { name: 'SUBMIT' });
    if (await submitBtn.isVisible().catch(() => false)) {
      await page.keyboard.press('Escape').catch(() => {});
      await page.waitForTimeout(250);
    }
  }

  async function findTargetMinistryCard() {
    const ministryInputs = page.locator('input[placeholder="Select Ministry"]');
    const count = await ministryInputs.count();
    const targetMinistry = normalizeText(config.ministryName);
    const targetSatellite = normalizeText(config.satellite);

    for (let i = 0; i < count; i += 1) {
      const ministryInput = ministryInputs.nth(i);
      const ministryVal = normalizeText(await ministryInput.inputValue());
      if (ministryVal !== targetMinistry) continue;

      const card = ministryInput.locator(
        'xpath=ancestor::div[.//input[@placeholder="Select Status"]][1]',
      );

      if (targetSatellite) {
        const satInput = card.locator('input[placeholder="Select Satellite"]').first();
        if ((await satInput.count()) > 0) {
          const satVal = normalizeText(await satInput.inputValue());
          if (satVal && satVal !== targetSatellite) continue;
        }
      }

      return card;
    }

    return null;
  }

  async function updateRowStatus(
    rowIndex,
    targetStatus,
    { dryRun = false, manualSubmit = false } = {},
  ) {
    const row = page.locator('table tbody tr').nth(rowIndex);
    const editBtn = row.locator('td').first().locator('button:has(svg.tabler-icon-edit)').first();
    await editBtn.waitFor({ state: 'visible', timeout });
    await editBtn.click();

    const submitBtn = page.getByRole('button', { name: 'SUBMIT' });
    await page
      .locator('input[placeholder="Select Ministry"]')
      .first()
      .waitFor({ state: 'visible', timeout });
    await submitBtn.waitFor({ state: 'visible', timeout });

    const card = await findTargetMinistryCard();
    if (!card) {
      await closeModalIfOpen();
      throw new Error(
        `Could not find ministry block for "${config.ministryName}"${config.satellite ? ` (${config.satellite})` : ''} inside edit modal.`,
      );
    }

    const statusInput = card.locator('input[placeholder="Select Status"]').first();
    await statusInput.scrollIntoViewIfNeeded().catch(() => {});
    await statusInput.waitFor({ state: 'visible', timeout });
    const currentModalStatus = (await statusInput.inputValue()).trim();

    const action = decideStatusAction(currentModalStatus, targetStatus, config.skipStatuses);
    if (action === 'already_in_sync') {
      await closeModalIfOpen();
      return {
        outcome: 'already_in_sync',
        previousStatus: currentModalStatus,
        targetStatus,
      };
    }

    if (action === 'skipped_protected_status') {
      await closeModalIfOpen();
      return {
        outcome: 'skipped_protected_status',
        previousStatus: currentModalStatus,
        targetStatus,
      };
    }

    if (dryRun) {
      await closeModalIfOpen();
      return {
        outcome: 'dry_run_would_update',
        previousStatus: currentModalStatus,
        targetStatus,
      };
    }

    await statusInput.click();
    const option = page
      .locator('[role="option"], .mantine-Select-item')
      .filter({ hasText: new RegExp(`^\\s*${targetStatus}\\s*$`, 'i') })
      .first();
    await option.waitFor({ state: 'visible', timeout: 5000 });
    await option.click();

    const updatedValue = (await statusInput.inputValue()).trim();
    if (normalizeText(updatedValue) !== normalizeText(targetStatus)) {
      await closeModalIfOpen();
      throw new Error(
        `Failed to select status "${targetStatus}" (input value remained "${updatedValue}").`,
      );
    }

    await submitBtn.scrollIntoViewIfNeeded().catch(() => {});

    if (manualSubmit) {
      logger.info(
        `[vmt] MANUAL SUBMIT: "${currentModalStatus}" -> "${targetStatus}" selected for ${config.ministryName}. Verify in browser and click SUBMIT (or close modal to skip)...`,
      );
      await page
        .waitForFunction(
          () => {
            const inputs = Array.from(
              document.querySelectorAll('input[placeholder="Select Ministry"]'),
            );
            return !inputs.some((el) => {
              const rect = el.getBoundingClientRect();
              return rect.width > 0 && rect.height > 0;
            });
          },
          undefined,
          { timeout: 0 },
        )
        .catch(() => {});
      await waitForTableSettle();

      return {
        outcome: 'updated',
        previousStatus: currentModalStatus,
        targetStatus,
        manualSubmit: true,
      };
    }

    await submitBtn.click();
    const submitOutcome = await waitForSubmitOutcome(Math.min(timeout, 10000));

    if (!submitOutcome.closed) {
      await closeModalIfOpen();
      await waitForTableSettle();
      return {
        outcome: 'skipped_validation_error',
        previousStatus: currentModalStatus,
        targetStatus,
        validationErrors: submitOutcome.validationErrors,
      };
    }

    await waitForTableSettle();

    return {
      outcome: 'updated',
      previousStatus: currentModalStatus,
      targetStatus,
    };
  }

  async function captureScreenshot(filePath) {
    try {
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      await page.screenshot({ path: filePath, fullPage: true });
      return filePath;
    } catch {
      return null;
    }
  }

  return {
    login,
    openMinistryVolunteers,
    clearSearch,
    searchTable,
    readVisibleRows,
    updateRowStatus,
    closeModalIfOpen,
    captureScreenshot,
  };
}
