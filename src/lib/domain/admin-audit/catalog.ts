import { ROUTE_PATHS } from '@/config/constants/routes';

import type { AuditActionMeta, AuditBadgeVariant, AuditDiffEntry, AuditLogSource } from './types';

export function formatAuditSlugLabel(slug: string): string {
  if (!slug) return 'Unknown';
  return slug
    .trim()
    .split(/[_-]+/)
    .filter(Boolean)
    .map((word) => {
      const lower = word.toLowerCase();
      if (lower === 'csv') return 'CSV';
      if (lower === 'rbac') return 'RBAC';
      if (lower === 'id') return 'ID';
      if (lower === 'api') return 'API';
      if (lower === 'dgroup') return 'DGroup';
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(' ');
}

export const AUDIT_ACTION_CATALOG: Record<string, AuditActionMeta> = {
  // Security, RBAC & Connected Apps
  assign_admin_role: { label: 'Assign Admin Role', category: 'security', variant: 'accent' },
  update_admin_role: { label: 'Update Admin Role', category: 'security', variant: 'accent' },
  revoke_admin_role: { label: 'Revoke Admin Role', category: 'security', variant: 'destructive' },
  rbac_role_created: { label: 'Create RBAC Role', category: 'security', variant: 'default' },
  rbac_role_updated: { label: 'Update RBAC Role', category: 'security', variant: 'accent' },
  rbac_role_deleted: { label: 'Delete RBAC Role', category: 'security', variant: 'destructive' },
  create_rbac_role: { label: 'Create RBAC Role', category: 'security', variant: 'default' },
  update_rbac_role: { label: 'Update RBAC Role', category: 'security', variant: 'accent' },
  delete_rbac_role: { label: 'Delete RBAC Role', category: 'security', variant: 'destructive' },
  grant_app_access: { label: 'Grant App Access', category: 'security', variant: 'default' },
  update_app_access: { label: 'Update App Access', category: 'security', variant: 'secondary' },
  revoke_app_access: { label: 'Revoke App Access', category: 'security', variant: 'destructive' },
  create_connected_app: { label: 'Create Connected App', category: 'security', variant: 'default' },
  update_connected_app: {
    label: 'Update Connected App',
    category: 'security',
    variant: 'secondary',
  },
  delete_connected_app: {
    label: 'Delete Connected App',
    category: 'security',
    variant: 'destructive',
  },
  create_connected_app_key: {
    label: 'Issue Connected App Key',
    category: 'security',
    variant: 'accent',
  },
  revoke_connected_app_key: {
    label: 'Revoke Connected App Key',
    category: 'security',
    variant: 'destructive',
  },

  // Governance & Approvals
  approve_request: { label: 'Approve Request', category: 'governance', variant: 'default' },
  decline_request: { label: 'Decline Request', category: 'governance', variant: 'destructive' },
  delegate_approval_request: {
    label: 'Delegate Approval',
    category: 'governance',
    variant: 'accent',
  },

  // Broadcasts
  send_broadcast_notification: {
    label: 'Send Broadcast',
    category: 'broadcast',
    variant: 'accent',
  },

  // PII & Report Exports
  export_registrations_csv: {
    label: 'Export Registrations CSV',
    category: 'export',
    variant: 'accent',
  },
  export_registration_names: {
    label: 'Export Registration Names',
    category: 'export',
    variant: 'outline',
  },
  export_attendance_csv: {
    label: 'Export Attendance CSV',
    category: 'export',
    variant: 'accent',
  },
  export_unregistered_members_csv: {
    label: 'Export Unregistered Members CSV',
    category: 'export',
    variant: 'accent',
  },
  download_attendance_csv: {
    label: 'Download Service Attendance CSV',
    category: 'export',
    variant: 'accent',
  },
  export_excused_members_email: {
    label: 'Email Excused Members CSV',
    category: 'export',
    variant: 'secondary',
  },
  export_audit_logs_csv: {
    label: 'Export Audit Logs CSV',
    category: 'export',
    variant: 'accent',
  },

  // Settings & Templates
  create_app_setting: { label: 'Create System Setting', category: 'settings', variant: 'default' },
  update_app_setting: { label: 'Update System Setting', category: 'settings', variant: 'accent' },
  delete_app_setting: {
    label: 'Delete System Setting',
    category: 'settings',
    variant: 'destructive',
  },
  create_email_template: {
    label: 'Create Email Template',
    category: 'settings',
    variant: 'default',
  },
  update_email_template: {
    label: 'Update Email Template',
    category: 'settings',
    variant: 'accent',
  },
  delete_email_template: {
    label: 'Delete Email Template',
    category: 'settings',
    variant: 'destructive',
  },
  create_attendance_settings: {
    label: 'Create Attendance Settings',
    category: 'settings',
    variant: 'default',
  },
  update_attendance_settings: {
    label: 'Update Attendance Settings',
    category: 'settings',
    variant: 'accent',
  },
  create_service_exception_date: {
    label: 'Add Service Exception Date',
    category: 'settings',
    variant: 'default',
  },
  update_service_exception_date: {
    label: 'Update Service Exception Date',
    category: 'settings',
    variant: 'secondary',
  },
  delete_service_exception_date: {
    label: 'Remove Service Exception Date',
    category: 'settings',
    variant: 'destructive',
  },

  // Recruitment
  create_recruitment_applicant: {
    label: 'Create Applicant',
    category: 'recruitment',
    variant: 'default',
  },
  update_recruitment_applicant: {
    label: 'Update Applicant',
    category: 'recruitment',
    variant: 'outline',
  },
  archive_recruitment_applicant: {
    label: 'Archive Applicant',
    category: 'recruitment',
    variant: 'destructive',
  },
  restore_recruitment_applicant: {
    label: 'Restore Applicant',
    category: 'recruitment',
    variant: 'secondary',
  },
  deploy_recruitment_applicant: {
    label: 'Deploy Applicant',
    category: 'recruitment',
    variant: 'default',
  },
  override_recruitment_endorsement: {
    label: 'Override Endorsement',
    category: 'recruitment',
    variant: 'accent',
  },
  override_dgroup_endorsement_fill_out: {
    label: 'Override Endorsement Fill-Out',
    category: 'recruitment',
    variant: 'accent',
  },
  change_recruitment_dgroup_leader: {
    label: 'Change DGroup Leader',
    category: 'recruitment',
    variant: 'accent',
  },
  resend_recruitment_endorsement: {
    label: 'Resend Endorsement Email',
    category: 'recruitment',
    variant: 'outline',
  },
  repeat_recruitment_stage: {
    label: 'Repeat Recruitment Stage',
    category: 'recruitment',
    variant: 'secondary',
  },
  cancel_recruitment_schedule: {
    label: 'Cancel Stage Schedule',
    category: 'recruitment',
    variant: 'outline',
  },
  batch_complete_recruitment_step: {
    label: 'Batch Complete Step',
    category: 'recruitment',
    variant: 'default',
  },
  batch_schedule_orientation: {
    label: 'Batch Schedule Orientation',
    category: 'recruitment',
    variant: 'secondary',
  },
  bulk_import_recruitment_applications: {
    label: 'Bulk Import Applicants',
    category: 'recruitment',
    variant: 'accent',
  },

  // Members
  create_member: { label: 'Create Member', category: 'members', variant: 'default' },
  update_member: { label: 'Update Member', category: 'members', variant: 'outline' },
  soft_delete_member: { label: 'Deactivate Member', category: 'members', variant: 'destructive' },
  restore_member: { label: 'Restore Member', category: 'members', variant: 'secondary' },
  update_member_id: { label: 'Update Member RFID / ID', category: 'members', variant: 'accent' },
  bulk_upsert_members: { label: 'Bulk Import Members', category: 'members', variant: 'accent' },
  sync_members_sheet: { label: 'Sync Members Sheet', category: 'members', variant: 'secondary' },
  sync_disabled_members_to_sheet: {
    label: 'Sync Disabled Members Sheet',
    category: 'members',
    variant: 'secondary',
  },
  member_reactivation_started: {
    label: 'Start Member Reactivation',
    category: 'members',
    variant: 'secondary',
  },
  member_reactivation_bypass: {
    label: 'Direct Member Reactivation',
    category: 'members',
    variant: 'accent',
  },

  // Events & Registrations
  create_event: { label: 'Create Event', category: 'events', variant: 'default' },
  update_event: { label: 'Update Event', category: 'events', variant: 'outline' },
  publish_event: { label: 'Publish Event', category: 'events', variant: 'default' },
  archive_event: { label: 'Archive Event', category: 'events', variant: 'secondary' },
  delete_event: { label: 'Delete Event', category: 'events', variant: 'destructive' },
  duplicate_event: { label: 'Duplicate Event', category: 'events', variant: 'secondary' },
  create_event_field: { label: 'Add Event Field', category: 'events', variant: 'outline' },
  update_event_field: { label: 'Update Event Field', category: 'events', variant: 'outline' },
  delete_event_field: { label: 'Delete Event Field', category: 'events', variant: 'destructive' },
  cancel_registration: {
    label: 'Cancel Registration',
    category: 'events',
    variant: 'destructive',
  },
  reactivate_registration: {
    label: 'Reactivate Registration',
    category: 'events',
    variant: 'secondary',
  },
  cancel_public_registration: {
    label: 'Cancel Public Registration',
    category: 'events',
    variant: 'destructive',
  },
  reactivate_public_registration: {
    label: 'Reactivate Public Registration',
    category: 'events',
    variant: 'secondary',
  },
  bulk_upsert_registrations: {
    label: 'Bulk Import Registrations',
    category: 'events',
    variant: 'accent',
  },
  bulk_upsert_public_registrations: {
    label: 'Bulk Import Public Registrations',
    category: 'events',
    variant: 'accent',
  },

  // Forms
  create_form: { label: 'Create Form', category: 'forms', variant: 'default' },
  update_form: { label: 'Update Form', category: 'forms', variant: 'outline' },
  publish_form: { label: 'Publish Form', category: 'forms', variant: 'default' },
  archive_form: { label: 'Archive Form', category: 'forms', variant: 'secondary' },
  delete_form: { label: 'Delete Form', category: 'forms', variant: 'destructive' },
  duplicate_form: { label: 'Duplicate Form', category: 'forms', variant: 'secondary' },
  create_form_field: { label: 'Add Form Field', category: 'forms', variant: 'outline' },
  update_form_field: { label: 'Update Form Field', category: 'forms', variant: 'outline' },
  delete_form_field: { label: 'Delete Form Field', category: 'forms', variant: 'destructive' },

  // Attendance & Services
  bulk_upsert_attendance_answers: {
    label: 'Bulk Import Event Attendance',
    category: 'attendance',
    variant: 'accent',
  },
  sync_kiosk_attendance: {
    label: 'Sync Kiosk Attendance',
    category: 'attendance',
    variant: 'secondary',
  },
  upsert_attendance_saved_view: {
    label: 'Save Attendance View',
    category: 'attendance',
    variant: 'outline',
  },
  delete_attendance_saved_view: {
    label: 'Delete Attendance View',
    category: 'attendance',
    variant: 'destructive',
  },
  create_attendance_field: {
    label: 'Add Attendance Field',
    category: 'attendance',
    variant: 'outline',
  },
  update_attendance_field: {
    label: 'Update Attendance Field',
    category: 'attendance',
    variant: 'outline',
  },
  delete_attendance_field: {
    label: 'Delete Attendance Field',
    category: 'attendance',
    variant: 'destructive',
  },
  bulk_upsert_service_attendance: {
    label: 'Bulk Import Service Attendance',
    category: 'services',
    variant: 'accent',
  },
  create_service_layout: {
    label: 'Create Service Layout',
    category: 'services',
    variant: 'default',
  },
  update_service_layout: {
    label: 'Update Service Layout',
    category: 'services',
    variant: 'outline',
  },
  delete_service_layout: {
    label: 'Delete Service Layout',
    category: 'services',
    variant: 'destructive',
  },
};

export const AUDIT_RESOURCE_TYPE_LABELS: Record<string, string> = {
  event: 'Event',
  event_field: 'Event Field',
  form: 'Form',
  form_field: 'Form Field',
  member: 'Member',
  registration: 'Registration',
  public_registration: 'Public Registration',
  attendance: 'Event Attendance',
  attendance_field: 'Attendance Field',
  attendance_saved_view: 'Attendance Saved View',
  attendance_settings: 'Attendance Settings',
  service_attendance: 'Service Attendance',
  service_layout: 'Service Layout',
  service_exception_date: 'Service Exception Date',
  admin_role: 'Admin Role',
  rbac_role: 'RBAC Role',
  connected_app: 'Connected App',
  connected_app_key: 'Connected App Key',
  approval_request: 'Approval Request',
  broadcast: 'Broadcast Notification',
  export: 'Data Export',
  app_settings: 'System Settings',
  email_template: 'Email Template',
  recruitment_application: 'Recruitment Applicant',
  recruitment: 'Recruitment Pipeline',
  audit_logs: 'Audit Logs',
};

export const AUDIT_SOURCE_META: Record<
  AuditLogSource,
  { label: string; variant: AuditBadgeVariant }
> = {
  trigger: { label: 'DB Trigger', variant: 'outline' },
  edge_function: { label: 'Edge Function', variant: 'secondary' },
  cron: { label: 'Cron Job', variant: 'accent' },
  system: { label: 'System Sync', variant: 'outline' },
};

export function getAuditActionMeta(action: string): AuditActionMeta {
  const existing = AUDIT_ACTION_CATALOG[action];
  if (existing) return existing;

  let variant: AuditBadgeVariant = 'outline';
  if (
    action.startsWith('delete_') ||
    action.startsWith('revoke_') ||
    action.startsWith('cancel_')
  ) {
    variant = 'destructive';
  } else if (action.startsWith('create_') || action.startsWith('publish_')) {
    variant = 'default';
  } else if (action.startsWith('export_') || action.startsWith('bulk_')) {
    variant = 'accent';
  }

  return {
    label: formatAuditSlugLabel(action),
    category: 'settings',
    variant,
  };
}

export function getAuditResourceTypeLabel(resourceType: string): string {
  return AUDIT_RESOURCE_TYPE_LABELS[resourceType] ?? formatAuditSlugLabel(resourceType);
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function resolveAuditResourceRoute(
  resourceType: string,
  resourceId: string | null,
  metadata?: Record<string, unknown>,
): string | null {
  const metaEventId = typeof metadata?.event_id === 'string' ? metadata.event_id : null;
  const metaFormId = typeof metadata?.form_id === 'string' ? metadata.form_id : null;

  switch (resourceType) {
    case 'event':
      return resourceId && UUID_REGEX.test(resourceId)
        ? `/admin/events/${resourceId}`
        : ROUTE_PATHS.adminEvents;
    case 'event_field':
      return metaEventId && UUID_REGEX.test(metaEventId)
        ? `/admin/events/${metaEventId}/fields`
        : ROUTE_PATHS.adminEvents;
    case 'registration':
      if (
        metaEventId &&
        UUID_REGEX.test(metaEventId) &&
        resourceId &&
        UUID_REGEX.test(resourceId)
      ) {
        return `/admin/events/${metaEventId}/registrations/${resourceId}`;
      }
      return metaEventId && UUID_REGEX.test(metaEventId)
        ? `/admin/events/${metaEventId}/registrations`
        : null;
    case 'public_registration':
      if (
        metaEventId &&
        UUID_REGEX.test(metaEventId) &&
        resourceId &&
        UUID_REGEX.test(resourceId)
      ) {
        return `/admin/events/${metaEventId}/public-registrations/${resourceId}`;
      }
      return metaEventId && UUID_REGEX.test(metaEventId)
        ? `/admin/events/${metaEventId}/public-registrations`
        : null;
    case 'attendance':
    case 'attendance_saved_view':
      return metaEventId && UUID_REGEX.test(metaEventId)
        ? `/admin/events/${metaEventId}/attendance/data`
        : null;
    case 'attendance_field':
      return metaEventId && UUID_REGEX.test(metaEventId)
        ? `/admin/events/${metaEventId}/attendance/fields`
        : null;
    case 'form':
      return resourceId && UUID_REGEX.test(resourceId)
        ? `/admin/forms/${resourceId}`
        : ROUTE_PATHS.adminForms;
    case 'form_field':
      return metaFormId && UUID_REGEX.test(metaFormId)
        ? `/admin/forms/${metaFormId}/fields`
        : ROUTE_PATHS.adminForms;
    case 'member':
      return resourceId && UUID_REGEX.test(resourceId)
        ? `/admin/members/${resourceId}`
        : ROUTE_PATHS.adminMembers;
    case 'admin_role':
    case 'rbac_role':
      return ROUTE_PATHS.adminUserRoles;
    case 'connected_app':
    case 'connected_app_key':
      return ROUTE_PATHS.adminSettingsConnectedApps;
    case 'approval_request':
      return ROUTE_PATHS.adminApprovals;
    case 'broadcast':
      return ROUTE_PATHS.adminNotifications;
    case 'app_settings':
      return ROUTE_PATHS.adminSettingsSystem;
    case 'email_template':
      return ROUTE_PATHS.adminSettingsEmailTemplates;
    case 'recruitment_application':
    case 'recruitment':
      return ROUTE_PATHS.adminRecruitment;
    case 'service_attendance':
    case 'service_layout':
    case 'service_exception_date':
    case 'attendance_settings':
      return ROUTE_PATHS.adminServices;
    default:
      return null;
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isOldNewPair(value: Record<string, unknown>): boolean {
  const keys = Object.keys(value);
  return (
    keys.length <= 2 &&
    (Object.prototype.hasOwnProperty.call(value, 'old') ||
      Object.prototype.hasOwnProperty.call(value, 'new')) &&
    keys.every((k) => k === 'old' || k === 'new')
  );
}

export function extractAuditDiffEntries(
  metadata: Record<string, unknown> | null | undefined,
): AuditDiffEntry[] {
  if (!metadata || !isPlainObject(metadata.changed_fields)) {
    return [];
  }

  const entries: AuditDiffEntry[] = [];

  function walk(node: Record<string, unknown>, prefix: string) {
    for (const [key, rawValue] of Object.entries(node)) {
      const nextPath = prefix ? `${prefix}.${key}` : key;
      if (isPlainObject(rawValue)) {
        if (isOldNewPair(rawValue)) {
          entries.push({
            path: nextPath,
            before: rawValue.old ?? null,
            after: rawValue.new ?? null,
          });
        } else {
          walk(rawValue, nextPath);
        }
      }
    }
  }

  walk(metadata.changed_fields, '');
  return entries;
}

export function summarizeAuditMetadata(
  metadata: Record<string, unknown> | null | undefined,
): string {
  if (!metadata) return '—';

  const diffEntries = extractAuditDiffEntries(metadata);
  const title =
    (typeof metadata.title === 'string' && metadata.title) ||
    (typeof metadata.full_name === 'string' && metadata.full_name) ||
    (typeof metadata.applicant_name === 'string' && metadata.applicant_name) ||
    (typeof metadata.app_slug === 'string' && metadata.app_slug) ||
    (typeof metadata.label === 'string' && metadata.label) ||
    (typeof metadata.slug === 'string' && metadata.slug) ||
    (typeof metadata.setting_key === 'string' && metadata.setting_key) ||
    null;

  if (typeof metadata.row_count === 'number') {
    return title ? `${title} (${metadata.row_count} rows)` : `${metadata.row_count} rows exported`;
  }

  if (diffEntries.length > 0) {
    const fieldPreview = diffEntries
      .slice(0, 3)
      .map((d) => d.path)
      .join(', ');
    const more = diffEntries.length > 3 ? ` +${diffEntries.length - 3} more` : '';
    return title ? `${title} — ${fieldPreview}${more}` : `Changed: ${fieldPreview}${more}`;
  }

  if (title) return title;

  if (typeof metadata.role === 'string') {
    return `Role: ${metadata.role}`;
  }

  if (typeof metadata.request_type === 'string') {
    return formatAuditSlugLabel(metadata.request_type);
  }

  return '—';
}
