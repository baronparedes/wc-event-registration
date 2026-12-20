import type { SupabaseClient } from '@/shared/handler.ts';

import type { MemberLookupProfile, UserLookupRow } from './types.ts';

const USER_LOOKUP_COLUMNS =
  'id, member_id, email, avatar_object_key, role, category, full_name, nickname, first_name, last_name';

export function normalizeName(value: string | null | undefined): string {
  return (value ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
}

function tokenizeName(value: string): string[] {
  return normalizeName(value)
    .split(' ')
    .map((token) => token.trim())
    .filter((token) => token.length > 0);
}

function escapeOrFilterValue(value: string): string {
  return value.replace(/[,%_]/g, (char) => `\\${char}`);
}

function buildNameLookupFilter(tokens: string[]): string {
  const escapedTokens = tokens.map((token) => escapeOrFilterValue(token));
  const firstToken = escapedTokens[0] ?? '';
  const lastToken = escapedTokens[escapedTokens.length - 1] ?? '';
  const aggregatePattern = `%${escapedTokens.join('%')}%`;
  const filters = new Set<string>();

  if (firstToken) {
    filters.add(`first_name.ilike.%${firstToken}%`);
    filters.add(`nickname.ilike.%${firstToken}%`);
  }

  if (lastToken && lastToken !== firstToken) {
    filters.add(`last_name.ilike.%${lastToken}%`);
  }

  filters.add(`full_name.ilike.${aggregatePattern}`);

  if (firstToken && lastToken && tokens.length >= 2) {
    filters.add(
      `and(first_name.not.is.null,last_name.not.is.null,first_name.ilike.%${firstToken}%,last_name.ilike.%${lastToken}%)`,
    );
    filters.add(
      `and(nickname.not.is.null,last_name.not.is.null,nickname.ilike.%${firstToken}%,last_name.ilike.%${lastToken}%)`,
    );
  }

  return Array.from(filters).join(',');
}

function hasOrderedTokenMatch(candidate: string, search: string): boolean {
  const candidateTokens = tokenizeName(candidate);
  const searchTokens = tokenizeName(search);

  if (searchTokens.length === 0 || candidateTokens.length === 0) {
    return false;
  }

  let candidateIndex = 0;
  for (const searchToken of searchTokens) {
    while (
      candidateIndex < candidateTokens.length &&
      candidateTokens[candidateIndex] !== searchToken
    ) {
      candidateIndex += 1;
    }

    if (candidateIndex === candidateTokens.length) {
      return false;
    }

    candidateIndex += 1;
  }

  return true;
}

function readString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function getLastInitial(value: string | null): string | null {
  const normalizedValue = readString(value).trim();
  if (!normalizedValue) {
    return null;
  }

  return normalizedValue.charAt(0).toUpperCase();
}

function maskFirstName(firstName: string | null): string | null {
  if (!firstName) {
    return null;
  }

  const trimmedFirstName = firstName.trim();
  if (trimmedFirstName.length === 0) {
    return null;
  }

  const nameParts = trimmedFirstName.split(' ');
  const maskedParts = nameParts.map((part) => {
    if (part.length <= 2) {
      return part.charAt(0) + '*'.repeat(part.length - 1);
    }
    return part.substring(0, 2) + '*'.repeat(part.length - 2);
  });

  return maskedParts.join(' ');
}

export function toProfile(
  row: UserLookupRow | null,
  memberToken: string | null,
): MemberLookupProfile | null {
  if (!row || !memberToken) return null;
  return {
    member_token: memberToken,
    role: readString(row.role),
    first_name: maskFirstName(row.first_name),
    last_initial: getLastInitial(row.last_name),
    avatar_object_key: row.avatar_object_key,
  };
}

export async function findUserByMemberId(
  supabase: SupabaseClient,
  memberId: string,
): Promise<UserLookupRow | null> {
  const { data } = await supabase
    .from('users')
    .select(USER_LOOKUP_COLUMNS)
    .eq('is_active', true)
    .eq('member_id', memberId)
    .maybeSingle();

  return data as UserLookupRow | null;
}

export async function findUserByNameOrNickname(
  supabase: SupabaseClient,
  normalizedSearchValue: string,
): Promise<{ data: UserLookupRow | null; error: string | null }> {
  const searchTokens = tokenizeName(normalizedSearchValue);
  if (searchTokens.length === 0) {
    return { data: null, error: null };
  }

  const nameFilter = buildNameLookupFilter(searchTokens);

  const { data: users, error } = await supabase
    .from('users')
    .select(USER_LOOKUP_COLUMNS)
    .eq('is_active', true)
    .not('last_name', 'is', null)
    .or(nameFilter)
    .limit(200);

  if (error) {
    return { data: null, error: error.message };
  }

  const matches = ((users ?? []) as UserLookupRow[]).filter((user: UserLookupRow) => {
    const firstNameWithLastName = normalizeName(`${user.first_name ?? ''} ${user.last_name ?? ''}`);
    const nicknameWithLastName = normalizeName(`${user.nickname ?? ''} ${user.last_name ?? ''}`);

    return (
      firstNameWithLastName.includes(normalizedSearchValue) ||
      nicknameWithLastName.includes(normalizedSearchValue) ||
      hasOrderedTokenMatch(firstNameWithLastName, normalizedSearchValue) ||
      hasOrderedTokenMatch(nicknameWithLastName, normalizedSearchValue)
    );
  });

  return {
    data: matches.length === 1 ? matches[0] : null,
    error: null,
  };
}
