import {
  formatDgroupSince,
  getNameAliases,
  normalizeEmail,
  normalizePhone,
  parseDateValue,
  sequenceMatcherRatio,
  toSnakeCase,
} from './normalize.js';

export const DEFAULT_FUZZY_THRESHOLD = 0.9;

export const WC_COLUMN_MAPPING = {
  VolunteerID: 'member_id',
  Firstname: 'first_name',
  Surname: 'last_name',
};

export const REQUIRED_WC_COLUMNS = ['member_id', 'first_name', 'last_name'];

export const CCF_UPLOAD_COLUMNS = {
  ccf_vmt_id: 'Form Response Code',
  ccf_vmt_date: 'Date',
  dgroup_status: 'Dgroup Status',
  dgroup_leader: 'Dgroup Leader Name',
  dgroup_leader_contact: 'Dgroup Leader Contact Number',
  dgroup_leader_email: 'Dgroup Leader Email Address',
  civil_status: 'Civil Status',
  occupation: 'Profession/Occupation/Company',
  languages_spoken: 'Languages/Dialects Spoken',
  city: 'City of Residence',
};

const DGROUP_SINCE_MONTH_COL = 'Dgroup Member Since Month (with CURRENT DLeader)';
const DGROUP_SINCE_YEAR_COL = 'Dgroup Member Since Year (with CURRENT DLeader)';

export const REQUIRED_CCF_UPLOAD_COLUMNS = [
  ...Object.values(CCF_UPLOAD_COLUMNS),
  DGROUP_SINCE_MONTH_COL,
  DGROUP_SINCE_YEAR_COL,
];

