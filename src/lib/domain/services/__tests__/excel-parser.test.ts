import { describe, expect, it, vi } from 'vitest';

import { parseServiceAttendanceXlsx } from '../excel-parser';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function columnLetter(index: number): string {
  let n = index + 1;
  let result = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

function buildWorksheetXml(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) {
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData/></worksheet>';
  }

  const headers = Object.keys(rows[0]);
  const allRows: string[][] = [
    headers,
    ...rows.map((row) => headers.map((h) => String(row[h] ?? ''))),
  ];

  const sheetData = allRows
    .map((cells, rIdx) => {
      const rowNum = rIdx + 1;
      const cellXml = cells
        .map(
          (val, cIdx) =>
            `<c r="${columnLetter(cIdx)}${rowNum}" t="inlineStr"><is><t>${escapeXml(val)}</t></is></c>`,
        )
        .join('');
      return `<row r="${rowNum}">${cellXml}</row>`;
    })
    .join('');

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheetData}</sheetData></worksheet>`;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildStoredZip(entries: { name: string; content: string }[]): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const dataBytes = encoder.encode(entry.content);
    const crc = crc32(dataBytes);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0, true);
    lv.setUint16(8, 0, true);
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, dataBytes);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalSize = offset + centralSize + eocd.length;
  const output = new Uint8Array(totalSize);
  let pos = 0;
  for (const part of [...localParts, ...centralParts, eocd]) {
    output.set(part, pos);
    pos += part.length;
  }
  return output;
}

function buildXlsxBytes(sheets: { name: string; data: Record<string, unknown>[] }[]): Uint8Array {
  const sheetOverrides = sheets
    .map(
      (_, i) =>
        `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
    )
    .join('');

  const sheetEntries = sheets
    .map((s, i) => `<sheet name="${escapeXml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
    .join('');

  const relEntries = sheets
    .map(
      (_, i) =>
        `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`,
    )
    .join('');

  const zipEntries: { name: string; content: string }[] = [
    {
      name: '[Content_Types].xml',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${sheetOverrides}</Types>`,
    },
    {
      name: '_rels/.rels',
      content:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    },
    {
      name: 'xl/workbook.xml',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheetEntries}</sheets></workbook>`,
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${relEntries}</Relationships>`,
    },
    ...sheets.map((s, i) => ({
      name: `xl/worksheets/sheet${i + 1}.xml`,
      content: buildWorksheetXml(s.data),
    })),
  ];

  return buildStoredZip(zipEntries);
}

