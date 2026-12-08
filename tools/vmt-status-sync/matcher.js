export function normalizeText(value) {
  if (value === null || value === undefined) return '';
  return String(value).replace(/\s+/g, ' ').trim().toLowerCase();
}

function findMatchingMinistryEntry(row, { ministryName, satellite }) {
  const targetMinistry = normalizeText(ministryName);
  const targetSatellite = normalizeText(satellite);

  if (Array.isArray(row.ministryEntries) && row.ministryEntries.length > 0) {
    return (
      row.ministryEntries.find((entry) => {
        if (targetMinistry && normalizeText(entry.ministry) !== targetMinistry) {
          return false;
        }
        if (targetSatellite) {
          const entrySat = normalizeText(entry.satellite);
          if (entrySat && entrySat !== targetSatellite) {
            return false;
          }
        }
        return true;
      }) ?? null
    );
  }

  const rowMinistry = normalizeText(row.ministry);
  if (targetMinistry && rowMinistry !== targetMinistry) {
    return null;
  }

  if (targetSatellite) {
    const rowSatellite = normalizeText(row.satellite);
    if (rowSatellite && rowSatellite !== targetSatellite) {
      return null;
    }
  }

  return {
    ministry: row.ministry,
    satellite: row.satellite,
    status: row.status,
  };
}

function rowContainsExactCell(row, expectedNormalized) {
  if (!expectedNormalized) return false;
  if (normalizeText(row.ccfVmtId) === expectedNormalized) return true;
  if (Array.isArray(row.cells)) {
    return row.cells.some((cell) => normalizeText(cell) === expectedNormalized);
  }
  return false;
}

function rowMatchesVolunteerEmail(row, expectedNormalized) {
  if (!expectedNormalized || !row.email) return false;
  return normalizeText(row.email) === expectedNormalized;
}

function rowMatchesMemberName(row, member) {
  const rowFirst = normalizeText(row.firstName);
  const rowLast = normalizeText(row.lastName);
  const rowCombined = normalizeText(`${row.firstName ?? ''} ${row.lastName ?? ''}`);

  const memberFirst = normalizeText(member.firstName);
  const memberLast = normalizeText(member.lastName);
  const memberFull = normalizeText(member.fullName);

  if (memberFirst && memberLast && rowFirst === memberFirst && rowLast === memberLast) {
    return true;
  }
  if (memberFull && rowCombined && rowCombined === memberFull) {
    return true;
  }
  return false;
}

/**
 * Selects the exact table row for a member within the target ministry.
 *
 * @param {Array<object>} rows - Parsed visible table rows
 * @param {object} member - Normalized member record
 * @param {object} options
 * @param {string} options.ministryName
 * @param {string} [options.satellite]
 * @param {'ccf_vmt_id' | 'email'} options.searchMode
 */
export function selectMatchingRow(rows, member, { ministryName, satellite, searchMode }) {
  const ministryRows = [];
  for (const row of rows) {
    const entry = findMatchingMinistryEntry(row, { ministryName, satellite });
    if (entry) {
      ministryRows.push({
        ...row,
        ministry: entry.ministry,
        satellite: entry.satellite,
        status: entry.status,
      });
    }
  }

  if (ministryRows.length === 0) {
    return { match: null, reason: 'not_found', candidates: [] };
  }

  const targetVmtId = normalizeText(member.ccfVmtId);
  if (targetVmtId) {
    const vmtMatches = ministryRows.filter((row) => rowContainsExactCell(row, targetVmtId));
    if (vmtMatches.length === 1) {
      return { match: vmtMatches[0], matchedBy: 'ccf_vmt_id', candidates: vmtMatches };
    }
    if (vmtMatches.length > 1) {
      return { match: null, reason: 'ambiguous_match', candidates: vmtMatches };
    }
  }

  if (searchMode === 'email' && member.email) {
    const targetEmail = normalizeText(member.email);
    const exactEmailMatches = ministryRows.filter((row) =>
      rowMatchesVolunteerEmail(row, targetEmail),
    );

    if (exactEmailMatches.length === 1) {
      return {
        match: exactEmailMatches[0],
        matchedBy: 'email',
        candidates: exactEmailMatches,
      };
    }

    if (exactEmailMatches.length > 1) {
      const nameMatches = exactEmailMatches.filter((row) => rowMatchesMemberName(row, member));
      if (nameMatches.length === 1) {
        return { match: nameMatches[0], matchedBy: 'email_and_name', candidates: nameMatches };
      }
      return { match: null, reason: 'ambiguous_match', candidates: exactEmailMatches };
    }

    return { match: null, reason: 'not_found', candidates: [] };
  }

  return { match: null, reason: 'not_found', candidates: ministryRows };
}

/**
 * Determines whether a matched volunteer row needs a status update.
 *
 * @param {string} currentStatus - Current status text in CCF VMT
 * @param {'Active' | 'Inactive'} targetStatus - Desired status from our DB
 * @param {string[]} [skipStatuses] - Normalized lowercase statuses to protect from overwrite
 */
export function decideStatusAction(currentStatus, targetStatus, skipStatuses = []) {
  const normalizedCurrent = normalizeText(currentStatus);
  const normalizedTarget = normalizeText(targetStatus);

  if (normalizedCurrent && normalizedCurrent === normalizedTarget) {
    return 'already_in_sync';
  }

  const skipSet = new Set(skipStatuses.map(normalizeText).filter(Boolean));
  if (normalizedCurrent && skipSet.has(normalizedCurrent)) {
    return 'skipped_protected_status';
  }

  return 'update';
}