function roundTo(value, decimals) {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/**
 * Reconcile parsed WC and CCF CSV datasets into all 13 workbook sheet payloads.
 */
export function reconcileVmtData({
  wcHeaders,
  wcRows,
  ccfHeaders,
  ccfRows,
  fuzzyThreshold = DEFAULT_FUZZY_THRESHOLD,
  wcLabel = 'wc_vmt.csv',
  ccfLabel = 'ccf_vmt.csv',
}) {
  const wcSnapshotHeaders = [...wcHeaders];
  const wcSnapshot = wcRows.map((row) => ({ ...row }));
  const ccfSnapshotHeaders = [...ccfHeaders];
  const ccfSnapshot = ccfRows.map((row) => ({ ...row }));

  // Rename legacy WC columns when target column is not already present
  const wcHeaderSet = new Set(wcHeaders);
  const appliedWcColumnMapping = {};
  for (const [source, target] of Object.entries(WC_COLUMN_MAPPING)) {
    if (!wcHeaderSet.has(target) && wcHeaderSet.has(source)) {
      appliedWcColumnMapping[source] = target;
    }
  }

  const normalizedWcHeaders = wcHeaders.map((col) => appliedWcColumnMapping[col] ?? col);
  const normalizedWcHeaderSet = new Set(normalizedWcHeaders);

  const missingWcColumns = REQUIRED_WC_COLUMNS.filter((col) => !normalizedWcHeaderSet.has(col));
  if (missingWcColumns.length > 0) {
    throw new Error(`${wcLabel} is missing required columns: ${missingWcColumns.join(', ')}`);
  }

  const ccfHeaderSet = new Set(ccfHeaders);
  const missingCcfUploadColumns = REQUIRED_CCF_UPLOAD_COLUMNS.filter(
    (col) => !ccfHeaderSet.has(col),
  );
  if (missingCcfUploadColumns.length > 0) {
    throw new Error(
      `${ccfLabel} is missing required upload columns: ${missingCcfUploadColumns.join(', ')}`,
    );
  }

  // Ensure email and phone exist on normalized WC headers
  const wcExportHeaders = [...normalizedWcHeaders];
  for (const optionalCol of ['email', 'phone']) {
    if (!normalizedWcHeaderSet.has(optionalCol)) {
      wcExportHeaders.push(optionalCol);
    }
  }

  // Build normalized WC records with match keys
  const wc = wcRows.map((rawRow) => {
    const row = {};
    for (const col of wcHeaders) {
      const targetCol = appliedWcColumnMapping[col] ?? col;
      row[targetCol] = rawRow[col] ?? '';
    }
    if (!('email' in row)) {
      row.email = '';
    }
    if (!('phone' in row)) {
      row.phone = '';
    }

    const emailKey = normalizeEmail(row.email);
    const phoneKey = normalizePhone(row.phone);
    const nameAliases = getNameAliases(row.first_name, row.nickname ?? '', row.last_name);

    return {
      data: row,
      emailKey,
      phoneKey,
      nameAliases,
    };
  });

  // Build normalized CCF records with match keys
  const ccf = ccfRows.map((rawRow, index) => {
    const emailKey = normalizeEmail(rawRow['Email Address'] ?? '');
    const phoneKey = normalizePhone(rawRow['Contact Number'] ?? '');
    const nameAliases = getNameAliases(
      rawRow['First Name'] ?? '',
      rawRow.Nickname ?? '',
      rawRow['Last Name'] ?? '',
    );

    return {
      index,
      data: rawRow,
      emailKey,
      phoneKey,
      nameAliases,
    };
  });

  // Lookup tables
  const emailLookup = new Map();
  const phoneLookup = new Map();
  const nameLookup = new Map();

  for (const ccfEntry of ccf) {
    if (ccfEntry.emailKey) {
      emailLookup.set(ccfEntry.emailKey, ccfEntry.index);
    }
    if (ccfEntry.phoneKey) {
      phoneLookup.set(ccfEntry.phoneKey, ccfEntry.index);
    }
    for (const [aliasKey, source] of ccfEntry.nameAliases.entries()) {
      if (!nameLookup.has(aliasKey)) {
        nameLookup.set(aliasKey, { index: ccfEntry.index, source });
      }
    }
  }

  function buildUploadRecord(wcRowData, ccfRowData) {
    const record = {};
    for (const sourceCol of wcSnapshotHeaders) {
      const mappedCol = appliedWcColumnMapping[sourceCol] ?? sourceCol;
      record[toSnakeCase(sourceCol)] = wcRowData[mappedCol];
    }
    for (const [outputCol, sourceCol] of Object.entries(CCF_UPLOAD_COLUMNS)) {
      record[outputCol] = ccfRowData[sourceCol];
    }
    record.ccf_vmt_date = parseDateValue(ccfRowData.Date);
    record.dgroup_since = formatDgroupSince(
      ccfRowData[DGROUP_SINCE_MONTH_COL],
      ccfRowData[DGROUP_SINCE_YEAR_COL],
    );
    return record;
  }

  // Output collections
  const emailMatches = [];
  const phoneMatches = [];
  const nameMatches = [];
  const possibleMatches = [];
  const notFound = [];
  const crosswalk = [];
  const matchedUploadRows = [];
  const matchedCcfIndices = new Set();

  // Matching engine
  for (const wcEntry of wc) {
    const wcRow = wcEntry.data;
    const wcFullName = `${wcRow.first_name} ${wcRow.last_name}`;

    // RULE 1: EMAIL
    if (wcEntry.emailKey && emailLookup.has(wcEntry.emailKey)) {
      const ccfIndex = emailLookup.get(wcEntry.emailKey);
      const ccfRow = ccf[ccfIndex].data;

      emailMatches.push({
        wc_member_id: wcRow.member_id,
        wc_name: wcFullName,
        ccf_name: `${ccfRow['First Name'] ?? ''} ${ccfRow['Last Name'] ?? ''}`,
        match_type: 'EMAIL',
        confidence: 100,
      });

      crosswalk.push({
        wc_member_id: wcRow.member_id,
        match_type: 'EMAIL',
        confidence: 100,
      });
      matchedUploadRows.push(buildUploadRecord(wcRow, ccfRow));
      matchedCcfIndices.add(ccfIndex);
      continue;
    }

    // RULE 2: PHONE
    if (wcEntry.phoneKey && phoneLookup.has(wcEntry.phoneKey)) {
      const ccfIndex = phoneLookup.get(wcEntry.phoneKey);
      const ccfRow = ccf[ccfIndex].data;

      phoneMatches.push({
        wc_member_id: wcRow.member_id,
        wc_name: wcFullName,
        ccf_name: `${ccfRow['First Name'] ?? ''} ${ccfRow['Last Name'] ?? ''}`,
        match_type: 'PHONE',
        confidence: 95,
      });

      crosswalk.push({
        wc_member_id: wcRow.member_id,
        match_type: 'PHONE',
        confidence: 95,
      });
      matchedUploadRows.push(buildUploadRecord(wcRow, ccfRow));
      matchedCcfIndices.add(ccfIndex);
      continue;
    }

    // RULE 3: EXACT NAME
    let matchingAlias = null;
    for (const [aliasKey, wcNameSource] of wcEntry.nameAliases.entries()) {
      if (nameLookup.has(aliasKey)) {
        matchingAlias = { wcNameSource, ccfMatch: nameLookup.get(aliasKey) };
        break;
      }
    }

    if (matchingAlias) {
      const { wcNameSource, ccfMatch } = matchingAlias;
      const ccfRow = ccf[ccfMatch.index].data;

      nameMatches.push({
        wc_member_id: wcRow.member_id,
        wc_name: wcFullName,
        ccf_name: `${ccfRow['First Name'] ?? ''} ${ccfRow['Last Name'] ?? ''}`,
        match_basis: `WC ${wcNameSource} + Last Name / CCF ${ccfMatch.source} + Last Name`,
        match_type: 'NAME',
        confidence: 80,
      });

      crosswalk.push({
        wc_member_id: wcRow.member_id,
        match_type: 'NAME',
        confidence: 80,
      });
      matchedUploadRows.push(buildUploadRecord(wcRow, ccfRow));
      matchedCcfIndices.add(ccfMatch.index);
      continue;
    }

    // RULE 4: FUZZY MATCH
    let bestScore = 0;
    let bestMatch = null;

    for (const ccfEntry of ccf) {
      let rowBest = 0;
      for (const wcAlias of wcEntry.nameAliases.keys()) {
        for (const ccfAlias of ccfEntry.nameAliases.keys()) {
          const score = sequenceMatcherRatio(wcAlias, ccfAlias);
          if (score > rowBest) {
            rowBest = score;
          }
        }
      }

      if (rowBest > bestScore) {
        bestScore = rowBest;
        bestMatch = ccfEntry.data;
      }
    }

    if (bestScore >= fuzzyThreshold && bestMatch) {
      possibleMatches.push({
        wc_member_id: wcRow.member_id,
        wc_name: wcFullName,
        possible_ccf_name: `${bestMatch['First Name'] ?? ''} ${bestMatch['Last Name'] ?? ''}`,
        score: roundTo(bestScore, 4),
      });
    } else {
      notFound.push({
        wc_member_id: wcRow.member_id,
        name: wcFullName,
        role: wcRow.role ?? '',
        first_name: wcRow.first_name,
        last_name: wcRow.last_name,
        email: wcRow.email,
        phone: wcRow.phone,
      });
    }
  }

  // Duplicate checks
  const emailCounts = new Map();
  const phoneCounts = new Map();
  for (const wcEntry of wc) {
    if (wcEntry.emailKey) {
      emailCounts.set(wcEntry.emailKey, (emailCounts.get(wcEntry.emailKey) ?? 0) + 1);
    }
    if (wcEntry.phoneKey) {
      phoneCounts.set(wcEntry.phoneKey, (phoneCounts.get(wcEntry.phoneKey) ?? 0) + 1);
    }
  }

  const duplicateHeaders = [...wcExportHeaders, 'email_key', 'phone_key'];

  const duplicateEmails = wc
    .filter((entry) => entry.emailKey && (emailCounts.get(entry.emailKey) ?? 0) > 1)
    .map((entry) => ({
      ...entry.data,
      email_key: entry.emailKey,
      phone_key: entry.phoneKey,
    }));

  const duplicatePhones = wc
    .filter((entry) => entry.phoneKey && (phoneCounts.get(entry.phoneKey) ?? 0) > 1)
    .map((entry) => ({
      ...entry.data,
      email_key: entry.emailKey,
      phone_key: entry.phoneKey,
    }));

  // Unmatched CCF records (snake_case column headers)
  const notInWcHeaders = ccfSnapshotHeaders.map((col) => toSnakeCase(col));
  const notInWc = ccfSnapshot
    .filter((_, index) => !matchedCcfIndices.has(index))
    .map((row) => {
      const mapped = {};
      for (let i = 0; i < ccfSnapshotHeaders.length; i += 1) {
        mapped[notInWcHeaders[i]] = row[ccfSnapshotHeaders[i]];
      }
      return mapped;
    });

  const summary = [
    { Metric: 'WC VMT records', Count: wcSnapshot.length },
    { Metric: 'CCF VMT records', Count: ccfSnapshot.length },
    { Metric: 'Email matches', Count: emailMatches.length },
    { Metric: 'Phone matches', Count: phoneMatches.length },
    { Metric: 'Exact name matches', Count: nameMatches.length },
    { Metric: 'Confirmed matched upload rows', Count: matchedUploadRows.length },
    { Metric: 'Possible fuzzy matches', Count: possibleMatches.length },
    { Metric: 'Not found in CCF', Count: notFound.length },
    { Metric: 'Not found in WC', Count: notInWc.length },
    { Metric: 'WC records with duplicate emails', Count: duplicateEmails.length },
    { Metric: 'WC records with duplicate phones', Count: duplicatePhones.length },
  ];

  const matchedUploadHeaders = [
    ...wcSnapshotHeaders.map((col) => toSnakeCase(col)),
    ...Object.keys(CCF_UPLOAD_COLUMNS),
    'dgroup_since',
  ];

  return {
    summary,
    emailMatches,
    phoneMatches,
    nameMatches,
    possibleMatches,
    notFound,
    duplicateEmails,
    duplicatePhones,
    crosswalk,
    matchedUploadRows,
    wcSnapshot,
    ccfSnapshot,
    notInWc,
    headers: {
      duplicateHeaders,
      matchedUploadHeaders,
      wcSnapshotHeaders,
      ccfSnapshotHeaders,
      notInWcHeaders,
    },
  };
}
