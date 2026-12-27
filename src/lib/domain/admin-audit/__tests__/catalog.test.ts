import { describe, expect, it } from 'vitest';

import {
  extractAuditDiffEntries,
  formatAuditSlugLabel,
  getAuditActionMeta,
  getAuditResourceTypeLabel,
  resolveAuditResourceRoute,
  summarizeAuditMetadata,
} from '../index';

const VALID_UUID_1 = '11111111-1111-4111-8111-111111111111';
const VALID_UUID_2 = '22222222-2222-4222-8222-222222222222';

describe('admin-audit catalog & diff utilities', () => {
  it('formats unknown audit slugs cleanly with acronym casing', () => {
    expect(formatAuditSlugLabel('')).toBe('Unknown');
    expect(formatAuditSlugLabel('export_custom_csv_report')).toBe('Export Custom CSV Report');
    expect(formatAuditSlugLabel('update_rbac_api_id')).toBe('Update RBAC API ID');
    expect(formatAuditSlugLabel('change_dgroup_leader')).toBe('Change DGroup Leader');
  });

  it('resolves known and fallback action metadata across action prefixes', () => {
    expect(getAuditActionMeta('approve_request')).toEqual({
      label: 'Approve Request',
      category: 'governance',
      variant: 'default',
    });
    expect(getAuditActionMeta('delete_future_entity').variant).toBe('destructive');
    expect(getAuditActionMeta('revoke_future_token').variant).toBe('destructive');
    expect(getAuditActionMeta('cancel_future_job').variant).toBe('destructive');
    expect(getAuditActionMeta('create_future_entity').variant).toBe('default');
    expect(getAuditActionMeta('publish_future_entity').variant).toBe('default');
    expect(getAuditActionMeta('export_future_report').variant).toBe('accent');
    expect(getAuditActionMeta('bulk_future_import').variant).toBe('accent');
    expect(getAuditActionMeta('inspect_future_item').variant).toBe('outline');
  });

  it('resolves resource type labels and all deep-link route branches', () => {
    expect(getAuditResourceTypeLabel('connected_app_key')).toBe('Connected App Key');
    expect(getAuditResourceTypeLabel('custom_entity')).toBe('Custom Entity');

    // Event & Event Field
    expect(resolveAuditResourceRoute('event', VALID_UUID_1)).toBe(`/admin/events/${VALID_UUID_1}`);
    expect(resolveAuditResourceRoute('event', null)).toBe('/admin/events');
    expect(resolveAuditResourceRoute('event_field', VALID_UUID_2, { event_id: VALID_UUID_1 })).toBe(
      `/admin/events/${VALID_UUID_1}/fields`,
    );
    expect(resolveAuditResourceRoute('event_field', VALID_UUID_2)).toBe('/admin/events');

    // Registrations
    expect(
      resolveAuditResourceRoute('registration', VALID_UUID_2, { event_id: VALID_UUID_1 }),
    ).toBe(`/admin/events/${VALID_UUID_1}/registrations/${VALID_UUID_2}`);
    expect(resolveAuditResourceRoute('registration', null, { event_id: VALID_UUID_1 })).toBe(
      `/admin/events/${VALID_UUID_1}/registrations`,
    );
    expect(resolveAuditResourceRoute('registration', VALID_UUID_2)).toBeNull();

    expect(
      resolveAuditResourceRoute('public_registration', VALID_UUID_2, { event_id: VALID_UUID_1 }),
    ).toBe(`/admin/events/${VALID_UUID_1}/public-registrations/${VALID_UUID_2}`);
    expect(resolveAuditResourceRoute('public_registration', null, { event_id: VALID_UUID_1 })).toBe(
      `/admin/events/${VALID_UUID_1}/public-registrations`,
    );
    expect(resolveAuditResourceRoute('public_registration', null)).toBeNull();

    // Attendance
    expect(resolveAuditResourceRoute('attendance', VALID_UUID_2, { event_id: VALID_UUID_1 })).toBe(
      `/admin/events/${VALID_UUID_1}/attendance/data`,
    );
    expect(resolveAuditResourceRoute('attendance_saved_view', VALID_UUID_2)).toBeNull();
    expect(
      resolveAuditResourceRoute('attendance_field', VALID_UUID_2, { event_id: VALID_UUID_1 }),
    ).toBe(`/admin/events/${VALID_UUID_1}/attendance/fields`);
    expect(resolveAuditResourceRoute('attendance_field', VALID_UUID_2)).toBeNull();

    // Forms & Members
    expect(resolveAuditResourceRoute('form', VALID_UUID_1)).toBe(`/admin/forms/${VALID_UUID_1}`);
    expect(resolveAuditResourceRoute('form', null)).toBe('/admin/forms');
    expect(resolveAuditResourceRoute('form_field', VALID_UUID_2, { form_id: VALID_UUID_1 })).toBe(
      `/admin/forms/${VALID_UUID_1}/fields`,
    );
    expect(resolveAuditResourceRoute('form_field', VALID_UUID_2)).toBe('/admin/forms');
    expect(resolveAuditResourceRoute('member', VALID_UUID_1)).toBe(
      `/admin/members/${VALID_UUID_1}`,
    );
    expect(resolveAuditResourceRoute('member', 'not-a-uuid')).toBe('/admin/members');

    // Admin Settings & Domains
    expect(resolveAuditResourceRoute('admin_role', 'admin')).toBe('/admin/settings/roles');
    expect(resolveAuditResourceRoute('rbac_role', 'custom')).toBe('/admin/settings/roles');
    expect(resolveAuditResourceRoute('connected_app', 'my-app')).toBe(
      '/admin/settings/connected-apps',
    );
    expect(resolveAuditResourceRoute('connected_app_key', VALID_UUID_1)).toBe(
      '/admin/settings/connected-apps',
    );
    expect(resolveAuditResourceRoute('approval_request', VALID_UUID_1)).toBe('/admin/approvals');
    expect(resolveAuditResourceRoute('broadcast', VALID_UUID_1)).toBe(
      '/admin/settings/notifications',
    );
    expect(resolveAuditResourceRoute('app_settings', 'key')).toBe('/admin/settings/system');
    expect(resolveAuditResourceRoute('email_template', 'slug')).toBe(
      '/admin/settings/email-templates',
    );
    expect(resolveAuditResourceRoute('recruitment_application', VALID_UUID_1)).toBe(
      '/admin/recruitment',
    );
    expect(resolveAuditResourceRoute('recruitment', 'step_3')).toBe('/admin/recruitment');
    expect(resolveAuditResourceRoute('service_attendance', '2026-12-27')).toBe('/admin/services');
    expect(resolveAuditResourceRoute('service_layout', VALID_UUID_1)).toBe('/admin/services');
    expect(resolveAuditResourceRoute('service_exception_date', VALID_UUID_1)).toBe(
      '/admin/services',
    );
    expect(resolveAuditResourceRoute('attendance_settings', VALID_UUID_1)).toBe('/admin/services');
    expect(resolveAuditResourceRoute('export', 'evt-1')).toBeNull();
  });

  it('flattens top-level and nested changed_fields diffs recursively', () => {
    expect(extractAuditDiffEntries(null)).toEqual([]);
    expect(extractAuditDiffEntries({ changed_fields: 'invalid' })).toEqual([]);

    const diffs = extractAuditDiffEntries({
      title: 'Updated Profile',
      changed_fields: {
        status: { old: 'draft', new: 'published' },
        ignored_primitive: 'raw',
        metadata: {
          first_sunday: { old: ['9AM'], new: ['9AM', '12NN'] },
        },
      },
    });

    expect(diffs).toEqual([
      { path: 'status', before: 'draft', after: 'published' },
      { path: 'metadata.first_sunday', before: ['9AM'], after: ['9AM', '12NN'] },
    ]);
  });

  it('summarizes audit metadata across all fallback branches', () => {
    expect(summarizeAuditMetadata(null)).toBe('—');
    expect(summarizeAuditMetadata({})).toBe('—');
    expect(summarizeAuditMetadata({ row_count: 15 })).toBe('15 rows exported');
    expect(summarizeAuditMetadata({ title: 'Sunday Service', row_count: 42 })).toBe(
      'Sunday Service (42 rows)',
    );
    expect(
      summarizeAuditMetadata({
        full_name: 'Test Member',
        changed_fields: {
          a: { old: 1, new: 2 },
          b: { old: 1, new: 2 },
          c: { old: 1, new: 2 },
          d: { old: 1, new: 2 },
        },
      }),
    ).toBe('Test Member — a, b, c +1 more');
    expect(
      summarizeAuditMetadata({
        changed_fields: {
          status: { old: 'draft', new: 'published' },
        },
      }),
    ).toBe('Changed: status');
    expect(summarizeAuditMetadata({ setting_key: 'long_leave_min_weeks' })).toBe(
      'long_leave_min_weeks',
    );
    expect(summarizeAuditMetadata({ role: 'slod' })).toBe('Role: slod');
    expect(summarizeAuditMetadata({ request_type: 'service_excuse' })).toBe('Service Excuse');
  });
});
