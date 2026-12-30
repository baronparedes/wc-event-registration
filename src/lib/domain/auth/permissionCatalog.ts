import type { AdminPermissionKey, AssignableAdminPermissionKey } from './types';

export interface PermissionCatalogItem {
  key: AssignableAdminPermissionKey;
  label: string;
  description: string;
}

export interface PermissionCatalogGroup {
  id: string;
  title: string;
  items: readonly PermissionCatalogItem[];
}

export const PERMISSION_CATALOG_GROUPS: readonly PermissionCatalogGroup[] = [
  {
    id: 'core',
    title: 'Core Admin & Content',
    items: [
      {
        key: 'canReadAdminData',
        label: 'View Admin Workspace',
        description: 'View events, forms, registrations, approvals, and admin pages.',
      },
      {
        key: 'canWriteAdminData',
        label: 'Manage Admin Data & Settings',
        description:
          'Create, edit, and delete events, forms, members, approvals, broadcasts, and system settings.',
      },
      {
        key: 'canReadDashboard',
        label: 'View Dashboards & Analytics',
        description: 'Access admin summary dashboards, metrics, and attendance forecasts.',
      },
    ],
  },
  {
    id: 'members-attendance',
    title: 'Members & Attendance',
    items: [
      {
        key: 'canReadAdminMemberData',
        label: 'View Member Directory',
        description: 'Browse and search the member directory and member profiles.',
      },
      {
        key: 'canViewMemberHistory',
        label: 'View Member History',
        description: 'Inspect individual member event registrations and attendance history.',
      },
      {
        key: 'canAccessAttendanceCheckIn',
        label: 'Attendance Check-In',
        description: 'Check in attendees and operate event attendance check-in workflows.',
      },
      {
        key: 'canManageAttendanceSavedViews',
        label: 'Manage Attendance Saved Views',
        description: 'Create and update shared attendance filter views.',
      },
    ],
  },
  {
    id: 'services-reports',
    title: 'Services & Reporting',
    items: [
      {
        key: 'canManageServices',
        label: 'Manage Sunday Services & Schedules',
        description: 'Manage Hub Calendar schedules, service attendance, and seat layouts.',
      },
      {
        key: 'canExportAdminReports',
        label: 'Export Reports (CSV)',
        description: 'Export attendance, registration, and Sunday schedule CSV reports.',
      },
    ],
  },
  {
    id: 'recruitment',
    title: 'Volunteer Recruitment',
    items: [
      {
        key: 'canReviewRecruitment',
        label: 'View Recruitment Pipeline',
        description:
          'Read-only access to view recruitment applicants, pipeline history, notes, and scheduled recruitments on the Hub Calendar.',
      },
      {
        key: 'canManageRecruitment',
        label: 'Manage Recruitment Pipeline & Settings',
        description:
          'Schedule and complete coaching steps, add notes, manage endorsements, bypass Step 4 endorsement gate, edit profiles, import CSVs, and configure recruitment settings.',
      },
      {
        key: 'canOverrideRecruitmentEndorsement',
        label: 'Override DGroup Endorsement Fill-Out',
        description:
          'Fill out and submit pending DGroup Leader endorsement questionnaires on a leader’s behalf with an audited override reason.',
      },
      {
        key: 'canOverrideRecruitmentDetails',
        label: 'Override Recruitment Details & Assignments',
        description:
          'Silently override recruitment application status, current step, roles, and step-level dates, statuses, coach assignments, and notes with a required audit reason.',
      },
      {
        key: 'canDeployRecruitment',
        label: 'Deploy Applicants',
        description: 'Complete Step 9 deployment to promote approved applicants into members.',
      },
      {
        key: 'canSubmitRecruitmentApplication',
        label: 'Submit Walk-In Applications',
        description: 'Access the staff intake form to submit walk-in volunteer applications.',
      },
    ],
  },
  {
    id: 'integrations',
    title: 'Integrations & Connected Apps',
    items: [
      {
        key: 'canManageAppAccess',
        label: 'Manage Connected Apps & Access',
        description: 'Configure connected apps, API keys, access grants, and webhooks.',
      },
    ],
  },
] as const;

export const PERMISSION_LABEL_MAP: Record<AdminPermissionKey, string> = {
  canManageAdminRoles: 'Manage RBAC Roles & Assignments (Super Admin Only)',
  canViewAuditLogs: 'View Audit Logs (Super Admin Only)',
  canWriteAdminData: 'Manage Admin Data & Settings',
  canReadAdminData: 'View Admin Workspace',
  canReadAdminMemberData: 'View Member Directory',
  canManageAttendanceSavedViews: 'Manage Attendance Saved Views',
  canExportAdminReports: 'Export Reports (CSV)',
  canAccessAttendanceCheckIn: 'Attendance Check-In',
  canViewMemberHistory: 'View Member History',
  canReadDashboard: 'View Dashboards & Analytics',
  canManageServices: 'Manage Sunday Services & Schedules',
  canManageAppAccess: 'Manage Connected Apps & Access',
  canReviewRecruitment: 'View Recruitment Pipeline',
  canManageRecruitment: 'Manage Recruitment Pipeline & Settings',
  canOverrideRecruitmentEndorsement: 'Override DGroup Endorsement Fill-Out',
  canOverrideRecruitmentDetails: 'Override Recruitment Details & Assignments',
  canDeployRecruitment: 'Deploy Applicants',
  canSubmitRecruitmentApplication: 'Submit Walk-In Applications',
};
