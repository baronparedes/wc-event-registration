export interface GoogleSheetsConfig {
  serviceAccountEmail: string;
  privateKeyPem: string;
  spreadsheetId: string;
  sheetGid?: number;
}

export interface SheetCellUpdate {
  range: string;
  value: string;
}

const GOOGLE_OAUTH_TOKEN_URL = 'https://oauth2.googleapis.com/token';
export const GOOGLE_SHEETS_READONLY_SCOPE = 'https://www.googleapis.com/auth/spreadsheets.readonly';
export const GOOGLE_SHEETS_WRITE_SCOPE = 'https://www.googleapis.com/auth/spreadsheets';
const GOOGLE_SHEETS_API_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';
const DEFAULT_BATCH_UPDATE_CHUNK_SIZE = 500;

export function readGoogleSheetsConfig():
  | { ok: true; config: GoogleSheetsConfig }
  | { ok: false; message: string; missing?: string[] } {
  const serviceAccountEmail = Deno.env.get('GOOGLE_SERVICE_ACCOUNT_EMAIL')?.trim() ?? '';
  const privateKeyPem = Deno.env.get('GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY')?.trim() ?? '';
  const spreadsheetId = Deno.env.get('GOOGLE_SHEETS_SPREADSHEET_ID')?.trim() ?? '';
  const rawSheetGid = Deno.env.get('GOOGLE_SHEETS_GID')?.trim() ?? '';

  const missing: string[] = [];
  if (!serviceAccountEmail) missing.push('GOOGLE_SERVICE_ACCOUNT_EMAIL');
  if (!privateKeyPem) missing.push('GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY');
  if (!spreadsheetId) missing.push('GOOGLE_SHEETS_SPREADSHEET_ID');

  if (missing.length > 0) {
    return {
      ok: false,
      message: `Google Sheets sync is not configured (missing: ${missing.join(', ')})`,
      missing,
    };
  }

  let sheetGid: number | undefined;
  if (rawSheetGid.length > 0) {
    if (!/^\d+$/.test(rawSheetGid)) {
      return {
        ok: false,
        message: 'GOOGLE_SHEETS_GID must be a non-negative integer.',
      };
    }
    sheetGid = Number.parseInt(rawSheetGid, 10);
  }

  return {
    ok: true,
    config: {
      serviceAccountEmail,
      privateKeyPem,
      spreadsheetId,
      sheetGid,
    },
  };
}

function base64UrlEncodeBytes(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlEncodeJson(payload: Record<string, unknown>): string {
  return base64UrlEncodeBytes(new TextEncoder().encode(JSON.stringify(payload)));
}

export function pemToPkcs8Buffer(pem: string): ArrayBuffer {
  const normalizedPem = pem.replace(/\\n/g, '\n').trim();
  const base64Body = normalizedPem
    .replace(/-----BEGIN [A-Z0-9 ]+-----/g, '')
    .replace(/-----END [A-Z0-9 ]+-----/g, '')
    .replace(/\s+/g, '');

  if (!base64Body) {
    throw new Error('Google Service Account private key is empty or invalid.');
  }

  const binary = atob(base64Body);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export async function createServiceAccountJwt(
  serviceAccountEmail: string,
  privateKeyPem: string,
  nowSeconds: number = Math.floor(Date.now() / 1000),
  scope: string = GOOGLE_SHEETS_READONLY_SCOPE,
): Promise<string> {
  const header = base64UrlEncodeJson({ alg: 'RS256', typ: 'JWT' });
  const claimSet = base64UrlEncodeJson({
    iss: serviceAccountEmail,
    scope,
    aud: GOOGLE_OAUTH_TOKEN_URL,
    iat: nowSeconds,
    exp: nowSeconds + 3600,
  });

  const unsignedToken = `${header}.${claimSet}`;
  const keyBuffer = pemToPkcs8Buffer(privateKeyPem);
  const cryptoKey = await crypto.subtle.importKey(
    'pkcs8',
    keyBuffer,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  );

  const signatureBuffer = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    cryptoKey,
    new TextEncoder().encode(unsignedToken),
  );

  const signature = base64UrlEncodeBytes(new Uint8Array(signatureBuffer));
  return `${unsignedToken}.${signature}`;
}

export async function fetchGoogleAccessToken(
  serviceAccountEmail: string,
  privateKeyPem: string,
  scope: string = GOOGLE_SHEETS_READONLY_SCOPE,
): Promise<string> {
  const assertion = await createServiceAccountJwt(
    serviceAccountEmail,
    privateKeyPem,
    Math.floor(Date.now() / 1000),
    scope,
  );
  const body = new URLSearchParams({
    grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
    assertion,
  });

  const response = await fetch(GOOGLE_OAUTH_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(
      `Google OAuth token exchange failed (${response.status}): ${detail.slice(0, 200)}`,
    );
  }

  const data = (await response.json()) as { access_token?: unknown };
  if (typeof data.access_token !== 'string' || data.access_token.length === 0) {
    throw new Error('Google OAuth token response did not include an access_token.');
  }

  return data.access_token;
}

interface SpreadsheetMetadataResponse {
  sheets?: Array<{
    properties?: {
      sheetId?: number;
      title?: string;
    };
  }>;
}

export function quoteA1SheetTitle(title: string): string {
  return `'${title.replace(/'/g, "''")}'`;
}

export function columnIndexToA1(colIndex: number): string {
  if (!Number.isInteger(colIndex) || colIndex < 0) {
    throw new Error(`Invalid column index: ${colIndex}`);
  }

  let current = colIndex;
  let letters = '';
  while (current >= 0) {
    letters = String.fromCharCode((current % 26) + 65) + letters;
    current = Math.floor(current / 26) - 1;
  }
  return letters;
}

export async function resolveSheetTitle(
  spreadsheetId: string,
  accessToken: string,
  sheetGid?: number,
): Promise<string> {
  const metadataUrl =
    `${GOOGLE_SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}` +
    `?fields=sheets.properties(sheetId,title)`;

  const response = await fetch(metadataUrl, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
    },
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(
      `Google Sheets metadata fetch failed (${response.status}): ${detail.slice(0, 200)}`,
    );
  }

  const metadata = (await response.json()) as SpreadsheetMetadataResponse;
  const sheets = metadata.sheets ?? [];

  if (sheets.length === 0) {
    throw new Error('Google Spreadsheet contains no tabs.');
  }

  if (sheetGid !== undefined) {
    const matched = sheets.find((sheet) => sheet.properties?.sheetId === sheetGid);
    const title = matched?.properties?.title?.trim();
    if (!title) {
      throw new Error(`No tab found in Google Spreadsheet with gid=${sheetGid}.`);
    }
    return title;
  }

  const firstTitle = sheets[0]?.properties?.title?.trim();
  if (!firstTitle) {
    throw new Error('First tab in Google Spreadsheet has no title.');
  }
  return firstTitle;
}

