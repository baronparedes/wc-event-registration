export type AuditLogSource = 'trigger' | 'edge_function' | 'cron' | 'system';

export type AuditBadgeVariant = 'default' | 'secondary' | 'accent' | 'destructive' | 'outline';

export interface AdminAuditLogItem {
  id: string;
  admin_id: string | null;
  actor_auth_user_id: string | null;
  actor_email: string | null;
  actor_role: string | null;
  actor_name: string | null;
  actor_avatar_object_key: string | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  request_id: string | null;
  source: AuditLogSource;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface AdminAuditLogsCursor {
  createdAt: string;
  id: string;
}

export interface AdminAuditLogsPageResult {
  items: AdminAuditLogItem[];
  nextCursor: AdminAuditLogsCursor | null;
}

export interface AdminAuditLogsFilters {
  search?: string;
  action?: string;
  resourceType?: string;
  resourceId?: string;
  actorEmail?: string;
  source?: AuditLogSource | '';
  requestId?: string;
  dateFrom?: string;
  dateTo?: string;
}

export interface AdminAuditFacetActor {
  email: string;
  name: string | null;
  role: string | null;
  avatar_object_key: string | null;
}

export interface AdminAuditLogFacets {
  actions: string[];
  resource_types: string[];
  actors: AdminAuditFacetActor[];
}

export interface AuditDiffEntry {
  path: string;
  before: unknown;
  after: unknown;
}

export interface AuditActionMeta {
  label: string;
  category:
    | 'security'
    | 'governance'
    | 'export'
    | 'broadcast'
    | 'settings'
    | 'recruitment'
    | 'members'
    | 'events'
    | 'forms'
    | 'attendance'
    | 'services';
  variant: AuditBadgeVariant;
}