describe('parseServiceAttendanceXlsx', () => {
  function createMockFile(sheetData: Record<string, unknown>[], sheetName = 'Comm_Attend') {
    const bytes = buildXlsxBytes([{ name: sheetName, data: sheetData }]);
    return new File([bytes.buffer as ArrayBuffer], 'test.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
  }

  function createMockMultiSheetFile(sheets: { name: string; data: Record<string, unknown>[] }[]) {
    const bytes = buildXlsxBytes(sheets);
    return new File([bytes.buffer as ArrayBuffer], 'test.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
  }

  it('fails if headers are missing', async () => {
    const file = createMockFile([{ BadHeader: 'data' }]);
    const result = await parseServiceAttendanceXlsx(file, {
      sheets: [{ name: 'Comm_Attend', isWalkIn: false }],
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toContain('Missing required headers in XLSX');
    }
  });

  it('parses default sheets (Comm_Attend, OIC_Attend, Walkin_Attend) and marks walkins correctly', async () => {
    const sheets = [
      {
        name: 'Comm_Attend',
        data: [{ RFID: '111', Date: '3/9/2026', Time: '9:00', Time_Slot: '9AM', Table: '10' }],
      },
      {
        name: 'OIC_Attend',
        data: [{ RFID: '222', Date: '3/9/2026', Time: '9:00', Time_Slot: '9AM', Table: '15' }],
      },
      {
        name: 'Walkin_Attend',
        data: [{ RFID: '333', Date: '3/9/2026', Time: '9:00', Time_Slot: '9AM', Table: '20' }],
      },
      {
        name: 'Unrelated_Sheet',
        data: [{ RFID: '999', Date: '3/9/2026', Time: '9:00', Time_Slot: '9AM', Table: '99' }],
      },
    ];

    const file = createMockMultiSheetFile(sheets);
    const result = await parseServiceAttendanceXlsx(file);

    expect(result.success).toBe(true);
    if (result.success) {
      // 3 matching sheets parsed, Unrelated_Sheet skipped
      expect(result.data.rows).toHaveLength(3);
      expect(result.data.rows[0].RFID).toBe('111');
      expect(result.data.rows[0].Walkin).toBeUndefined();

      expect(result.data.rows[1].RFID).toBe('222');
      expect(result.data.rows[1].Walkin).toBeUndefined();

      expect(result.data.rows[2].RFID).toBe('333');
      expect(result.data.rows[2].Walkin).toBe('1');
    }
  });

  it('gracefully handles missing configured sheets if other configured sheets exist', async () => {
    const sheets = [
      {
        name: 'Comm_Attend',
        data: [{ RFID: '111', Date: '3/9/2026', Time: '9:00', Time_Slot: '9AM', Table: '10' }],
      },
    ];

    const file = createMockMultiSheetFile(sheets);
    const result = await parseServiceAttendanceXlsx(file, {
      sheets: [
        { name: 'Comm_Attend', isWalkIn: false },
        { name: 'OIC_Attend', isWalkIn: false },
        { name: 'Walkin_Attend', isWalkIn: true },
      ],
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.rows).toHaveLength(1);
      expect(result.data.rows[0].RFID).toBe('111');
    }
  });

  it('allows custom sheet names in config', async () => {
    const sheets = [
      {
        name: 'Custom_Comm',
        data: [{ RFID: '101', Date: '3/9/2026', Time: '9:00', Time_Slot: '9AM', Table: '1' }],
      },
      {
        name: 'Custom_Walkin',
        data: [{ RFID: '202', Date: '3/9/2026', Time: '9:00', Time_Slot: '9AM', Table: '2' }],
      },
    ];

    const file = createMockMultiSheetFile(sheets);
    const result = await parseServiceAttendanceXlsx(file, {
      sheets: [
        { name: 'Custom_Comm', isWalkIn: false },
        { name: 'Custom_Walkin', isWalkIn: true },
      ],
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.rows).toHaveLength(2);
      expect(result.data.rows[0].RFID).toBe('101');
      expect(result.data.rows[0].Walkin).toBeUndefined();
      expect(result.data.rows[1].RFID).toBe('202');
      expect(result.data.rows[1].Walkin).toBe('1');
    }
  });

  it('allows dynamic sheets array in config', async () => {
    const sheets = [
      {
        name: 'My_Custom_Sheet',
        data: [{ RFID: '404', Date: '3/9/2026', Time: '9:00', Time_Slot: '9AM', Table: '4' }],
      },
      {
        name: 'My_Walkin_Sheet',
        data: [{ RFID: '505', Date: '3/9/2026', Time: '9:00', Time_Slot: '9AM', Table: '5' }],
      },
    ];

    const file = createMockMultiSheetFile(sheets);
    const result = await parseServiceAttendanceXlsx(file, {
      sheets: [
        { name: 'My_Custom_Sheet', isWalkIn: false },
        { name: 'My_Walkin_Sheet', isWalkIn: true },
      ],
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.rows).toHaveLength(2);
      expect(result.data.rows[0].RFID).toBe('404');
      expect(result.data.rows[0].Walkin).toBeUndefined();
      expect(result.data.rows[1].RFID).toBe('505');
      expect(result.data.rows[1].Walkin).toBe('1');
    }
  });

  it('matches sheet names flexibly ignoring space and underscore differences', async () => {
    const sheets = [
      {
        name: 'Comm Attend', // Has space instead of underscore
        data: [{ RFID: '606', Date: '2026-03-15', Time: '09:00', Time_Slot: '9AM', Table: '6' }],
      },
      {
        name: 'Walkin Attend ', // Has space and trailing space
        data: [{ RFID: '707', Date: '2026-03-15', Time: '09:00', Time_Slot: '9AM', Table: '7' }],
      },
    ];

    const file = createMockMultiSheetFile(sheets);
    const result = await parseServiceAttendanceXlsx(file, {
      sheets: [
        { name: 'Comm_Attend', isWalkIn: false },
        { name: 'Walkin_Attend', isWalkIn: true },
      ],
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.rows).toHaveLength(2);
      expect(result.data.rows[0].RFID).toBe('606');
      expect(result.data.rows[0].Walkin).toBeUndefined();
      expect(result.data.rows[1].RFID).toBe('707');
      expect(result.data.rows[1].Walkin).toBe('1');
    }
  });

  it('does not spawn Web Workers (CSP-safe in production)', async () => {
    const workerSpy = vi.fn(() => {
      throw new Error('CSP blocked blob: Worker');
    });
    vi.stubGlobal('Worker', workerSpy);

    try {
      const file = createMockFile([
        { RFID: '111', Date: '2026-03-15', Time: '09:00', Time_Slot: '9AM', Table: '10' },
      ]);
      const result = await parseServiceAttendanceXlsx(file);

      expect(result.success).toBe(true);
      expect(workerSpy).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('formats Excel numeric date and time cells correctly', async () => {
    // Excel serial 46096 = 2026-03-15; 0.375 = 09:00:00; 0.5625 = 13:30:00
    const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
        <cellXfs count="3">
          <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
          <xf numFmtId="14" fontId="0" fillId="0" borderId="0" applyNumberFormat="1"/>
          <xf numFmtId="21" fontId="0" fillId="0" borderId="0" applyNumberFormat="1"/>
        </cellXfs>
      </styleSheet>`;

    const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
        <sheetData>
          <row r="1">
            <c r="A1" t="inlineStr"><is><t>RFID</t></is></c>
            <c r="B1" t="inlineStr"><is><t>Date</t></is></c>
            <c r="C1" t="inlineStr"><is><t>Time</t></is></c>
            <c r="D1" t="inlineStr"><is><t>Time_Slot</t></is></c>
            <c r="E1" t="inlineStr"><is><t>Table</t></is></c>
          </row>
          <row r="2">
            <c r="A2" t="inlineStr"><is><t>111</t></is></c>
            <c r="B2" s="1"><v>46096</v></c>
            <c r="C2" s="2"><v>0.375</v></c>
            <c r="D2" t="inlineStr"><is><t>9AM</t></is></c>
            <c r="E2" t="inlineStr"><is><t>10</t></is></c>
          </row>
          <row r="3">
            <c r="A3" t="inlineStr"><is><t>222</t></is></c>
            <c r="B3" s="1"><v>46096</v></c>
            <c r="C3"><v>0.5625</v></c>
            <c r="D3" t="inlineStr"><is><t>12NN</t></is></c>
            <c r="E3" t="inlineStr"><is><t>12</t></is></c>
          </row>
        </sheetData>
      </worksheet>`;

    const bytes = buildStoredZip([
      {
        name: '[Content_Types].xml',
        content:
          '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
      },
      {
        name: '_rels/.rels',
        content:
          '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
      },
      {
        name: 'xl/workbook.xml',
        content:
          '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Comm_Attend" sheetId="1" r:id="rId1"/></sheets></workbook>',
      },
      {
        name: 'xl/_rels/workbook.xml.rels',
        content:
          '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>',
      },
      { name: 'xl/styles.xml', content: stylesXml },
      { name: 'xl/worksheets/sheet1.xml', content: sheetXml },
    ]);

    const file = new File([bytes.buffer as ArrayBuffer], 'dates-and-times.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });

    const result = await parseServiceAttendanceXlsx(file);

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.rows).toHaveLength(2);
      expect(result.data.rows[0].Date).toBe('2026-03-15');
      expect(result.data.rows[0].Time).toBe('09:00:00');
      expect(result.data.rows[1].Date).toBe('2026-03-15');
      expect(result.data.rows[1].Time).toBe('13:30:00');
    }
  });

  it('returns an error when no sheets match or file is invalid', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      const noMatchingSheets = createMockMultiSheetFile([
        {
          name: 'Unrelated',
          data: [{ RFID: '1', Date: '2026-03-15', Time: '09:00', Time_Slot: '9AM', Table: '1' }],
        },
        { name: 'Comm_Attend', data: [] },
      ]);
      const emptyResult = await parseServiceAttendanceXlsx(noMatchingSheets, {
        sheets: [
          { name: '   ', isWalkIn: false },
          { name: 'Comm_Attend', isWalkIn: false },
        ],
      });
      expect(emptyResult).toEqual({
        success: false,
        error: 'XLSX file contains no matching sheet data rows.',
      });

      const invalidFile = new File(['not a zip'], 'corrupt.xlsx', {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const invalidResult = await parseServiceAttendanceXlsx(invalidFile);
      expect(invalidResult).toEqual({
        success: false,
        error: 'Failed to read or parse the XLSX file.',
      });

      // Blank row and blank header column should be skipped cleanly
      const sheetWithBlanks = createMockFile([
        { '': '', RFID: '', Date: '', Time: '', Time_Slot: '', Table: '' },
        {
          '': 'ignored',
          RFID: '111',
          Date: '2026-03-15',
          Time: '09:00',
          Time_Slot: '9AM',
          Table: '1',
        },
      ]);
      const blanksResult = await parseServiceAttendanceXlsx(sheetWithBlanks);
      expect(blanksResult.success).toBe(true);
      if (blanksResult.success) {
        expect(blanksResult.data.rows).toHaveLength(1);
        expect(blanksResult.data.rows[0].RFID).toBe('111');
      }
    } finally {
      consoleErrorSpy.mockRestore();
    }
  });
});
