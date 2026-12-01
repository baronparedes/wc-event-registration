import type { MemberCsvPreparedRowInput } from './types';

const MEMBER_ID_ALIASES = ['rfid', 'memberid', 'member_id'];
const FIRST_NAME_ALIASES = ['firstname', 'first_name', 'first'];
const LAST_NAME_ALIASES = ['surname', 'lastname', 'last_name', 'last'];
const NICKNAME_ALIASES = ['nickname', 'nick_name', 'nick'];
const EMAIL_ALIASES = ['email', 'email_address'];
const PHONE_ALIASES = ['phone', 'phone_number', 'mobile', 'contact_number'];
const DATE_OF_BIRTH_ALIASES = ['dateofbirth', 'date_of_birth', 'dob', 'birthdate'];

export const CORE_FIELDS = new Set([
  'member_id',
  'first_name',
  'last_name',
  'nickname',
  'email',
  'phone',
  'date_of_birth',
]);

const FIELD_LABELS: Record<string, string> = {
  member_id: 'RFID / Member ID',
  first_name: 'First Name',
  last_name: 'Last Name',
  nickname: 'Nickname',
  role: 'Role',
  category: 'Category',
  email: 'Email',
  phone: 'Phone',
  date_of_birth: 'Date of Birth',
  is_oic: 'Officer In Charge (OIC)',
  volunteerid: 'Volunteer ID',
  start_date: 'Start Date',
  first_sunday: '1st Sunday Schedule',
  second_sunday: '2nd Sunday Schedule',
  third_sunday: '3rd Sunday Schedule',
  fourth_sunday: '4th Sunday Schedule',
  fifth_sunday: '5th Sunday Schedule',
};

export function normalizeLookupHeaderKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

export function normalizeMetadataHeaderKey(value: string): string {
  const matches = value.toLowerCase().match(/[a-z0-9]+/g);
  return matches ? matches.join('_') : '';
}

export function canonicalizeMetadataHeaderKey(value: string): string {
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

export function formatMemberFieldLabel(key: string): string {
  if (FIELD_LABELS[key]) {
    return FIELD_LABELS[key];
  }
  return key
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

export function normalizeText(value: string | null | undefined): string {
  return (value ?? '').trim();
}

// Converts YYYY-MM-DD, M/D/YY, M/D/YYYY, or ISO timestamps to YYYY-MM-DD; returns null if empty or unrecognized.
export function normalizeStartDate(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;

  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  }

  const mdyMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/.exec(trimmed);
  if (mdyMatch) {
    const month = parseInt(mdyMatch[1], 10);
    const day = parseInt(mdyMatch[2], 10);
    let year = parseInt(mdyMatch[3], 10);
    if (mdyMatch[3].length === 2) {
      year = year <= 50 ? 2000 + year : 1900 + year;
    }
    return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }

  const timestamp = Date.parse(trimmed);
  if (!Number.isNaN(timestamp)) {
    const d = new Date(timestamp);
    const year = d.getFullYear();
    const month = d.getMonth() + 1;
    const day = d.getDate();
    return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }

  return null;
}

// Converts M/D/YY or M/D/YYYY to YYYY-MM-DD; returns input unchanged if already ISO or unrecognized.
export function normalizeDateOfBirth(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return trimmed;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;

  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.exec(trimmed);
  if (!match) return trimmed;

  const month = parseInt(match[1], 10);
  const day = parseInt(match[2], 10);
  let year = parseInt(match[3], 10);
  if (match[3].length === 2) {
    year = year <= 25 ? 2000 + year : 1900 + year;
  }

  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function normalizeTriplet(firstName: string, lastName: string, nickname: string): string {
  return [firstName, lastName, nickname]
    .map((value) => normalizeText(value).toLowerCase())
    .join('|');
}

export function resolveCoreField(
  header: string,
): keyof Omit<MemberCsvPreparedRowInput, 'row_number' | 'metadata'> | null {
  const key = normalizeLookupHeaderKey(header);

  if (MEMBER_ID_ALIASES.includes(key)) return 'member_id';
  if (FIRST_NAME_ALIASES.includes(key)) return 'first_name';
  if (LAST_NAME_ALIASES.includes(key)) return 'last_name';
  if (NICKNAME_ALIASES.includes(key)) return 'nickname';
  if (EMAIL_ALIASES.includes(key)) return 'email';
  if (PHONE_ALIASES.includes(key)) return 'phone';
  if (DATE_OF_BIRTH_ALIASES.includes(key)) return 'date_of_birth';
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

export function toMetadataValue(value: string): unknown {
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
