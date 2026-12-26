# Application Auditability: Current State & Improvement Roadmap

**Last Audit:** December 26, 2026  
**Scope:** Comprehensive Admin & Security Auditability (`admin_audit_logs`, database triggers, Edge Functions, RBAC, Admin UI, and retention governance)

### Status Legend

- ✅ **Implemented**: Verified active in the current codebase.
- ⏳ **Partial**: Foundation exists, but coverage, integrity, or metadata has gaps.
- 📋 **Planned**: Recommended roadmap item awaiting implementation.

---

## 1. Executive Summary

The platform already has a solid **append-only foundation** in `public.admin_audit_logs` (immutability trigger, preserved actor identity on role revocation, recursive `jsonb_diff`, and `x-admin-id` forwarding from Edge Functions). However, auditability has not kept pace with newer domains (Approvals, Notifications/Broadcasts, Connected Apps, Recruitment, Settings, and additional CSV exports), and there is currently **no in-app UI** for administrators to inspect audit trails.

### Current Auditability Scorecard (Implementation-Based)

| Dimension                          | Current | Target  | Key Driver                                                                                                                                                  |
| ---------------------------------- | :-----: | :-----: | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Log Integrity & Access Control** | 6 / 10  | 10 / 10 | Direct `authenticated` `INSERT` RLS policy still exists; no dedicated `canViewAuditLogs` RBAC permission; missing `search_path` on older trigger functions. |
| **Domain Action Coverage**         | 4 / 10  | 9 / 10  | Only 5 DB tables have audit triggers and only 10 of ~40+ privileged Edge Functions call `logAdminAction()`.                                                 |
| **Traceability & Correlation**     | 5 / 10  | 9 / 10  | `actor_auth_user_id` & `actor_email` are preserved, but `request_id`, `source` (`trigger`/`edge_function`/`cron`), and `actor_role` are not recorded.       |
| **Operational Visibility (UI)**    | 0 / 10  | 9 / 10  | No Admin UI exists; logs can only be queried directly in Postgres / Supabase Studio.                                                                        |
| **Retention & Governance**         | 2 / 10  | 8 / 10  | No documented retention/archival policy; no PR/CI guardrail to prevent new admin features from shipping without audit coverage.                             |
| **Overall**                        | **34%** | **90%** | Strong database primitives, ready to scale cleanly across domains and UI.                                                                                   |

---

## 2. Current-State Documentation

### 2.1 Core Audit Table & Integrity Primitives

**Table:** `public.admin_audit_logs`

- **Schema** ([`20260624113000_admin_audit_logs.sql`](../../supabase/migrations/20260624113000_admin_audit_logs.sql), [`20260919400000_improve_audit_logging.sql`](../../supabase/migrations/20260919400000_improve_audit_logging.sql), [`20261213160829_preserve_admin_audit_log_actor_on_revoke.sql`](../../supabase/migrations/20261213160829_preserve_admin_audit_log_actor_on_revoke.sql)):
  - `id uuid primary key default gen_random_uuid()`
  - `admin_id uuid` (FK `ON DELETE SET NULL` was dropped in Dec 2026 so historical IDs are never erased on role revocation)
  - `actor_auth_user_id uuid` and `actor_email text` (snapshotted on `BEFORE INSERT` via `tr_admin_audit_logs_populate_actor`)
  - `action text not null` (free-form since `CHECK` constraints were dropped for extensibility)
  - `resource_type text not null`
  - `resource_id text`
  - `metadata jsonb not null default '{}'::jsonb`
  - `created_at timestamptz not null default now()`
- **Immutability:** `tr_admin_audit_logs_immutable` (`BEFORE UPDATE OR DELETE`) raises exception `20000` (`Audit logs are immutable and cannot be updated or deleted.`).
- **Actor Resolution:** `public.get_current_admin_id()` resolves `public.admins.id` via `auth.uid()`, or—when `current_user = 'service_role'`—via the `x-admin-id` request header forwarded by [`supabase/functions/_shared/edge.ts`](../../supabase/functions/_shared/edge.ts).
- **Recursive Diff Helper:** `public.jsonb_diff(val_old, val_new, ignored_keys)` computes field-level `{ old, new }` diffs for trigger-based audit logs.
- **Indexes:**
  - `admin_audit_logs_admin_created_idx (admin_id, created_at desc)`
  - `admin_audit_logs_resource_created_idx (resource_type, resource_id, created_at desc)`
  - `admin_audit_logs_created_idx (created_at desc)`
  - `idx_admin_audit_logs_actor_auth_user_id (actor_auth_user_id) where actor_auth_user_id is not null`
