import { createEdgeFunctionCaller, supabase } from '@/lib/infrastructure';

import type {
  ActiveRoleCount,
  AppAccessEvent,
  AppAccessTargetMember,
  BulkSetAppAccessParams,
  ConnectedApp,
  ConnectedAppKey,
  IssueAppAuthCodePayload,
  IssueAppAuthCodeResponse,
  ManageConnectedAppPayload,
  ManageConnectedAppResponse,
  MemberAppAccessItem,
  MyConnectedApp,
  ReconcileMemberRow,
  UpsertMemberAppAccessParams,
} from './types';

export const callManageConnectedApp = createEdgeFunctionCaller<
  ManageConnectedAppPayload,
  ManageConnectedAppResponse
>('manage-connected-app');

export const callIssueAppAuthCode = createEdgeFunctionCaller<
  IssueAppAuthCodePayload,
  IssueAppAuthCodeResponse
>('issue-app-auth-code');

export async function fetchConnectedApps(): Promise<ConnectedApp[]> {
  const { data, error } = await supabase
    .from('connected_apps')
    .select('*')
    .order('name', { ascending: true });

  if (error) {
    throw new Error(`Failed to fetch connected apps: ${error.message}`);
  }

  return (data ?? []) as ConnectedApp[];
}

export async function fetchConnectedAppKeys(appSlug: string): Promise<ConnectedAppKey[]> {
  const { data, error } = await supabase
    .from('connected_app_keys')
    .select('id, app_slug, key_prefix, label, created_by, created_at, last_used_at, revoked_at')
    .eq('app_slug', appSlug)
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(`Failed to fetch API keys: ${error.message}`);
  }

  return (data ?? []) as ConnectedAppKey[];
}

export async function fetchAppAccessEventsPage(params: {
  appSlug?: string;
  offset?: number;
  pageSize?: number;
}): Promise<{ items: AppAccessEvent[]; totalCount: number }> {
  const offset = params.offset ?? 0;
  const pageSize = params.pageSize ?? 25;

  let query = supabase
    .from('app_access_events')
    .select(
      '*, member:users!app_access_events_user_id_fkey(full_name, email, member_id, avatar_object_key)',
      { count: 'exact' },
    )
    .order('created_at', { ascending: false })
    .range(offset, offset + pageSize - 1);

  if (params.appSlug && params.appSlug !== 'all') {
    query = query.eq('app_slug', params.appSlug);
  }

  const { data, error, count } = await query;

  if (error) {
    throw new Error(`Failed to fetch app access activity: ${error.message}`);
  }

  const items = (data ?? []) as AppAccessEvent[];
  return {
    items,
    totalCount: typeof count === 'number' ? count : offset + items.length,
  };
}

export async function fetchMemberAppAccess(userId: string): Promise<MemberAppAccessItem[]> {
  const { data, error } = await supabase.rpc('get_member_app_access', {
    p_user_id: userId,
  });

  if (error) {
    throw new Error(`Failed to fetch member connected apps: ${error.message}`);
  }

  return (data ?? []) as MemberAppAccessItem[];
}

export async function upsertMemberAppAccess(params: UpsertMemberAppAccessParams): Promise<void> {
  const { error } = await supabase.from('app_access_grants').upsert(
    {
      user_id: params.userId,
      app_slug: params.appSlug,
      enabled: params.enabled,
      roles: params.roles,
      expires_at: params.expiresAt,
      updated_by: params.updatedBy ?? null,
    },
    { onConflict: 'user_id,app_slug' },
  );

  if (error) {
    throw new Error(`Failed to update member app access: ${error.message}`);
  }
}

export async function bulkSetAppAccess(params: BulkSetAppAccessParams): Promise<number> {
  const { data, error } = await supabase.rpc('bulk_set_app_access', {
    p_app_slug: params.appSlug,
    p_user_ids: params.userIds,
    p_enabled: params.enabled,
    p_roles: params.roles ?? null,
    p_expires_at: params.expiresAt ?? null,
  });

  if (error) {
    throw new Error(`Failed to bulk update app access: ${error.message}`);
  }

  return typeof data === 'number' ? data : 0;
}

export async function reconcileAppMembers(
  appSlug: string,
  emails: string[],
): Promise<ReconcileMemberRow[]> {
  const { data, error } = await supabase.rpc('reconcile_app_members', {
    p_app_slug: appSlug,
    p_emails: emails,
  });

  if (error) {
    throw new Error(`Failed to reconcile member emails: ${error.message}`);
  }

  return (data ?? []) as ReconcileMemberRow[];
}

export function buildConnectedAppLaunchUrl(launchUrl: string | null | undefined): string | null {
  const trimmed = launchUrl?.trim() ?? '';
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    url.searchParams.set('sso', 'welcome-hub');
    return url.toString();
  } catch {
    return trimmed;
  }
}

export async function fetchMyConnectedApps(): Promise<MyConnectedApp[]> {
  const { data, error } = await supabase.rpc('get_my_connected_apps');

  if (error) {
    throw new Error(`Failed to fetch your connected apps: ${error.message}`);
  }

  return (data ?? []) as MyConnectedApp[];
}

function escapePostgrestFilterValue(value: string): string {
  return value.replace(/[,%_]/g, (char) => `\\${char}`);
}

export async function searchActiveMembersForAppAccess(
  searchTerm: string,
  limit = 15,
): Promise<AppAccessTargetMember[]> {
  const trimmed = searchTerm.trim();

  let query = supabase
    .from('users')
    .select('id, full_name, nickname, email, member_id, role, avatar_object_key')
    .eq('is_active', true)
    .order('full_name', { ascending: true })
    .limit(limit);

  if (trimmed.length > 0) {
    const escaped = escapePostgrestFilterValue(trimmed);
    query = query.or(
      `full_name.ilike.%${escaped}%,nickname.ilike.%${escaped}%,email.ilike.%${escaped}%,member_id.ilike.%${escaped}%`,
    );
  }

  const { data, error } = await query;

  if (error) {
    throw new Error(`Failed to search active members: ${error.message}`);
  }

  return (data ?? []) as AppAccessTargetMember[];
}

export async function fetchActiveMemberRoleCounts(): Promise<ActiveRoleCount[]> {
  const { data, error } = await supabase
    .from('users')
    .select('role')
    .eq('is_active', true)
    .not('role', 'is', null)
    .neq('role', '');

  if (error) {
    throw new Error(`Failed to fetch member roles: ${error.message}`);
  }

  const counts = new Map<string, number>();
  for (const row of (data ?? []) as Array<{ role: string | null }>) {
    const normalized = row.role?.trim();
    if (!normalized) continue;
    counts.set(normalized, (counts.get(normalized) ?? 0) + 1);
  }

  return Array.from(counts.entries())
    .map(([role, count]) => ({ role, count }))
    .sort((a, b) => a.role.localeCompare(b.role));
}

export async function fetchActiveMembersByRoles(roles: string[]): Promise<AppAccessTargetMember[]> {
  if (roles.length === 0) {
    return [];
  }

  const { data, error } = await supabase
    .from('users')
    .select('id, full_name, nickname, email, member_id, role, avatar_object_key')
    .eq('is_active', true)
    .in('role', roles)
    .order('full_name', { ascending: true });

  if (error) {
    throw new Error(`Failed to fetch members by role: ${error.message}`);
  }

  return (data ?? []) as AppAccessTargetMember[];
}
