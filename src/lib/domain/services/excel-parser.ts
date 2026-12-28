import type { CellValue } from 'read-excel-file/universal-single-thread';

import { type ParseServiceAttendanceCsvResult, normalizeHeaderKey } from './csv-parser';

export interface ServiceAttendanceSheetConfig {
  name: string;
  isWalkIn?: boolean;
}

export interface ServiceAttendanceXlsxConfig {
  sheets?: ServiceAttendanceSheetConfig[];
}

function formatExcelTimeFraction(fraction: number): string {
  const totalSeconds = Math.round(fraction * 24 * 60 * 60) % (24 * 60 * 60);
  const hours = String(Math.floor(totalSeconds / 3600)).padStart(2, '0');
  const minutes = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, '0');
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  return `${hours}:${minutes}:${seconds}`;
}

function formatCellValue(value: CellValue | null | undefined, columnKey?: string): string {
  if (columnKey === 'Time') {
    if (value instanceof Date) {
      const hours = String(value.getUTCHours()).padStart(2, '0');
      const minutes = String(value.getUTCMinutes()).padStart(2, '0');
      const seconds = String(value.getUTCSeconds()).padStart(2, '0');
      return `${hours}:${minutes}:${seconds}`;
    }
    if (typeof value === 'number' && Number.isFinite(value) && value >= 0 && value < 1) {
      return formatExcelTimeFraction(value);
    }
  }

  if (value instanceof Date) {
    const y = value.getUTCFullYear();
    const m = String(value.getUTCMonth() + 1).padStart(2, '0');
    const d = String(value.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return String(value ?? '').trim();
}

export async function parseServiceAttendanceXlsx(
  file: File,
  config?: ServiceAttendanceXlsxConfig,
): Promise<ParseServiceAttendanceCsvResult> {
  try {
    // Use the single-thread export so fflate runs synchronously without spawning
    // `blob:` Web Workers, which are blocked by production CSP headers.
    const { default: readXlsxFile } = await import('read-excel-file/universal-single-thread');
    const sheets = await readXlsxFile(file);

    if (sheets.length === 0) {
      return { success: false, error: 'XLSX file is empty.' };
    }

    const configuredSheets: ServiceAttendanceSheetConfig[] =
      config?.sheets && config.sheets.length > 0
        ? config.sheets
        : [
            { name: 'Comm_Attend', isWalkIn: false },
            { name: 'OIC_Attend', isWalkIn: false },
            { name: 'Walkin_Attend', isWalkIn: true },
          ];

    const allDataRows: Record<string, string>[] = [];
    let headers: string[] = [];

    for (const { sheet: sheetName, data: sheetRows } of sheets) {
      const sheetNameLower = sheetName.trim().toLowerCase();

      const matchedConfig = configuredSheets.find((s) => {
        const configuredName = s.name.trim().toLowerCase();
        if (!configuredName) return false;
        if (configuredName === sheetNameLower) return true;
        const clean = (str: string) => str.replace(/[\s_-]+/g, '');
        return clean(configuredName) === clean(sheetNameLower);
      });

      // If sheet doesn't match any configured sheet, skip it
      if (!matchedConfig) {
        continue;
      }

      if (sheetRows.length < 2) continue;

      const sheetHeaders = sheetRows[0].map((cell) => normalizeHeaderKey(formatCellValue(cell)));
      const nonEmptyHeaders = sheetHeaders.filter((h) => h.length > 0);

      if (nonEmptyHeaders.length === 0) continue;

      if (headers.length === 0) {
        // Extract headers from the first non-empty matching sheet
        headers = nonEmptyHeaders;
      }

      for (let rowIndex = 1; rowIndex < sheetRows.length; rowIndex++) {
        const rawRow = sheetRows[rowIndex];
        const hasAnyValue = rawRow.some((cell) => formatCellValue(cell).length > 0);
        if (!hasAnyValue) continue;

        const rowData: Record<string, string> = {};

        for (let colIndex = 0; colIndex < sheetHeaders.length; colIndex++) {
          const normalizedKey = sheetHeaders[colIndex];
          if (!normalizedKey) continue;
          rowData[normalizedKey] = formatCellValue(rawRow[colIndex], normalizedKey);
        }

        // If the current sheet is marked as walkin, set Walkin = '1'
        if (matchedConfig.isWalkIn) {
          rowData['Walkin'] = '1';
        }

        allDataRows.push(rowData);
      }
    }

    if (allDataRows.length === 0) {
      return { success: false, error: 'XLSX file contains no matching sheet data rows.' };
    }

    const REQUIRED_HEADERS = ['RFID', 'Date', 'Time', 'Time_Slot', 'Table'];
    const missingHeaders = REQUIRED_HEADERS.filter((h) => !headers.includes(h));

    if (missingHeaders.length > 0) {
      return {
        success: false,
        error: `Missing required headers in XLSX: ${missingHeaders.join(', ')}`,
      };
    }

    return {
      success: true,
      data: {
        headers,
        rows: allDataRows,
      },
    };
  } catch (error) {
    console.error('Failed to parse XLSX file:', error);
    return { success: false, error: 'Failed to read or parse the XLSX file.' };
  }
}