- **Current RLS Policies:**
  - `SELECT` (`authenticated`): `public.is_admin()`
  - `INSERT` (`authenticated`): `public.is_admin()` ⚠️ _(allows client-side forged inserts — addressed in Phase 1)_
  - `service_role`: `GRANT ALL`

### 2.2 Existing Database Audit Triggers (5 Tables)

| Table                      | Trigger                      | Events Covered               | Actions Logged                                                           | Notes / Gaps                                                                                         |
| -------------------------- | ---------------------------- | ---------------------------- | ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| `public.events`            | `tr_audit_events`            | `INSERT`, `UPDATE`           | `create_event`, `publish_event`, `archive_event`, `update_event`         | Logs no-op updates (`{}` diff); no `DELETE`; missing `SET search_path = public`.                     |
| `public.forms`             | `tr_audit_forms`             | `INSERT`, `UPDATE`           | `create_form`, `update_form`                                             | Logs no-op updates; no distinct `publish_form`/`archive_form`; no `DELETE`; missing `search_path`.   |
| `public.users`             | `tr_audit_members`           | `INSERT`, `UPDATE`           | `create_member`, `update_member`, `soft_delete_member`, `restore_member` | Logs no-op updates; bulk imports emit N row logs without batch correlation; missing `search_path`.   |
| `public.admins`            | `tr_audit_admins`            | `INSERT`, `UPDATE`, `DELETE` | `assign_admin_role`, `update_admin_role`, `revoke_admin_role`            | Covers full lifecycle; missing `SET search_path = public`.                                           |
| `public.app_access_grants` | `tr_audit_app_access_grants` | `INSERT`, `UPDATE`, `DELETE` | `grant_app_access`, `update_app_access`, `revoke_app_access`             | Gold-standard trigger: skips empty diffs, ignores `expiry_notified_at`, sets `search_path = public`. |

### 2.3 Existing Edge Function `logAdminAction()` Callers (10 Functions)

Shared helper: `logAdminAction()` in [`supabase/functions/_shared/security/authGuards.ts`](../../supabase/functions/_shared/security/authGuards.ts) (non-blocking; resolves `admins.id` from `auth_user_id` and inserts into `admin_audit_logs`).

| Edge Function                      | Actions Logged                                             | Resource Type         |
| ---------------------------------- | ---------------------------------------------------------- | --------------------- |
| `cancel-registration`              | `cancel_registration`                                      | `registration`        |
| `reactivate-registration`          | `reactivate_registration`                                  | `registration`        |
| `cancel-public-registration`       | `cancel_public_registration`                               | `public_registration` |
| `reactivate-public-registration`   | `reactivate_public_registration`                           | `public_registration` |
| `bulk-upsert-registrations`        | `bulk_upsert_registrations`                                | `event`               |
| `bulk-upsert-public-registrations` | `bulk_upsert_public_registrations`                         | `event`               |
| `bulk-upsert-service-attendance`   | `bulk_upsert_service_attendance`                           | `service_attendance`  |
| `export-registrations-csv`         | `export_registrations_csv`                                 | `export`              |
| `manage-rbac-role`                 | `create_rbac_role`, `update_rbac_role`, `delete_rbac_role` | `rbac_role`           |
| `start-member-reactivation`        | Member reactivation lifecycle actions                      | `member`              |

### 2.4 Existing Domain-Specific History & Log Tables (Outside `admin_audit_logs`)

Several domains maintain specialized operational histories that should **remain specialized** (they power product UIs) while key privileged admin actions in those domains are also mirrored into `admin_audit_logs`:

