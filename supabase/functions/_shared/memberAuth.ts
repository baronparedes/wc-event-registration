import type { SupabaseClient } from '@supabase/supabase-js';

import { AUTH } from './constants.ts';
import type { Database } from './database.types.ts';

export type MemberAuthFailureReason = 'unauthenticated' | 'kiosk' | 'not_a_member';

export type VerifiedMemberResolution =
  | {
      isVerifiedMember: true;
      authUserId: string;
      userId: string;
      memberId: string;
      email: string;
    }
  | {
      isVerifiedMember: false;
      authReason: MemberAuthFailureReason;
    };

export function isSignedInMembersOnlyForm(
  form: { audience?: unknown } | null | undefined,
): boolean {
  return form?.audience === 'signed_in_members';
}

export function isSignedInMembersOnlyEvent(
  event: { metadata?: unknown } | null | undefined,
): boolean {
  const metadata = event?.metadata;
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) {
    return false;
  }
  return (metadata as Record<string, unknown>).public_registration_access === 'signed_in_members';
}

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith(AUTH.bearerPrefix)) {
    return null;
  }

  const token = authHeader.slice(AUTH.bearerPrefix.length).trim();
  return token.length > 0 ? token : null;
}

/**
 * Verifies whether the caller is a signed-in, non-kiosk user with a linked
 * member record (`public.users.member_id`), matching the Long Leave Request rule.
 */
export async function resolveVerifiedMember(
  req: Request,
  client: SupabaseClient<Database>,
): Promise<VerifiedMemberResolution> {
  const token = extractBearerToken(req);
  if (!token) {
    return { isVerifiedMember: false, authReason: 'unauthenticated' };
  }

  const { data: authData, error: authError } = await client.auth.getUser(token);
  const authUser = authData?.user ?? null;
  const authUserId = authUser?.id ?? null;
  const normalizedEmail = authUser?.email?.trim().toLowerCase() ?? null;

  if (authError || !authUserId || !normalizedEmail) {
    return { isVerifiedMember: false, authReason: 'unauthenticated' };
  }

  const { data: adminRow, error: adminError } = await client
    .from('admins')
    .select('role')
    .eq('auth_user_id', authUserId)
    .maybeSingle();

  if (adminError) {
    console.error('[memberAuth] Failed to check admin role:', adminError.message);
    return { isVerifiedMember: false, authReason: 'unauthenticated' };
  }

  if (adminRow?.role === 'kiosk') {
    return { isVerifiedMember: false, authReason: 'kiosk' };
  }

  const { data: userRow, error: userError } = await client
    .from('users')
    .select('id, member_id, email')
    .ilike('email', normalizedEmail)
    .maybeSingle();

  if (userError) {
    console.error('[memberAuth] Failed to check member profile:', userError.message);
    return { isVerifiedMember: false, authReason: 'not_a_member' };
  }

  const memberId = typeof userRow?.member_id === 'string' ? userRow.member_id.trim() : '';
  if (!userRow?.id || memberId.length === 0) {
    return { isVerifiedMember: false, authReason: 'not_a_member' };
  }

  return {
    isVerifiedMember: true,
    authUserId,
    userId: userRow.id,
    memberId,
    email: normalizedEmail,
  };
}
