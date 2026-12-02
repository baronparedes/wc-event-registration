import { type ParsedSheetMemberRow, type SkippedSyncRow, normalizeText } from './types.ts';

const MEMBER_ID_ALIASES = new Set(['rfid', 'memberid', 'member_id']);
const FIRST_NAME_ALIASES = new Set(['firstname', 'first_name', 'first']);
const LAST_NAME_ALIASES = new Set(['surname', 'lastname', 'last_name', 'last']);
const NICKNAME_ALIASES = new Set(['nickname', 'nick_name', 'nick']);
const EMAIL_ALIASES = new Set(['email', 'email_address', 'emailaddress']);
const PHONE_ALIASES = new Set([
  'phone',
  'phone_number',
  'phonenumber',
  'mobile',
  'contact_number',
  'contactnumber',
]);
const DATE_OF_BIRTH_ALIASES = new Set(['dateofbirth', 'date_of_birth', 'dob', 'birthdate']);

const IGNORED_HEADERS = new Set(['timestamp', 'powerappsid', 'lastactivity']);

const CORE_FIELDS = new Set([
  'member_id',
  'first_name',
  'last_name',
  'nickname',
  'email',
  'phone',
  'date_of_birth',
  'role',
  'category',
]);

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_YYYY_MM_DD_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

type CoreField =
  | 'member_id'
  | 'first_name'
  | 'last_name'
  | 'nickname'
  | 'email'
  | 'phone'
  | 'date_of_birth'
  | 'role'
  | 'category';

function normalizeLookupHeaderKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

function normalizeMetadataHeaderKey(value: string): string {
  const matches = value.toLowerCase().match(/[a-z0-9]+/g);
  return matches ? matches.join('_') : '';
}

function canonicalizeMetadataHeaderKey(value: string): string {
  switch (value) {
    case 'isoic':
      return 'is_oic';
    case 'volunteer_id':
    case 'volunteerid':
      return 'volunteerid';
    case 'startdate':
    case 'start_date':
    case 'date_joined':
    case 'datejoined':
    case 'joined_date':
    case 'joineddate':
      return 'start_date';
    case '1st_sunday':
    case '1stsunday':
      return 'first_sunday';
    case '2nd_sunday':
    case '2ndsunday':
      return 'second_sunday';
    case '3rd_sunday':
    case '3rdsunday':
      return 'third_sunday';
    case '4th_sunday':
    case '4thsunday':
      return 'fourth_sunday';
    case '5th_sunday':
    case '5thsunday':
      return 'fifth_sunday';
    default:
      return value;
  }
}

function resolveCoreField(header: string): CoreField | null {
  const key = normalizeLookupHeaderKey(header);

  if (MEMBER_ID_ALIASES.has(key)) return 'member_id';
  if (FIRST_NAME_ALIASES.has(key)) return 'first_name';
  if (LAST_NAME_ALIASES.has(key)) return 'last_name';
  if (NICKNAME_ALIASES.has(key)) return 'nickname';
  if (EMAIL_ALIASES.has(key)) return 'email';
  if (PHONE_ALIASES.has(key)) return 'phone';
  if (DATE_OF_BIRTH_ALIASES.has(key)) return 'date_of_birth';
  if (key === 'role') return 'role';
  if (key === 'category') return 'category';

  return null;
}

function parseBooleanLike(value: string): boolean | null {
  const normalized = value.trim().toLowerCase();
  if (normalized === '1' || normalized === 'true' || normalized === 'yes') return true;
  if (normalized === '0' || normalized === 'false' || normalized === 'no') return false;
  return null;
}

function toMetadataValue(value: string): unknown {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }

  const boolValue = parseBooleanLike(trimmed);
  if (boolValue !== null) {
    return boolValue;
  }

  return trimmed;
}

function normalizeStartDate(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;

  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  }

  const mdyMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/.exec(trimmed);
  if (mdyMatch) {
    const month = Number.parseInt(mdyMatch[1], 10);
    const day = Number.parseInt(mdyMatch[2], 10);
    let year = Number.parseInt(mdyMatch[3], 10);
    if (mdyMatch[3].length === 2) {
      year = year <= 50 ? 2000 + year : 1900 + year;
    }
    return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }

  return null;
}