| Table                                                      | Purpose                                                     | Relationship to `admin_audit_logs`                                                                             |
| ---------------------------------------------------------- | ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `public.recruitment_pipeline_transactions`                 | Step-by-step applicant progression (`PipelineHistoryPanel`) | Keep for applicant timeline; mirror privileged overrides, bulk steps, and deployments into `admin_audit_logs`. |
| `public.user_commitment_history`                           | Effective-dated Sunday commitment snapshots                 | Keep for historical schedule alignment; member changes already trigger `tr_audit_members`.                     |
| `public.app_access_events`                                 | Connected-app OAuth/access check telemetry                  | Keep for app-level telemetry; admin grant changes are already in `tr_audit_app_access_grants`.                 |
| `public.email_reminder_logs` / `public.push_reminder_logs` | Automated Sunday reminder delivery logs                     | Keep for reminder deduplication & delivery status.                                                             |

### 2.5 Current Frontend & Typing State

- [`src/lib/domain/admin-audit/types.ts`](../../src/lib/domain/admin-audit/types.ts) defines `AdminAuditAction`, `AdminAuditResourceType`, and `AdminAuditPayload`, but it is **unused and stale** (missing `grant_app_access`, `manage_rbac_role`, `bulk_upsert_*`, etc.).
- There is **no** admin route, settings card, query hook, or UI page to view `admin_audit_logs`.

---

## 3. Identified Gaps & Risks

### 3.1 Security & Integrity Gaps (High Priority)

1. **Client-Side Audit Spoofing Risk:** `authenticated` admins currently have a direct `INSERT` RLS policy (`admins can insert audit logs`) on `public.admin_audit_logs`. A compromised or misbehaving client session could insert arbitrary forged rows. All legitimate writes already happen via `SECURITY DEFINER` triggers or `service_role` Edge Functions.
2. **Coarse Read Access Control:** Read access uses `public.is_admin()` with no dedicated RBAC permission (e.g., `canViewAuditLogs`), meaning any custom role with `is_admin()` sees all audit logs, and `super_admin` cannot grant or restrict audit visibility independently.
3. **Missing `SET search_path = public`:** Older `SECURITY DEFINER` audit functions (`get_current_admin_id`, `audit_events_trigger`, `audit_forms_trigger`, `audit_members_trigger`, `audit_admins_trigger`) do not pin `search_path = public`.
4. **No Request Correlation or Source Attribution:** `_shared/edge.ts` generates a `requestId` and sets `x-caller-type`, but neither is stored in `admin_audit_logs`. When a bulk Edge Function updates 50 rows in `users`, the 50 trigger rows cannot be correlated back to the triggering request, nor can cron/system writes be cleanly distinguished from unattributed writes.
5. **No-Op Update Noise:** `audit_events_trigger`, `audit_forms_trigger`, and `audit_members_trigger` insert audit entries even when `jsonb_diff` returns `{}` (e.g., touching `updated_at` only).

### 3.2 Domain Coverage Blind Spots (High Priority)

