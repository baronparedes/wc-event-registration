export interface ConnectedApp {
  slug: string;
  name: string;
  description: string;
  icon_url: string | null;
  launch_url: string | null;
  redirect_urls: string[];
  allowed_roles: string[];
  webhook_url: string | null;
  webhook_secret_vault_name: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ConnectedAppKey {
  id: string;
  app_slug: string;
  key_prefix: string;
  label: string;
  created_by: string | null;
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
}

export interface MemberAppAccessItem {
  app_slug: string;
  app_name: string;
  app_description: string;
  app_is_active: boolean;
  allowed_roles: string[];
  grant_id: string | null;
  enabled: boolean;
  roles: string[];
  expires_at: string | null;
  updated_by: string | null;
  updated_at: string | null;
}

export interface MyConnectedApp {
  slug: string;
  name: string;
  description: string;
  icon_url: string | null;
  launch_url: string | null;
  roles: string[];
  expires_at: string | null;
}

export interface AppAccessEventMember {
  full_name: string;
  email: string | null;
  member_id: string;
  avatar_object_key: string | null;
}

export interface AppAccessEvent {
  id: string;
  app_slug: string;
  auth_user_id: string | null;
  user_id: string | null;
  event: 'code_issued' | 'exchange' | 'check' | 'webhook_sent' | 'webhook_failed';
  result: string;
  reason: string | null;
  request_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
  member?: AppAccessEventMember | null;
}

export interface ReconcileMemberRow {
  email: string;
  status: 'matched' | 'no_match' | 'ambiguous' | 'inactive';
  user_id: string | null;
  member_id: string | null;
  full_name: string | null;
  avatar_object_key: string | null;
  currently_enabled: boolean;
}

export type ManageConnectedAppPayload =
  | {
      action: 'create';
      slug: string;
      name: string;
      description?: string;
      icon_url?: string | null;
      launch_url?: string | null;
      redirect_urls?: string[];
      allowed_roles?: string[];
      webhook_url?: string | null;
      webhook_secret_vault_name?: string | null;
      is_active?: boolean;
    }
  | {
      action: 'update';
      slug: string;
      name?: string;
      description?: string;
      icon_url?: string | null;
      launch_url?: string | null;
      redirect_urls?: string[];
      allowed_roles?: string[];
      webhook_url?: string | null;
      webhook_secret_vault_name?: string | null;
      is_active?: boolean;
    }
  | {
      action: 'create_key';
      app_slug: string;
      label?: string;
    }
  | {
      action: 'revoke_key';
      app_slug: string;
      key_id: string;
    }
  | {
      action: 'unlink_member_auth';
      user_id: string;
    };

export interface ManageConnectedAppResponse {
  success: boolean;
  app?: ConnectedApp;
  key?: ConnectedAppKey;
  plaintext_key?: string;
  unlinked?: boolean;
  user_id?: string;
  error?: string;
}

export interface IssueAppAuthCodePayload {
  app_slug: string;
  redirect_uri: string;
  action: 'inspect' | 'connect' | 'issue';
}

export interface IssueAppAuthCodeResponse {
  success: boolean;
  version: 'v1';
  app?: {
    slug: string;
    name: string;
    description: string;
    icon_url: string | null;
  };
  already_linked?: boolean;
  code?: string;
  expires_in_seconds?: number;
  error?: string;
}

export interface UpsertMemberAppAccessParams {
  userId: string;
  appSlug: string;
  enabled: boolean;
  roles: string[];
  expiresAt: string | null;
  updatedBy?: string | null;
}

export interface BulkSetAppAccessParams {
  appSlug: string;
  userIds: string[];
  enabled: boolean;
  roles?: string[] | null;
  expiresAt?: string | null;
}

export interface AppAccessTargetMember {
  id: string;
  full_name: string;
  nickname: string | null;
  email: string | null;
  member_id: string;
  role: string | null;
  avatar_object_key: string | null;
}

export interface ActiveRoleCount {
  role: string;
  count: number;
}
