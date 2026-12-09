import ExcelJS from 'exceljs';
import fs from 'node:fs';
import path from 'node:path';

function addRecordsSheet(workbook, sheetName, records, fallbackHeaders = []) {
  const worksheet = workbook.addWorksheet(sheetName);
  const columns = records.length > 0 ? Object.keys(records[0]) : fallbackHeaders;

  if (columns.length === 0) {
    return worksheet;
  }

  worksheet.columns = columns.map((key) => ({
    header: key,
    key,
  }));

  for (const record of records) {
    const rowValues = {};
    for (const key of columns) {
      const value = record[key];
      rowValues[key] = value === undefined ? '' : value;
    }
    worksheet.addRow(rowValues);
  }

  return worksheet;
}

/**
 * Write all 13 reconciliation worksheets into an Excel (.xlsx) workbook.
 */
export async function writeReconciliationWorkbook(result, outputPath) {
  const workbook = new ExcelJS.Workbook();

  addRecordsSheet(workbook, '00_Summary', result.summary, ['Metric', 'Count']);
  addRecordsSheet(workbook, '01_Email_Matches', result.emailMatches);
  addRecordsSheet(workbook, '02_Phone_Matches', result.phoneMatches);
  addRecordsSheet(workbook, '03_Name_Matches', result.nameMatches);
  addRecordsSheet(workbook, '04_Possible_Matches', result.possibleMatches);
  addRecordsSheet(workbook, '05_Not_In_CCF', result.notFound);
  addRecordsSheet(
    workbook,
    '06_Duplicate_Emails',
    result.duplicateEmails,
    result.headers.duplicateHeaders,
  );
  addRecordsSheet(
    workbook,
    '07_Duplicate_Phones',
    result.duplicatePhones,
    result.headers.duplicateHeaders,
  );
  addRecordsSheet(workbook, '08_Crosswalk', result.crosswalk);
  addRecordsSheet(
    workbook,
    '09_Matched_Upload',
    result.matchedUploadRows,
    result.headers.matchedUploadHeaders,
  );
  addRecordsSheet(
    workbook,
    '10_WC_VMT_Snapshot',
    result.wcSnapshot,
    result.headers.wcSnapshotHeaders,
  );
  addRecordsSheet(
    workbook,
    '11_CCF_VMT_Snapshot',
    result.ccfSnapshot,
    result.headers.ccfSnapshotHeaders,
  );
  addRecordsSheet(workbook, '12_Not_In_WC', result.notInWc, result.headers.notInWcHeaders);

  const resolvedOutput = path.resolve(outputPath);
  fs.mkdirSync(path.dirname(resolvedOutput), { recursive: true });
  await workbook.xlsx.writeFile(resolvedOutput);
  return resolvedOutput;
}
