# Inactive Member Reactivation Rules & Admin Bypass Guide

This guide documents how deactivated Welcome Center members (`public.users.is_active = false`) are evaluated and reactivated based on their inactivity duration, as well as how administrators can bypass those rules with an audit trail.

---

## 1. Policy Overview (Configurable Sunday Thresholds)

Inactivity duration is measured as the number of **Sundays elapsed since `users.last_activity`** (latest `service_attendance` check-in in `Asia/Manila` timezone), falling back to `users.created_at` if the member has never attended a Sunday service.

Thresholds are configured in **Admin → Settings → Recruitment Settings → General & Status → Member Reactivation Rules** (`app_settings` row `key = 'recruitment'`, JSON path `reactivation_rules`):

| Setting Key                          |     Default      | Meaning                                                                                                                                                         |
| :----------------------------------- | :--------------: | :-------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `orientation_sundays_threshold`      | `13` (~3 months) | Deactivated members inactive for **more than** this many Sundays (up to the full-recruitment threshold) must redo **Step 3 (Orientation)** before reactivation. |
| `full_recruitment_sundays_threshold` | `26` (~6 months) | Deactivated members inactive for **more than** this many Sundays must redo the **full 9-step Recruitment Pipeline** before reactivation.                        |

### Policy Tiers

| Sundays Inactive                                                              | Policy Tier        | Standard Reactivation Path                                                                                                                                                                                              | Admin Bypass Provision                                                                      |
| :---------------------------------------------------------------------------- | :----------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------ |
| `<= orientation_sundays_threshold`                                            | `direct`           | Direct restore (`is_active = true`) from `/admin/members/:id`.                                                                                                                                                          | N/A                                                                                         |
| `> orientation_sundays_threshold` and `<= full_recruitment_sundays_threshold` | `orientation_only` | Creates a `reactivation_orientation` record in the Recruitment Pipeline at **Step 3 (Orientation)**. Completing Step 3 advances directly to **Step 9 (Deployment)**, skipping Steps 1–2 and 4–8 and DGroup endorsement. | **Bypass & Reactivate Now** (requires reason; logged to Member Notes + `admin_audit_logs`). |
| `> full_recruitment_sundays_threshold`                                        | `full_recruitment` | Opens `/recruitment/apply?reactivateMemberId=<id>` pre-filled with the member's existing profile and photo. Requires completing the 20-Q Biblical Survey, attestation, DGroup Leader endorsement, and all 9 steps.      | **Bypass & Reactivate Now** (requires reason; logged to Member Notes + `admin_audit_logs`). |

---

## 2. Database Schema & RPCs

- **Migrations:**
  - `supabase/migrations/20261223163416_add_recruitment_reactivation_columns.sql`
  - `supabase/migrations/20261223163425_update_deploy_recruitment_applicant_for_reactivation.sql`
- **`public.recruitment_applications` Columns:**
  - `application_type` (`text not null default 'new'`): `'new' | 'reactivation_orientation' | 'reactivation_full'`.
  - `reactivating_user_id` (`uuid references public.users(id) on delete set null`): links a reactivation application back to the deactivated member record.
- **`public.deploy_recruitment_applicant(p_application_id uuid)`:**
  - For `reactivation_orientation`: allows deployment directly at Step 9 once Orientation is completed, sets `public.users.is_active = true` on `reactivating_user_id`, and preserves the member's existing RFID `member_id`, VMT details, avatar, and Sunday commitments.
  - For `reactivation_full`: resolves the target `public.users` row by `reactivating_user_id` first (falling back to `lower(email)`), reactivates `is_active = true`, updates profile/VMT/RFID/commitments, and preserves existing `avatar_object_key` when no new photo was uploaded.

---

## 3. Edge Functions & Audit Trail

- **`start-member-reactivation`** (`requireAdmin: true`, `requiredPermission: 'canWriteAdminData'`):
  - `mode: 'orientation'`: validates target member is deactivated, prevents duplicate active reactivations (returns existing `application_id` if already in progress), inserts a `reactivation_orientation` application at Step 3 (copying `avatar_object_key` and existing profile fields), seeds 8 pipeline transactions (Steps 1–2 and 4–8 `skipped`, Step 3 `pending`), and logs `start_member_reactivation` to `admin_audit_logs`.
  - `mode: 'bypass'`: requires `bypass_reason` (min 3 characters), sets `public.users.is_active = true`, appends an automated note via `add_member_note` containing the Sundays inactive, bypassed tier, and reason, and writes a `member_reactivation_bypass` record to `admin_audit_logs`.
- **`update-recruitment-stage`**:
  - Completing Step 3 (`orientation`) on a `reactivation_orientation` application jumps `current_step` directly to `9` (`deployment`) and bypasses the Step 4 DGroup endorsement gate.
- **`submit-recruitment-application`**:
  - Accepts optional `reactivating_user_id`, validates the target member is deactivated, sets `application_type = 'reactivation_full'`, and automatically reuses the target member's existing `avatar_object_key` if no new `avatar_image_base64` is uploaded.

---

## 4. UI Entry Points

1. **Recruitment Settings (`/admin/settings/recruitment` → General & Status):** Configure `orientation_sundays_threshold` and `full_recruitment_sundays_threshold`.
2. **Member Detail (`/admin/members/:id`):** For deactivated members (`is_active = false`), displays inactivity status and opens `ReactivateMemberDialog` with the required reactivation action and the expandable **Bypass Rule** provision.
3. **Pre-Filled Application (`/recruitment/apply?reactivateMemberId=<id>`):** Pre-fills personal/DGroup fields and previews the member's existing photo (with an option to replace it).
4. **Recruitment Pipeline (`/admin/recruitment`):** Displays `Reactivation · Orientation` and `Reactivation · Full` badges in desktop/mobile views and the applicant detail dialog, and streamlines Step 9 (`Step9DeploymentPanel`) for orientation reactivations.
