import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database } from './database.types.ts';

function splitRoleTokens(rawRoleValue: string): string[] {
  return rawRoleValue
    .split(/[,;|/]/)
    .map((token) => token.trim().toLowerCase())
    .filter((token) => token.length > 0);
}

/**
 * Checks whether a user's `role` string (which may hold a single role or a delimited list
 * such as `"Prayer Coach, OIC"`) matches any of the target role names by exact token match.
 */
export function hasMatchingRoleToken(
  rawRoleValue: string | null | undefined,
  targetRoles: Iterable<string>,
): boolean {
  if (!rawRoleValue) {
    return false;
  }

  const normalizedTargets = new Set<string>();
  for (const role of targetRoles) {
    const trimmed = role.trim().toLowerCase();
    if (trimmed.length > 0) {
      normalizedTargets.add(trimmed);
    }
  }

  if (normalizedTargets.size === 0) {
    return false;
  }

  const trimmedFull = rawRoleValue.trim().toLowerCase();
  if (normalizedTargets.has(trimmedFull)) {
    return true;
  }

  return splitRoleTokens(rawRoleValue).some((token) => normalizedTargets.has(token));
}

function escapePostgrestIlikeTerm(term: string): string {
  return term.replace(/[\\%_,"()]/g, '');
}

/**
 * Resolves verified email addresses for specified volunteer/auth roles.
 * Queries both public.users (active member volunteer roles, pushed down via PostgREST `.or` filter
 * and verified with exact role token matching) and public.admins (admin auth roles, resolved in parallel).
 */
export async function resolveRoleEmails(
  supabase: SupabaseClient<Database>,
  roles: string[],
): Promise<string[]> {
  const normalizedRoles = Array.from(
    new Set(roles.map((role) => role.trim()).filter((role) => role.length > 0)),
  );
  if (normalizedRoles.length === 0) {
    return [];
  }

  const normalizedLowerSet = new Set(normalizedRoles.map((role) => role.toLowerCase()));
  const emailSet = new Set<string>();

  // 1. Active members matching role in public.users (filter pushed down to Postgres)
  const ilikeClauses = normalizedRoles
    .map((role) => escapePostgrestIlikeTerm(role))
    .filter((escaped) => escaped.length > 0)
    .map((escaped) => `role.ilike.%${escaped}%`);

  if (ilikeClauses.length > 0) {
    const { data: memberRows } = await supabase
      .from('users')
      .select('email, role')
      .eq('is_active', true)
      .not('email', 'is', null)
      .not('role', 'is', null)
      .or(ilikeClauses.join(','));

    if (Array.isArray(memberRows)) {
      memberRows.forEach((u) => {
        if (!u.email || !u.role) return;
        if (hasMatchingRoleToken(u.role, normalizedLowerSet)) {
          emailSet.add(u.email.trim().toLowerCase());
        }
      });
    }
  }

  // 2. Admins matching role (case-insensitive variants + exact slugs, resolved concurrently)
  const adminRoleCandidates = Array.from(new Set([...normalizedRoles, ...normalizedLowerSet]));
  const { data: adminRows } = await supabase
    .from('admins')
    .select('auth_user_id')
    .in('role', adminRoleCandidates);

  const authUserIds = Array.from(
    new Set(
      (Array.isArray(adminRows) ? adminRows : [])
        .map((admin) => admin.auth_user_id)
        .filter((id): id is string => typeof id === 'string' && id.length > 0),
    ),
  );

  if (authUserIds.length > 0) {
    const results = await Promise.allSettled(
      authUserIds.map((authUserId) => supabase.auth.admin.getUserById(authUserId)),
    );

    for (const result of results) {
      if (result.status === 'fulfilled') {
        const email = result.value.data?.user?.email?.trim().toLowerCase();
        if (!result.value.error && email) {
          emailSet.add(email);
        }
      }
    }
  }

  return Array.from(emailSet);
}