| Domain                                         | Unaudited Privileged Actions / Tables                                                                                                                                                                                                                                                                      | Risk                                                                                                                                                                                                                                                                                                  |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Approvals & Long Leave**                     | `process-approval-decision` (approve/decline/delegate to SLOD), `approval_requests`, `service_excuse_requests`                                                                                                                                                                                             | High — governance decisions have no central admin audit trail.                                                                                                                                                                                                                                        |
| **Multi-Channel Broadcasts**                   | `send-app-notification` (Push & Email broadcasts to all members / roles / events / users)                                                                                                                                                                                                                  | High — mass outbound communications cannot be traced in `admin_audit_logs`.                                                                                                                                                                                                                           |
| **Connected Apps & API Keys**                  | `manage-connected-app`, `connected_apps`, `connected_app_keys` (app creation, key issuance/rotation/revocation)                                                                                                                                                                                            | High — security credential lifecycle is unaudited.                                                                                                                                                                                                                                                    |
| **PII Exports**                                | `export-attendance-csv`, `export-unregistered-members-csv`, `download-attendance-csv`, `cron-upcoming-sunday-excused-export-email`                                                                                                                                                                         | High — inconsistent PII egress tracking (only `export-registrations-csv` is logged).                                                                                                                                                                                                                  |
| **System & Domain Settings**                   | `update-app-settings` (`app_settings`, which also stores migrated recruitment settings via `update-recruitment-settings`), `email_templates`, `update-attendance-settings` (`attendance_settings`), `service_exception_dates`                                                                              | High — global behavioral, recruitment config, and email template changes are invisible.                                                                                                                                                                                                               |
| **Recruitment Pipeline & Applicant Lifecycle** | All 7 recruitment Edge Functions (`update-recruitment-stage`, `deploy-recruitment-applicant`, `batch-complete-recruitment-step`, `batch-schedule-orientation`, `bulk-import-recruitment-applications`, `submit-recruitment-application`, `update-recruitment-settings`) + `recruitment_applications` table | High — `recruitment_pipeline_transactions` is mutable (updated in-place), profile edits (`profile.ts`) only write a text note without `old → new` diffs, and endorsement overrides, DGroup leader changes, archiving/restoring, bulk steps, and final deployments are absent from `admin_audit_logs`. |
| **Attendance & Check-Ins**                     | `check-in-attendee`, `bulk-upsert-attendance-answers`, `sync-kiosk-attendance`, `upsert-attendance-saved-view`, `delete-attendance-saved-view`                                                                                                                                                             | Medium — manual attendance edits and saved view deletions aren't logged.                                                                                                                                                                                                                              |
| **Schema & Structural Changes**                | `event_fields`, `form_fields`, `attendance_fields`, `duplicate-event`, `duplicate-form`, `service_layouts`, `service_seats`                                                                                                                                                                                | Medium — dynamic field edits and seating layout mutations aren't tracked.                                                                                                                                                                                                                             |
| **Member Bulk & ID Changes**                   | `bulk-upsert-members` (batch summary), `update-member-id`, `upload-member-avatar`, `cron-sync-members-sheet`, `sync-disabled-members-to-sheet`                                                                                                                                                             | Medium — per-row `users` trigger lacks batch context (filename, counts, sync mode).                                                                                                                                                                                                                   |

---

## 4. Phased Improvement Plan

### Phase 1: Schema, Integrity & Correlation Foundation

**Goal:** Make `admin_audit_logs` tamper-resistant, RBAC-governed, noise-free, and request-correlated before expanding coverage.

1. **Harden RLS & Add `canViewAuditLogs` RBAC Permission**
   - Add `'canViewAuditLogs'` to `ALL_ADMIN_PERMISSION_KEYS` in [`supabase/functions/_shared/security/types.ts`](../../supabase/functions/_shared/security/types.ts), [`src/lib/domain/auth/types.ts`](../../src/lib/domain/auth/types.ts), and [`src/lib/domain/auth/permissionCatalog.ts`](../../src/lib/domain/auth/permissionCatalog.ts).
   - Seed `canViewAuditLogs` in `public.admin_role_permissions` for `super_admin` and `admin` (assignable to custom roles via `/admin/settings/roles`).
   - Update `admin_audit_logs` `SELECT` policy to `public.has_admin_permission('canViewAuditLogs')`.
   - **Drop** the `"admins can insert audit logs"` RLS policy and `REVOKE INSERT ON public.admin_audit_logs FROM authenticated` so only `SECURITY DEFINER` triggers and `service_role` Edge Functions can write audit entries.
2. **Add Correlation & Attribution Columns**
   - Migration adding nullable columns to `public.admin_audit_logs`:
     - `request_id text` — correlates Edge Function logs and downstream DB trigger rows from the same HTTP request.
     - `source text not null default 'trigger'` (check constraint: `'trigger'`, `'edge_function'`, `'cron'`, `'system'`).
     - `actor_role text` — snapshots the admin's role at the time of the action (so role changes later don't distort historical context).
   - Update [`supabase/functions/_shared/edge.ts`](../../supabase/functions/_shared/edge.ts) to forward `x-request-id: requestId` on the service-role client alongside `x-admin-id` and `x-caller-type`.
   - Update `populate_admin_audit_log_actor()` (`BEFORE INSERT` trigger) to auto-populate `actor_role`, `request_id` (from `request.headers ->> 'x-request-id'` if not explicitly provided), and `source` (inferring `'cron'` when `x-caller-type = 'cron'`).
   - Update `logAdminAction()` in [`supabase/functions/_shared/security/authGuards.ts`](../../supabase/functions/_shared/security/authGuards.ts) to accept optional `requestId` and `source` (defaulting to `'edge_function'`).
