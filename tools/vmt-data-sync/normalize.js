const MONTH_MAP = new Map([
  ['january', 0],
  ['jan', 0],
  ['february', 1],
  ['feb', 1],
  ['march', 2],
  ['mar', 2],
  ['april', 3],
  ['apr', 3],
  ['may', 4],
  ['june', 5],
  ['jun', 5],
  ['july', 6],
  ['jul', 6],
  ['august', 7],
  ['aug', 7],
  ['september', 8],
  ['sep', 8],
  ['october', 9],
  ['oct', 9],
  ['november', 10],
  ['nov', 10],
  ['december', 11],
  ['dec', 11],
]);

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export function isBlank(value) {
  return value === null || value === undefined || String(value).trim() === '';
}

export function normalizeEmail(value) {
  if (isBlank(value)) {
    return '';
  }

  return String(value).trim().toLowerCase();
}

export function normalizePhone(value) {
  if (isBlank(value)) {
    return '';
  }

  let phone = String(value).replace(/\D/g, '');

  if (phone.startsWith('63')) {
    phone = phone.slice(-10);
  } else if (phone.startsWith('0')) {
    phone = phone.slice(-10);
  }

  return phone;
}

export function normalizeName(firstName, lastName) {
  const first = isBlank(firstName) ? '' : String(firstName);
  const last = isBlank(lastName) ? '' : String(lastName);

  let fullName = `${first} ${last}`.toUpperCase();
  fullName = fullName.replace(/\bJR\b/g, '');
  fullName = fullName.replace(/\bSR\b/g, '');
  fullName = fullName.replace(/\bIII\b/g, '');
  fullName = fullName.replace(/[^A-Z ]/g, '');
  fullName = fullName.trim().split(/\s+/).filter(Boolean).join(' ');

  return fullName;
}

export function getNameAliases(firstName, nickname, lastName) {
  const aliases = new Map();

  for (const [source, givenName] of [
    ['First Name', firstName],
    ['Nickname', nickname],
  ]) {
    if (isBlank(givenName)) {
      continue;
    }
    const key = normalizeName(givenName, lastName);
    if (key && !aliases.has(key)) {
      aliases.set(key, source);
    }
  }

  return aliases;
}

export function toSnakeCase(value) {
  return String(value)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function formatDgroupSince(month, year) {
  if (isBlank(month) || isBlank(year)) {
    return '';
  }

  const numericYear = Number(String(year).trim());
  if (!Number.isFinite(numericYear)) {
    return '';
  }

  const monthKey = String(month).trim().toLowerCase();
  const monthIndex = MONTH_MAP.get(monthKey);
  if (monthIndex === undefined) {
    return '';
  }

  const yearInt = Math.trunc(numericYear);
  const twoDigitYear = String(Math.abs(yearInt) % 100).padStart(2, '0');
  return `${SHORT_MONTHS[monthIndex]}-${twoDigitYear}`;
}

export function parseDateValue(value) {
  if (isBlank(value)) {
    return null;
  }

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }

  const text = String(value).trim();
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  return parsed;
}

/**
 * Exact Ratcliff/Obershelp Gestalt pattern matching ratio matching Python's
 * `difflib.SequenceMatcher(None, a, b).ratio()`.
 */
export function sequenceMatcherRatio(a, b) {
  if (a === b) {
    return 1.0;
  }

  const lenA = a.length;
  const lenB = b.length;
  if (lenA + lenB === 0) {
    return 1.0;
  }

  const b2j = new Map();
  for (let i = 0; i < lenB; i += 1) {
    const ch = b[i];
    let indices = b2j.get(ch);
    if (!indices) {
      indices = [];
      b2j.set(ch, indices);
    }
    indices.push(i);
  }

  function findLongestMatch(alo, ahi, blo, bhi) {
    let bestI = alo;
    let bestJ = blo;
    let bestSize = 0;
    let j2len = new Map();

    for (let i = alo; i < ahi; i += 1) {
      const newJ2len = new Map();
      const indices = b2j.get(a[i]);
      if (indices) {
        for (let k = 0; k < indices.length; k += 1) {
          const j = indices[k];
          if (j < blo) {
            continue;
          }
          if (j >= bhi) {
            break;
          }
          const length = (j2len.get(j - 1) ?? 0) + 1;
          newJ2len.set(j, length);
          if (length > bestSize) {
            bestI = i - length + 1;
            bestJ = j - length + 1;
            bestSize = length;
          }
        }
      }
      j2len = newJ2len;
    }

    return [bestI, bestJ, bestSize];
  }

  const queue = [[0, lenA, 0, lenB]];
  let matches = 0;

  while (queue.length > 0) {
    const [alo, ahi, blo, bhi] = queue.pop();
    const [i, j, k] = findLongestMatch(alo, ahi, blo, bhi);
    if (k > 0) {
      matches += k;
      if (alo < i && blo < j) {
        queue.push([alo, i, blo, j]);
      }
      if (i + k < ahi && j + k < bhi) {
        queue.push([i + k, ahi, j + k, bhi]);
      }
    }
  }

  return (2 * matches) / (lenA + lenB);
}