function normalizeDateOfBirth(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return trimmed;
  if (DATE_YYYY_MM_DD_PATTERN.test(trimmed)) return trimmed;

  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.exec(trimmed);
  if (!match) return trimmed;

  const month = Number.parseInt(match[1], 10);
  const day = Number.parseInt(match[2], 10);
  let year = Number.parseInt(match[3], 10);
  if (match[3].length === 2) {
    year = year <= 25 ? 2000 + year : 1900 + year;
  }

  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function parseSheetRows(values: string[][]): {
  parsedRows: ParsedSheetMemberRow[];
  skipped: SkippedSyncRow[];
  totalDataRows: number;
} {
  if (values.length < 2) {
    return { parsedRows: [], skipped: [], totalDataRows: 0 };
  }

  const headers = values[0].map((header) => normalizeText(header));
  const parsedRows: ParsedSheetMemberRow[] = [];
  const skipped: SkippedSyncRow[] = [];
  let totalDataRows = 0;

  for (let index = 1; index < values.length; index += 1) {
    const cells = values[index] ?? [];
    const hasAnyValue = cells.some((cell) => normalizeText(cell).length > 0);
    if (!hasAnyValue) {
      continue;
    }

    totalDataRows += 1;
    const rowNumber = index + 1;

    const prepared: ParsedSheetMemberRow = {
      row_number: rowNumber,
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
      clear_metadata_keys: [],
    };

    const clearKeySet = new Set<string>();

    for (let colIndex = 0; colIndex < headers.length; colIndex += 1) {
      const header = headers[colIndex];
      if (!header) continue;

      const lookupKey = normalizeLookupHeaderKey(header);
      if (!lookupKey || IGNORED_HEADERS.has(lookupKey)) {
        continue;
      }

      const rawValue = cells[colIndex] ?? '';
      const normalized = normalizeText(rawValue);
      const coreField = resolveCoreField(header);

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

      const metadataKey = canonicalizeMetadataHeaderKey(normalizeMetadataHeaderKey(header));
      if (!metadataKey || CORE_FIELDS.has(metadataKey)) {
        continue;
      }

      if (metadataKey === 'start_date') {
        const normalizedDate = normalizeStartDate(rawValue);
        if (normalizedDate !== null) {
          prepared.metadata.start_date = normalizedDate;
          clearKeySet.delete('start_date');
        } else if (normalized.length === 0) {
          clearKeySet.add('start_date');
        }
        continue;
      }

      const metadataValue = toMetadataValue(rawValue);
      if (metadataValue !== null) {
        prepared.metadata[metadataKey] = metadataValue;
        clearKeySet.delete(metadataKey);
      } else {
        clearKeySet.add(metadataKey);
      }
    }

    prepared.clear_metadata_keys = Array.from(clearKeySet);

    if (prepared.member_id.toLowerCase().endsWith('_deleted')) {
      skipped.push({
        row_number: rowNumber,
        member_id: prepared.member_id,
        reasons: ['RFID is marked as _deleted; skipped during sync.'],
      });
      continue;
    }

    const reasons: string[] = [];
    if (!prepared.member_id) reasons.push('RFID/Member ID is required.');
    if (!prepared.first_name) reasons.push('Firstname is required.');
    if (!prepared.last_name) reasons.push('Surname is required.');
    if (!prepared.nickname) reasons.push('Nickname is required.');
    if (!prepared.role) reasons.push('Role is required.');
    if (!prepared.category) reasons.push('Category is required.');
    if (prepared.member_id.length > 100) reasons.push('RFID/Member ID exceeds 100 characters.');
    if (prepared.email && !EMAIL_PATTERN.test(prepared.email)) {
      reasons.push('Email is invalid.');
    }
    if (prepared.date_of_birth && !DATE_YYYY_MM_DD_PATTERN.test(prepared.date_of_birth)) {
      reasons.push('Date of birth must use YYYY-MM-DD format.');
    }

    if (reasons.length > 0) {
      skipped.push({
        row_number: rowNumber,
        member_id: prepared.member_id,
        reasons,
      });
      continue;
    }

    parsedRows.push(prepared);
  }

  return { parsedRows, skipped, totalDataRows };
}