3. **Trigger Hygiene & Performance Indexes**
   - Update `get_current_admin_id`, `audit_events_trigger`, `audit_forms_trigger`, `audit_members_trigger`, and `audit_admins_trigger` to:
     - Pin `SET search_path = public`.
     - Skip `UPDATE` logging when `v_changed_fields = '{}'::jsonb`.
     - Add `publish_form` / `archive_form` status actions in `audit_forms_trigger` (matching `events`).
     - Add `DELETE` handling on `events` and `forms` if hard deletion is ever invoked.
   - Add indexes for UI query patterns:
     - `(action, created_at desc)`
     - `(actor_email, created_at desc)` where `actor_email is not null`
     - `(request_id)` where `request_id is not null`
4. **Canonical Audit Action & Resource Registry**
   - Replace the stale types in `src/lib/domain/admin-audit/types.ts` with a structured, up-to-date catalog (action labels, categories, severity/risk tags, resource route resolvers for deep-linking from the UI).

---

### Phase 2: High-Risk Security, Governance & PII Export Coverage

**Goal:** Close every high-risk blind spot where privileged decisions, security credentials, mass broadcasts, or PII exports occur.

1. **Approvals & Service Excuses**
   - Add `logAdminAction` in `process-approval-decision` for `approve_request`, `decline_request`, and `delegate_approval_request` (recording `request_type`, `target_id`, `assignee_email`, and decision notes summary).
2. **Multi-Channel Broadcasts**
   - Add `logAdminAction` in `send-app-notification` (`send_broadcast_notification`) recording `channels` (`push`/`email`), `target_type` (`all`/`role`/`user`/`event`), `target_summary` (role names, event ID, or user count), `title`, and resolved `recipient_counts` (no raw PII arrays).
3. **Connected Apps & API Keys**
   - Add DB triggers on `public.connected_apps` (`create_connected_app`, `update_connected_app`, `delete_connected_app`) and `public.connected_app_keys` (`create_connected_app_key`, `revoke_connected_app_key`) — strictly excluding any key hash/secret columns from `jsonb_diff`.
   - Ensure `manage-connected-app` passes `requestId` through `useEdgeHook`'s client.
4. **Complete PII Export Auditing**
   - Add `logAdminAction` (mirroring `export-registrations-csv`) to:
     - `export-attendance-csv` (`export_attendance_csv`)
     - `export-unregistered-members-csv` (`export_unregistered_members_csv`)
     - `download-attendance-csv` (`download_attendance_csv`)
     - `cron-upcoming-sunday-excused-export-email` (`export_excused_members_email`, `source: 'cron'`)
   - Metadata standard for all exports: `event_id` (if applicable), `row_count`, `filters`, `format`.
5. **System Settings & Email Templates**
   - Add DB triggers on `public.app_settings` (covering both general system settings and migrated recruitment settings from `update-recruitment-settings`), `public.email_templates`, `public.attendance_settings`, and `public.service_exception_dates` (ignoring `updated_at` and skipping empty diffs).

---

### Phase 3: Operational, Recruitment & Bulk Action Coverage

**Goal:** Capture high-impact operational changes and provide batch-level context for bulk mutations.

