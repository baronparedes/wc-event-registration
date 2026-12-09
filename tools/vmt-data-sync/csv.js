import fs from 'node:fs';
import path from 'node:path';

/**
 * Parse RFC 4180 CSV text into `{ headers, rows }`.
 * Handles quoted fields, escaped quotes (""), embedded newlines, and UTF-8 BOM.
 */
export function parseCsvText(rawText) {
  const text = rawText.charCodeAt(0) === 0xfeff ? rawText.slice(1) : rawText;

  const matrix = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];

    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\r') {
      if (text[i + 1] === '\n') {
        i += 1;
      }
      row.push(field);
      matrix.push(row);
      row = [];
      field = '';
    } else if (char === '\n') {
      row.push(field);
      matrix.push(row);
      row = [];
      field = '';
    } else {
      field += char;
    }
  }

  if (inQuotes) {
    throw new Error('Malformed CSV: unclosed quoted field.');
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    matrix.push(row);
  }

  // Drop trailing completely empty rows (e.g., final newline)
  while (matrix.length > 0 && matrix[matrix.length - 1].every((cell) => cell === '')) {
    matrix.pop();
  }

  if (matrix.length === 0) {
    return { headers: [], rows: [] };
  }

  const headers = matrix[0];
  const rows = [];

  for (let r = 1; r < matrix.length; r += 1) {
    const cells = matrix[r];
    if (cells.every((cell) => cell.trim() === '')) {
      continue;
    }
    const record = {};
    for (let c = 0; c < headers.length; c += 1) {
      record[headers[c]] = cells[c] ?? '';
    }
    rows.push(record);
  }

  return { headers, rows };
}

export function readCsvFile(filePath) {
  const rawText = fs.readFileSync(filePath, 'utf-8');
  return parseCsvText(rawText);
}

function escapeCsvCell(value) {
  if (value === null || value === undefined) {
    return '';
  }
  const text = String(value);
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function serializeCsv({ headers, rows }) {
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(headers.map((header) => escapeCsvCell(row[header])).join(','));
  }
  return `${lines.join('\n')}\n`;
}

export function writeCsvFile(filePath, { headers, rows }) {
  const resolved = path.resolve(filePath);
  fs.mkdirSync(path.dirname(resolved), { recursive: true });
  fs.writeFileSync(resolved, serializeCsv({ headers, rows }), 'utf-8');
  return resolved;
}