export async function fetchSheetValuesWithMetadata(
  config: GoogleSheetsConfig,
  scope: string = GOOGLE_SHEETS_READONLY_SCOPE,
): Promise<{ values: string[][]; sheetTitle: string; accessToken: string }> {
  const accessToken = await fetchGoogleAccessToken(
    config.serviceAccountEmail,
    config.privateKeyPem,
    scope,
  );

  const sheetTitle = await resolveSheetTitle(config.spreadsheetId, accessToken, config.sheetGid);
  const fullTabRange = quoteA1SheetTitle(sheetTitle);

  const url =
    `${GOOGLE_SHEETS_API_BASE}/${encodeURIComponent(config.spreadsheetId)}` +
    `/values/${encodeURIComponent(fullTabRange)}?majorDimension=ROWS&valueRenderOption=FORMATTED_VALUE`;

  const response = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
    },
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`Google Sheets API fetch failed (${response.status}): ${detail.slice(0, 200)}`);
  }

  const data = (await response.json()) as { values?: unknown };
  const values = Array.isArray(data.values)
    ? data.values.map((row) =>
        Array.isArray(row)
          ? row.map((cell) => (cell === null || cell === undefined ? '' : String(cell)))
          : [],
      )
    : [];

  return { values, sheetTitle, accessToken };
}

export async function fetchSheetValues(config: GoogleSheetsConfig): Promise<string[][]> {
  const { values } = await fetchSheetValuesWithMetadata(config, GOOGLE_SHEETS_READONLY_SCOPE);
  return values;
}

export async function batchUpdateSheetCells(params: {
  spreadsheetId: string;
  accessToken: string;
  updates: SheetCellUpdate[];
  chunkSize?: number;
}): Promise<number> {
  const {
    spreadsheetId,
    accessToken,
    updates,
    chunkSize = DEFAULT_BATCH_UPDATE_CHUNK_SIZE,
  } = params;

  if (updates.length === 0) {
    return 0;
  }

  const url = `${GOOGLE_SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`;
  let totalUpdatedCells = 0;

  for (let start = 0; start < updates.length; start += chunkSize) {
    const chunk = updates.slice(start, start + chunkSize);
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        valueInputOption: 'RAW',
        data: chunk.map((entry) => ({
          range: entry.range,
          majorDimension: 'ROWS',
          values: [[entry.value]],
        })),
      }),
    });

    if (!response.ok) {
      if (response.status === 403) {
        throw new Error(
          'Google Sheets write permission denied (403). Ensure the configured Google Service Account email has Editor access to the spreadsheet.',
        );
      }
      const detail = await response.text().catch(() => '');
      throw new Error(
        `Google Sheets batch update failed (${response.status}): ${detail.slice(0, 200)}`,
      );
    }

    const payload = (await response.json().catch(() => ({}))) as { totalUpdatedCells?: unknown };
    totalUpdatedCells +=
      typeof payload.totalUpdatedCells === 'number' ? payload.totalUpdatedCells : chunk.length;
  }

  return totalUpdatedCells;
}