1. **Recruitment Pipeline: DB Trigger + Privileged/Batch Actions**
   - Keep `public.recruitment_pipeline_transactions` and `public.recruitment_step_notes` as the operational applicant timeline (`PipelineHistoryPanel`), while closing all central auditability gaps in `admin_audit_logs`:
   - **Add DB trigger `tr_audit_recruitment_applications` on `public.recruitment_applications`** (`AFTER INSERT OR UPDATE`, skipping empty `jsonb_diff` and pinning `SET search_path = public`):
     - Automatically captures immutable `old → new` field diffs for recruiter profile edits (`profile.ts` currently only writes a free-text note without a diff), status transitions (`archive_recruitment_applicant`, `restore_recruitment_applicant`, `deploy_recruitment_applicant`), DGroup leader changes (`dgroup_info`), Sunday commitment edits, and step progressions.
   - **Add explicit `logAdminAction` calls** for high-privilege, override, and batch operations (correlated via `request_id`):
     - `deploy-recruitment-applicant` (`deploy_recruitment_applicant` — records `application_id`, target `user_id`, assigned `member_id`/RFID, and reactivation flag).
     - `update-recruitment-stage` (`override_recruitment_endorsement`, `change_recruitment_dgroup_leader`, `resend_recruitment_endorsement`, `repeat_recruitment_stage`, `cancel_recruitment_schedule`).
     - `batch-complete-recruitment-step` (`batch_complete_recruitment_step` — `step_number`, `applicant_count`, succeeded/failed counts).
     - `batch-schedule-orientation` (`batch_schedule_orientation` — `scheduled_at`, `applicant_count`).
     - `bulk-import-recruitment-applications` (`bulk_import_recruitment_applications` — `imported_count`, `skipped_count`).
2. **Bulk Operations & Sheet Syncs (Batch Context)**
   - Add summary `logAdminAction` calls to `bulk-upsert-members`, `bulk-upsert-attendance-answers`, `sync-kiosk-attendance`, `cron-sync-members-sheet`, and `sync-disabled-members-to-sheet` (recording `inserted_count`, `updated_count`, `error_count`, and `request_id` so the UI can link or group individual trigger rows).
3. **Structural & Configuration Mutations**
   - Add `logAdminAction` to `duplicate-event`, `duplicate-form`, `update-member-id`, `upsert-attendance-saved-view`, and `delete-attendance-saved-view`.
   - Add lightweight triggers (or Edge Function logs) for `event_fields`, `form_fields`, `attendance_fields`, and `service_layouts` changes.

---

### Phase 4: Admin Audit Logs UI (`/admin/settings/audit-logs`)

**Goal:** Give authorized admins (`canViewAuditLogs`, default `super_admin` + `admin`) a fast, clean, self-service way to investigate changes without touching Supabase Studio.

1. **Backend Read API**
   - Create `SECURITY DEFINER` RPC `public.list_admin_audit_logs(...)` (verifying `public.has_admin_permission('canViewAuditLogs')`) with:
     - Cursor / keyset pagination (`p_cursor_created_at`, `p_cursor_id`, `p_limit`) for consistent infinite scroll.
     - Server-side filters: `p_action`, `p_resource_type`, `p_resource_id`, `p_actor_email`, `p_source`, `p_request_id`, `p_date_from`, `p_date_to`, `p_search` (searches `actor_email`, `action`, `resource_id`, and key metadata fields).
     - Joins `public.users` (by lowercased `actor_email`) to return optional `actor_name` and `actor_avatar_object_key` for `Avatar` rendering.
   - Create lightweight RPC `public.get_admin_audit_log_facets()` returning distinct `actions`, `resource_types`, and recent `actors` to populate filter dropdowns dynamically.
2. **Domain API & React Query Hooks**
   - `src/lib/domain/admin-audit/api.ts` calling `list_admin_audit_logs` and `get_admin_audit_log_facets`.
   - `src/hooks/domain/admin-audit/useAdminAuditLogsInfiniteQuery.ts` wired with `useInfiniteScrollTrigger`.
   - `src/hooks/domain/admin-audit/useAdminAuditFacetsQuery.ts`.
3. **Settings Navigation & Route**
   - Add route `adminSettingsAuditLogs: '/admin/settings/audit-logs'` in [`src/config/constants/routes.ts`](../../src/config/constants/routes.ts) gated by `requiredPermission: 'canViewAuditLogs'`.
   - Add an **Audit Logs** card in [`src/pages/admin/settings/index.tsx`](../../src/pages/admin/settings/index.tsx) gated by `canViewAuditLogs`.
