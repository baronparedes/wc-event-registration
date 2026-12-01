import { VALIDATION_PATTERNS } from '@/config/constants';

import {
  CORE_FIELDS,
  canonicalizeMetadataHeaderKey,
  normalizeDateOfBirth,
  normalizeLookupHeaderKey,
  normalizeMetadataHeaderKey,
  normalizeStartDate,
  normalizeText,
  resolveCoreField,
  toMetadataValue,
} from './normalizers';
import type {
  BuildMemberCsvPreparedRowsResult,
  MemberCsvPreparedRowInput,
  ParseMemberCsvResult,
} from './types';

function parseCsvTextToRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  for (let index = 0; index < csvText.length; index += 1) {
    const char = csvText[index];
    const nextChar = csvText[index + 1];

    if (char === '"') {
      if (inQuotes && nextChar === '"') {
        currentCell += '"';
        index += 1;
        continue;
      }

      inQuotes = !inQuotes;
      continue;
    }

    if (char === ',' && !inQuotes) {
      currentRow.push(currentCell.trim());
      currentCell = '';
      continue;
    }

    if ((char === '\n' || char === '\r') && !inQuotes) {
      if (char === '\r' && nextChar === '\n') {
        index += 1;
      }

      currentRow.push(currentCell.trim());
      currentCell = '';

      if (currentRow.some((cell) => cell.length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      continue;
    }

    currentCell += char;
  }

  if (inQuotes) {
    throw new Error('Unterminated quoted value in CSV.');
  }

  currentRow.push(currentCell.trim());
  if (currentRow.some((cell) => cell.length > 0)) {
    rows.push(currentRow);
  }

  return rows;
}

export function parseMemberCsvText(csvText: string): ParseMemberCsvResult {
  const normalized = csvText.trim();
  if (!normalized) {
    return { success: false, error: 'CSV file is empty.' };
  }

  let parsedRows: string[][];
  try {
    parsedRows = parseCsvTextToRows(normalized);
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to parse CSV file.',
    };
  }

  if (parsedRows.length < 2) {
    return {
      success: false,
      error: 'CSV must include one header row and at least one data row.',
    };
  }

  const headers = parsedRows[0];
  const normalizedHeaders = headers.map((header) =>
    canonicalizeMetadataHeaderKey(normalizeMetadataHeaderKey(header)),
  );
  const duplicateHeaders = normalizedHeaders.filter(
    (header, index) => header.length > 0 && normalizedHeaders.indexOf(header) !== index,
  );

  if (duplicateHeaders.length > 0) {
    return {
      success: false,
      error: `CSV has duplicate header(s): ${Array.from(new Set(duplicateHeaders)).join(', ')}.`,
    };
  }

  const rows: Record<string, string>[] = [];
  for (let index = 1; index < parsedRows.length; index += 1) {
    const cells = parsedRows[index];
    if (cells.length !== headers.length) {
      return {
        success: false,
        error: `Row ${index + 1} has ${cells.length} column(s); expected ${headers.length}.`,
      };
    }

    const row = headers.reduce<Record<string, string>>((acc, header, headerIndex) => {
      acc[header] = cells[headerIndex] ?? '';
      return acc;
    }, {});
    rows.push(row);
  }

  return { success: true, data: { headers, rows } };
}

export function buildMemberCsvPreparedRows(
  csvRows: Record<string, string>[],
): BuildMemberCsvPreparedRowsResult {
  const rows: MemberCsvPreparedRowInput[] = [];
  const errors: string[] = [];

  for (let index = 0; index < csvRows.length; index += 1) {
    const csvRow = csvRows[index];
    const rowNumber = index + 2;

    const prepared: Omit<MemberCsvPreparedRowInput, 'row_number'> = {
      member_id: '',
      first_name: '',
      last_name: '',
      nickname: '',
      email: null,
      phone: null,
      date_of_birth: null,
      role: '',
      category: '',
      metadata: {},
    };

    for (const [header, rawValue] of Object.entries(csvRow)) {
      const coreField = resolveCoreField(header);
      const normalized = normalizeText(rawValue);

      if (coreField) {
        if (coreField === 'email' || coreField === 'phone') {
          prepared[coreField] = normalized.length > 0 ? normalized : null;
        } else if (coreField === 'date_of_birth') {
          const iso = normalizeDateOfBirth(normalized);
          prepared.date_of_birth = iso.length > 0 ? iso : null;
        } else {
          prepared[coreField] = normalized;
        }
        continue;
      }

      if (normalizeLookupHeaderKey(header) === 'lastactivity') {
        continue;
      }

      const metadataKey = canonicalizeMetadataHeaderKey(normalizeMetadataHeaderKey(header));
      if (!metadataKey || CORE_FIELDS.has(metadataKey)) {
        continue;
      }

      if (metadataKey === 'start_date') {
        const normalizedDate = normalizeStartDate(rawValue);
        if (normalizedDate !== null) {
          prepared.metadata.start_date = normalizedDate;
        }
        continue;
      }

      const metadataValue = toMetadataValue(rawValue);
      if (metadataValue !== null) {
        prepared.metadata[metadataKey] = metadataValue;
      }
    }

    if (!prepared.member_id) {
      errors.push(`Row ${rowNumber}: RFID/Member ID is required.`);
    }
    if (!prepared.first_name) {
      errors.push(`Row ${rowNumber}: Firstname is required.`);
    }
    if (!prepared.last_name) {
      errors.push(`Row ${rowNumber}: Surname is required.`);
    }
    if (!prepared.nickname) {
      errors.push(`Row ${rowNumber}: Nickname is required.`);
    }
    if (!prepared.role) {
      errors.push(`Row ${rowNumber}: Role is required.`);
    }
    if (!prepared.category) {
      errors.push(`Row ${rowNumber}: Category is required.`);
    }

    if (prepared.email && !VALIDATION_PATTERNS.email.test(prepared.email)) {
      errors.push(`Row ${rowNumber}: Email is invalid.`);
    }

    if (prepared.date_of_birth && !VALIDATION_PATTERNS.dateYyyyMmDd.test(prepared.date_of_birth)) {
      errors.push(`Row ${rowNumber}: Date of birth must use YYYY-MM-DD format.`);
    }

    rows.push({ row_number: rowNumber, ...prepared });
  }

  return { rows, errors };
}