4. **UI Design (Strict Design System Compliance)**
   - Built with `AdminPageShell` (`Header`, `AdminBaseNavigation`, `Filters`, `Content`).
   - **Filters toolbar:** `SearchInputField` (search actor, resource ID, request ID), `FormSelectField` for Resource Type, Action, and Source (`All`, `Trigger`, `Edge Function`, `Cron`), plus Date Range selector (`Last 24h`, `7d`, `30d`, `All` via `ButtonGroup` or custom dates).
   - **Responsive Data View (`useIsMobileViewport`):**
     - **Desktop (`ListTable`):** Timestamp (Asia/Manila), Actor (`Avatar` + name/email + role `Badge`), Action (`Badge` with semantic variant), Resource (type + clickable deep-link when resolvable), Source (`Badge`), and Summary/Inspect button.
     - **Mobile (`MobileCard`):** Compact actor header, action/resource badges, timestamp, and tap-to-inspect.
   - **Detail Inspection `Dialog`:**
     - Displays full actor info, timestamp, `request_id` (with a 1-click **"Filter by this Request ID"** action to see correlated bulk/trigger entries), and resource link.
     - **Structured Diff Viewer:** Renders `metadata.changed_fields` as a clean `Field | Before | After` comparison table (highlighting additions/changes), with a collapsible raw JSON tab for full metadata inspection.
   - **CSV Export:** "Export Filtered CSV" button (filename `audit-logs-{timestamp}.csv`), routed through a small Edge Function or RPC that **also logs `export_audit_logs_csv`** into `admin_audit_logs`.

---

### Phase 5: Retention Policy & Engineering Governance

**Goal:** Keep storage predictable and prevent future auditability regressions.

1. **Documented Retention & Archival Policy**
   - Update [`docs/security/data-security-implementation-and-gaps.md`](../security/data-security-implementation-and-gaps.md) with an explicit retention policy:
     - **Active hot storage:** 24 months in `public.admin_audit_logs` (sufficient for multi-year church ministry cycles while staying lightweight on Supabase free/pro tiers).
     - **Cold archival (when volume warrants):** Annual `super_admin`-executed export to encrypted backup storage prior to any controlled maintenance pruning. Normal runtime remains strictly append-only (`tr_admin_audit_logs_immutable`).
2. **Regression Guardrails**
   - Add an **Auditability Check** to [`.agent/skills/pr-readiness/SKILL.md`](../../.agent/skills/pr-readiness/SKILL.md) and Edge Function authoring guidelines:
     - Every new privileged Edge Function (mutating data or exporting PII) must either rely on a covered DB trigger or call `logAdminAction()`.
     - Every new sensitive config/security table must evaluate whether a DB audit trigger is required.
   - Add a lightweight Deno unit test assertion in `supabase/functions/_shared/__tests__/` ensuring `logAdminAction` forwards `request_id` and `source` cleanly, and verify trigger behavior in local Supabase migration tests.

---

## 5. Recommended Execution Order & Effort

| Phase       | Scope                                                                                   | Estimated Effort | Dependencies                               |
| ----------- | --------------------------------------------------------------------------------------- | ---------------- | ------------------------------------------ |
| **Phase 1** | Schema, RLS hardening, `canViewAuditLogs`, `request_id`/`source`, trigger fixes         | ~0.5 – 1 day     | None (start here)                          |
| **Phase 2** | High-risk coverage (Approvals, Broadcasts, Connected Apps, PII Exports, Settings)       | ~1 – 1.5 days    | Phase 1                                    |
| **Phase 3** | Operational & bulk coverage (Recruitment overrides, Attendance, Bulk summaries, Fields) | ~1 day           | Phase 1                                    |
| **Phase 4** | Admin Audit Logs UI (`/admin/settings/audit-logs`) + RPCs + Diff Dialog + Export        | ~1.5 – 2 days    | Phase 1 (can run in parallel with Phase 3) |
| **Phase 5** | Retention policy doc updates + PR-readiness / test guardrails                           | ~0.5 day         | Phases 1–4                                 |

> **Recommended Next Step:** Start with **Phase 1** (one clean migration + `_shared/edge.ts` + RBAC permission wiring + tests), then immediately follow with **Phase 2** and **Phase 4** so admins get both high-risk coverage and visibility right away.
