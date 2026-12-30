# Volunteer Recruitment Pipeline & Process Guide

This guide documents the end-to-end **Welcome Center Volunteer Recruitment** feature set in Welcome Hub — covering both the **operational ministry workflow** (for Recruitment Managers, VMT coordinators, interviewers, evaluators, and DGroup leaders) and the **technical architecture** (routes, RBAC permissions, database schema, RPCs, Edge Functions, email templates, and frontend modules).

> For detailed reactivation threshold math and member lifecycle rules, see [`docs/guides/inactive-member-reactivation.md`](inactive-member-reactivation.md). For business-readable Gherkin acceptance specs, see [`docs/features/20-recruitment/`](../features/20-recruitment/) and [`19.4-recruitment-settings.feature`](../features/19-admin-settings/19.4-recruitment-settings.feature).

---

## 1. Overview & Recruitment Roles

Welcome Hub manages prospective and returning Welcome Center volunteers from initial walk-in registration through screening, coaching, VMT registration, RFID issuance, and final deployment into the active member roster.

- **Recruitable Ministry Roles (`RECRUITMENT_ROLES`):**
  - `Usher`, `Prayer Coach`, `IMT Support`, `VMT Support`, and `Backroom Support` _(Note: `Backroom Support` is hidden from walk-in selection on `/recruitment/apply` but supported during Step 2 role confirmation, evaluation templates, CSV import, and reactivation)._
- **Application Types (`application_type`):**
  - `new` — Standard first-time volunteer applicant following all 9 steps.
  - `reactivation_orientation` — Moderately inactive returning member (`> 13` and `<= 26` Sundays inactive by default); starts directly at **Step 3 (Orientation)** and jumps straight to **Step 9 (Deployment)** upon completion, skipping Steps 1–2, 4–8, and DGroup endorsement.
  - `reactivation_full` — Long-inactive returning member (`> 26` Sundays inactive by default); pre-fills `/recruitment/apply` with existing profile/photo and completes the full 9-step pipeline.
  - `role_upgrade` — Active Non-Prayer Coach volunteer (`Usher`, `Backroom Support`, `VMT Support`, `IMT Support`) applying for a dual **Prayer Coach** role (initiated from `/admin/members/:id` → `/recruitment/apply?upgradeMemberId=<id>`, allowed even when recruitment is closed, skipping pre-qualification gates). Completes Step 1 (20-Q Survey + fresh DGroup Leader Endorsement) and Steps 2–5 with role locked to `Prayer Coach`, skips **Steps 7 & 8**, and also skips **Step 6** if their existing role (`source_member_role`) includes `Usher` or `Backroom Support` (VMT/IMT still complete Step 6). Step 9 appends `Prayer Coach` (e.g., `Usher / Prayer Coach`) while preserving existing RFID, VMT, and Sunday commitments.
- **Application Statuses:** `active`, `archived`, `on_hold`, `deployed`, `declined`, `withdrawn`.

---

## 2. End-to-End 9-Step Pipeline Flow

```mermaid
flowchart TD
    S1["Step 1: Registration & 20-Q Biblical Survey"] --> END["Auto-Send DGroup Leader Endorsement"]
    S1 --> S2["Step 2: Interview (Digital Interview Wizard)"]
    S2 -. "Allowed in parallel while on Step 2" .-> S3["Step 3: Orientation (Individual or Batch)"]
    S2 --> S3
    S2 -. "Repeat Step 2" .-> S2
    S3 -. "Return to Step 2" .-> S2

    END --> GATE{"DGroup Endorsement Approved or Admin Override?"}
    S3 -->|"Usher / Prayer Coach / VMT / Backroom"| GATE
    S3 -->|"IMT Support (Skips Steps 4–6)"| S7
    S3 -->|"Orientation-Only Reactivation"| S9

    GATE -- "Pending / Declined" --> LOCK["Step 4+ / Step 7 Locked (Schedule & Stage Outcome Hidden)"]
    GATE -- "Approved / Overridden" --> S4["Step 4: Observation"]

    S4 -. "Repeat Step 4" .-> S4
    S4 -->|"VMT Support (Skips Steps 5–6)"| S7
    S4 -->|"Usher / Prayer Coach / Backroom"| S5["Step 5: Evaluation (Role-Based Evaluation Wizard)"]
    S5 -. "Repeat Step 5" .-> S5
    S5 -. "Return to Step 4" .-> S4

    S5 --> ROLE{"Confirmed Role == Prayer Coach?"}
    ROLE -- "Yes" --> S6["Step 6: Prayer Coach Onboarding (Serve 1 Sunday as Usher)"]
    ROLE -- "No (Auto-Skipped)" --> S7["Step 7: CCF VMT Registration (DGroup Endorsement Required)"]
    S6 --> S7

    S7 --> S8["Step 8: RFID Releasing & Sunday Commitments"]
    S8 --> S9["Step 9: Final Deployment (Promote/Reactivate Member)"]
```

### Step-by-Step Operational Matrix

| Step  | Key                | Title                            | Who Acts                                             | Scheduling / Gate Rules                                                                                                                                                                                                    | Completion Requirements                                                                                                                                                                              |
| :---: | :----------------- | :------------------------------- | :--------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1** | `register`         | Registration and Biblical Survey | Staff / Kiosk (`canSubmitRecruitmentApplication`)    | Recruitment must be open in settings.                                                                                                                                                                                      | Eligibility gates passed, 40-field profile + photo + 20-Q Biblical Survey + attestation submitted. Auto-dispatches DGroup endorsement request.                                                       |
| **2** | `interview`        | Interview                        | Recruitment Manager + Assigned Interviewer           | Must be scheduled (coach optional at schedule time). Parallel Step 3 scheduling allowed. Repeatable (`repeat_step`).                                                                                                       | Scheduled session + assigned coach + **Confirmed Ministry Role** finalized. Digital Interview Wizard (`/recruitment/interview/:applicationId`) available for structured checklist & recommendation.  |
| **3** | `orientation`      | Orientation                      | Recruitment Manager                                  | Can be scheduled individually or in bulk (**Batch Schedule Orientation**), including in parallel while on Step 2. Can return to Step 2 (`return_to_interview`).                                                            | Scheduled session + assigned facilitator/coach. Completing Step 3 on `reactivation_orientation` jumps to Step 9; on `IMT Support` skips Steps 4–6 and jumps to Step 7.                               |
| **4** | `observation`      | Observation                      | Recruitment Manager + Assigned Coach                 | **Gated by DGroup Leader Endorsement** (scheduling & Stage Outcome are hidden until endorsement is approved or overridden in the **DGroup Endorsement** tab). Skipped for `IMT Support`. Repeatable (`repeat_step`).       | Approved/overridden endorsement + scheduled session + assigned coach. Completing Step 4 on `VMT Support` skips Steps 5–6 and jumps to Step 7.                                                        |
| **5** | `evaluation`       | Evaluation                       | Recruitment Manager + Assigned Evaluator             | Requires DGroup endorsement approval. Skipped for `IMT Support` and `VMT Support`. Repeatable (`repeat_step`) or can return to Step 4 (`return_to_observation`).                                                           | Scheduled session + assigned evaluator + confirmed role. Role-based Evaluation Wizard (`/recruitment/evaluation/:applicationId`) computes weighted score and recommendation band.                    |
| **6** | `onboarding`       | Prayer Coach Onboarding          | Recruitment Manager                                  | **Role-conditional:** Required only when `confirmed_role === 'Prayer Coach'` (serve 1 Sunday as an Usher). Automatically marked `skipped` for all other roles (`Usher`, `IMT Support`, `VMT Support`, `Backroom Support`). | Scheduled session + completion confirmation.                                                                                                                                                         |
| **7** | `vmt_registration` | CCF VMT Registration             | Applicant (self-service) or Recruitment Manager      | External CCF VMT registration link configured in Recruitment Settings. Requires approved/overridden DGroup endorsement (excluding `reactivation_orientation`).                                                             | Approved/overridden DGroup endorsement + `ccf_vmt_id` and `ccf_vmt_date` recorded.                                                                                                                   |
| **8** | `rfid_releasing`   | RFID and Service Commitments     | Applicant (commitments) + Recruitment Manager (RFID) | Applicant can select preferred Sunday slots (`9AM`, `12NN`, `3PM` across 1st–5th Sundays) via tracking portal; manager assigns RFID tag.                                                                                   | `assigned_rfid_member_id` and Sunday service commitments recorded.                                                                                                                                   |
| **9** | `deployment`       | Deployment                       | Deployer (`canDeployRecruitment`)                    | Requires DGroup endorsement approval (except `reactivation_orientation`).                                                                                                                                                  | Promotes applicant into `public.users` (or reactivates returning member), assigns RFID/commitments/avatar, sets status to `deployed`, expires tracking link, and sends welcome email + notification. |

---

## 3. Feature Set & Operational Workflows

### 3.1 Walk-In Intake & Application Wizard (`/recruitment/apply`)

- Restricted to authenticated staff/kiosk accounts holding `canSubmitRecruitmentApplication` (also surfaced via the `RecruitmentHubBanner` on `/` when recruitment is open).
- **Pre-Qualification Gate (`RecruitmentPreGateSection`):** Checks global open/closed status, age range, minimum DGroup tenure, and GLC completion requirements configured in Recruitment Settings.
- **Multi-Step Intake (`ApplicantApplicationWizard`):** Captures personal/demographic details, work & emergency contact, spiritual background & GLC status, DGroup & leader details, headshot upload or live camera capture, 20-question Biblical Survey, privacy waiver, and applicant attestation.
- **Full Reactivation Pre-Fill:** Navigating to `/recruitment/apply?reactivateMemberId=<id>` displays a **Member Reactivation Application** banner and pre-fills the returning member's existing profile, DGroup info, and avatar.
- **Post-Submission:** Creates the `recruitment_applications` row and Step 1 transaction, generates a unique `access_token` magic tracking link, dispatches `recruitment-application-received` to the applicant, and creates a `recruitment_endorsement` approval request emailing `approval-review-request` to the DGroup leader.

### 3.2 Applicant Progress Portal (`/recruitment`)

- Applicants open their personalized magic link (`/recruitment?token=<access_token>`) without needing to sign in (signed-in applicants can also view via email-matched `get_my_recruitment_application`).
- Displays target role, status, completion percentage bar, live 9-step timeline, and DGroup leader endorsement status.
- **Self-Service Actions:** Resend endorsement email (while pending), confirm Step 7 CCF VMT registration (`complete_vmt`), and select Step 8 Sunday service commitments (`save_commitments`).
- **Automatic Link Expiration:** Tracking links automatically expire once an application becomes `deployed` (directing the volunteer to `/profile`), `archived`, or `withdrawn`.

### 3.3 DGroup Leader Endorsement & Admin Override

- **Leader Review (`/approvals/review/:token`):** DGroup leaders open their tokenized magic link to complete the dynamic endorsement attestation questionnaire and approve or decline the applicant.
- **Pipeline Enforcement:** Both the frontend UI (`StepCoachingSessionPanel`) and backend (`update-recruitment-stage`) enforce that Step 4+ scheduling and completion remain locked until the DGroup endorsement is approved (excluding `reactivation_orientation`).
- **Multi-Attempt Lifecycle (`DGroupEndorsementPanel` & `ApplicantProfilePanel`):**
  - Only one endorsement request can be pending per applicant at a time.
  - **Resend Endorsement Email** (`primaryOutline` button with `ConfirmDialog` confirmation) is available in both the **DGroup Endorsement** and **Applicant Profile** views while pending.
  - **Change DGroup Leader** supersedes any pending request and sends a new link; if the applicant was already endorsed, changing the leader resets status to `Pending Leader Review`, re-locks Step 4/9, and preserves prior attestations in **Endorsement History**.
  - **Request Endorsement Again** allows re-requesting after a decline while preserving prior decline notes in history.
- **Audited Admin Override Fill-Out (`OverrideEndorsementDialog`):**
  - Users with `canOverrideRecruitmentEndorsement` (seeded to `super_admin` and `admin`) see **Override & Fill Out** on pending endorsements in the **DGroup Endorsement** panel.
  - Allows filling out the endorsement questionnaire on the leader's behalf with a mandatory override justification reason, submitted through `process-approval-decision`, logged to `admin_audit_logs`, and displayed with an **Admin Override** provenance banner.

### 3.4 Digital Interview (Step 2), Role-Based Evaluation (Step 5) & Coach Assignments (`/assignments`)

- **Coach Assignments Workspace (`/assignments`):** Signed-in interviewers, evaluators, and coaches view their assigned Steps 2–6 sessions (`list_my_recruitment_assignments`), inspect applicant details (`AssignmentDetailDialog`), add step notes, and launch the Interview or Evaluation wizards directly.
- **Step 2 Digital Interview Wizard (`/recruitment/interview/:applicationId`):**
  - Accessible to assigned Step 2 interviewers (while Step 2 is open) and Recruitment Managers (`canManageRecruitment`, including post-completion edits and walk-in starts before scheduling).
  - Supports saving **Drafts** and **Submitting** structured checklist items, role-specific interview questions, and final recommendation (`recommended`, `needs_follow_up`, `not_recommended`), snapshotting the active `interview_template` on submit.
- **Step 5 Role-Based Evaluation Wizard (`/recruitment/evaluation/:applicationId`):**
  - Accessible to assigned Step 5 evaluators and Recruitment Managers (`canManageRecruitment`).
  - Loads the configured role template (`Usher`, `Prayer Coach`, `IMT Support`, `VMT Support`, `Backroom Support`) with metadata fields, conditional section visibility, 1–4 / N/A criterion ratings, and auto-computed total score, rating, and recommendation band (with optional evaluator override + justification). Snapshots the role template on submit.

### 3.5 Admin Recruitment Pipeline & Applicant Review Dialog (`/admin/recruitment`)

- **Pipeline Listing (`AdminRecruitmentPage`):**
  - Responsive infinite-scroll list (`RecruitmentTable` on desktop, `RecruitmentMobileList` on mobile via `useIsMobileViewport`).
  - Filters by status (`Active`, `Archived`, `On Hold`, `Deployed`, `Declined`, `Withdrawn`, `All`), current step (Steps 1–9), and desired/confirmed role, plus debounced search across name, nickname, email, phone, and DGroup leader.
  - Supports direct deep-linking to open a specific applicant's review dialog (used by Hub Calendar and reactivation flows).
  - **Actions Menu:** `Export CSV` (42-column canonical dataset with Asia/Manila timestamps, available to all reviewers), `Import Legacy CSV` (`canManageRecruitment`), and `Recruitment Settings` (`canManageRecruitment`).
- **Master-Detail Applicant Review Dialog (`RecruitmentApplicantDetailDialog`):**
  - **Desktop (`lg:` and up):** Collapsible left navigation sidebar (`RecruitmentDialogSidebar`, toggled via `PanelLeftClose`/`PanelLeftOpen` in the header) uniting **9-Step Pipeline** (`Step X of 9` / `Deployed` with `Current`, `Parallel`, `Skipped`, and `Done` indicators) and **Forms & Records** (`Interview Form` [hidden for orientation reactivations], `Evaluation Form` [hidden for `IMT Support`, `VMT Support`, and orientation reactivations], `Biblical Survey` with score badge, `DGroup Endorsement` with live status badge, `Applicant Profile`, and `Transaction History` with count badge).
  - **Mobile (`< lg`):** Compact section switcher bar below the applicant header that opens a viewport-pinned slide-over navigation drawer (`fixed inset-0 z-[60]`), auto-closing on selection.
  - **Natural Overlay Scroll:** Uses the root `Dialog` overlay scroll with no fixed dialog height or trapped internal body scrollbar.
  - **Sub-Modal Scheduling (`ScheduleSessionConfirmDialog`):** Active coaching steps display a compact read-only session summary card (`CoachingScheduleActionBar`) with **Schedule Session** / **Update Schedule** / **Cancel Schedule**. Clicking Schedule/Update/Repeat opens the scheduling sub-modal containing interactive `ReviewerUserPicker` and `SundayDateTimePicker` (whose calendar popover portals viewport-centered into `document.body` to prevent overflow). Return actions (`Return to Step 2` / `Return to Step 4`) stay confirmation-only.
  - **Clean Stage Outcome & Gate Visibility:** `Stage Outcome` (`Complete Step`, repeat, and return buttons) is hidden whenever required details are missing (`!canComplete`), showing only the actionable `FormErrorSummary` checklist. On Step 4+, **Schedule Session** is also hidden until DGroup endorsement is approved or overridden.
  - **Collaborative Notes, Attempts, Profile Editing & Archive:** Header chips open `StepRecruiterNotesDialog` (append-only chronological notes with author avatar) and `StepAttemptsHistoryDialog`. `ApplicantProfilePanel` supports inline editing (`EditApplicantDetailsDialog`) and avatar upload/camera capture (`EditableApplicantAvatar`). Active applicants can be archived with a required reason and restored; deployed applicants cannot be archived.
  - **Share / Print Applicant Info Sheet (`ShareApplicantInfoDialog`):** Generates a light-locked `ImageCanvas` PNG or browser-printable summary with toggles for Emergency Contact, 9-Step Pipeline Progress, and Biblical Survey Summary.

### 3.6 Batch Operations & Legacy CSV Import

- **Batch Schedule Orientation (`ScheduleOrientationDialog`):** 2-step dialog to filter eligible Step 2/3 applicants (`All Eligible`, `Unscheduled`, `Already Scheduled`), multi-select, and schedule a shared Sunday orientation date/time + optional facilitator via `batch-schedule-orientation`.
- **Batch Step Completion (`BatchCompleteStepDialog`):** Bulk-completes scheduled Steps 2–6 sessions via `batch-complete-recruitment-step`, supporting per-applicant reviewer assignment for unassigned sessions, shared completion notes, and Step 4 endorsement override when authorized.
- **Legacy Recruitment CSV Import (`/admin/recruitment/import`):** Downloadable 42-column CSV template, browser-side parsing and validation preview (`Total Rows`, `Ready to Import`, `Duplicate Skip`, `Errors` summary cards + filter tabs + search), confirmation dialog, and atomic import via `bulk-import-recruitment-applications` → `apply_bulk_recruitment_import`.

### 3.7 Reminders, Hub Calendar & Settings

- **Hub Calendar Integration (`/admin/hub-calendar`):** `DateRecruitmentsSection` displays scheduled Steps 2–6 sessions for the selected Sunday with quick deep-links into `RecruitmentApplicantDetailDialog`, **Print All** (`PrintAllRecruitmentsPortal`), and manual **Send Reminders** (`canManageRecruitment`).
- **Automated Reminders (`cron-upcoming-recruitment-reminders`):** Scheduled every Friday at 09:00 AM Asia/Manila (`0 1 * * 5` UTC) via `pg_cron` (`upcoming_recruitment_reminders_friday_morning`), configurable in `/admin/settings/system` → **Automated Jobs**. Dispatches email, Web Push, and in-app reminders to scheduled applicants, assigned coaches, and configured leadership digest roles.
- **Recruitment Settings (`/admin/settings/recruitment`):** 6-tab settings editor backed by `app_settings` (`key = 'recruitment'`):
  1. **General & Status** — Global intake open/closed toggle, eligibility pre-qualification rules, external VMT URL, Step 3 Orientation instructions, and Member Reactivation Rules thresholds.
  2. **Roles & Applicant Copy** — Recruitable role descriptions, responsibilities, categories, privacy waiver, and applicant attestation statements.
  3. **Doctrinal Survey Questions** — 20-Question Biblical Survey bank (statement, expected True/False answer, Biblical guide, active flag).
  4. **Interview Form** — Configurable Step 2 digital interview checklist items, role-specific prompt questions, and live preview (`InterviewFormPreviewDialog`).
  5. **Evaluation Forms** — Role-specific Step 5 evaluation templates (metadata fields, conditional sections, weighted criteria, score recommendation bands) with live interactive preview (`EvaluationFormPreviewDialog`).
  6. **DGroup Endorsement Prompts** — Dynamic leader endorsement questions, help text, active/required flags.

---

## 4. Technical Architecture Reference

### 4.1 Routes & RBAC Matrix

| Route                                    | Route Key                  | Access / Permission                                   | Purpose                                                                     |
| :--------------------------------------- | :------------------------- | :---------------------------------------------------- | :-------------------------------------------------------------------------- |
| `/recruitment`                           | `recruitment`              | Public token (`?token=`) or signed-in applicant       | Applicant progress portal & self-service VMT / commitments                  |
| `/recruitment/apply`                     | `recruitmentApply`         | `canSubmitRecruitmentApplication`                     | Walk-in intake wizard & full reactivation pre-fill (`?reactivateMemberId=`) |
| `/approvals/review/:token`               | `approvalReview`           | Public approval token                                 | DGroup leader endorsement review wizard                                     |
| `/assignments`                           | `assignments`              | Authenticated user                                    | Coach / interviewer / evaluator assigned sessions workspace                 |
| `/recruitment/interview/:applicationId`  | `recruitmentInterview`     | Assigned Step 2 interviewer or `canManageRecruitment` | Step 2 Digital Interview Wizard                                             |
| `/recruitment/evaluation/:applicationId` | `recruitmentEvaluation`    | Assigned Step 5 evaluator or `canManageRecruitment`   | Step 5 Role-Based Evaluation Wizard                                         |
| `/admin/recruitment`                     | `adminRecruitment`         | `canReviewRecruitment` or `canManageRecruitment`      | Admin Recruitment Pipeline & Applicant Review Dialog                        |
| `/admin/recruitment/import`              | `adminRecruitmentImport`   | `canManageRecruitment`                                | Legacy 42-column Recruitment CSV Import                                     |
| `/admin/settings/recruitment`            | `adminSettingsRecruitment` | `canManageRecruitment`                                | 6-tab Volunteer Recruitment Settings                                        |

**RBAC Permissions (`src/lib/domain/auth/permissionCatalog.ts`):**

- `canReviewRecruitment` — Read-only pipeline access, applicant inspection, info sheet export/print, CSV export, Hub Calendar recruitment list.
- `canManageRecruitment` — Full pipeline mutations, scheduling, batch actions, notes, profile/avatar editing, archive/restore, legacy CSV import, settings, manual reminder dispatch.
- `canOverrideRecruitmentEndorsement` — Fill out & submit pending DGroup leader endorsements on a leader's behalf with audited reason (seeded to `super_admin` and `admin`).
- `canDeployRecruitment` — Execute Step 9 final deployment into `public.users`.
- `canSubmitRecruitmentApplication` — Access `/recruitment/apply` and submit walk-in applications.
- `canWriteAdminData` — Required for `start-member-reactivation` on the Members detail page.

### 4.2 Database Schema & RPCs

**Core Tables:**

- `public.recruitment_applications` — Master applicant record, JSONB background/DGroup/survey/commitments, `current_step`, `status`, `application_type`, `dgroup_approval_id`, `access_token`, `vmt_*`, `assigned_rfid_member_id`, `reactivating_user_id`, `promoted_user_id`, `deployed_at`. Audited via `audit_recruitment_applications_trigger`.
- `public.recruitment_pipeline_transactions` — Immutable attempt-level stage transitions (`step_number`, `step_key`, `attempt_number`, `transaction_type`, `from_step`, `to_step`, `status`, `assigned_reviewer_id`, `assigned_reviewer_name`, `scheduled_at`, `completed_at`, `rubric_data`, `notes`).
- `public.recruitment_step_notes` — Append-only per-step collaborative notes thread.
- `public.recruitment_interview_sheets` — Step 2 interview drafts/submissions with `template_snapshot`.
- `public.recruitment_evaluation_sheets` — Step 5 role-specific evaluation drafts/submissions with computed score/rating/recommendation and `template_snapshot`.
- `public.approval_requests` — Shared unified approval table (`entity_type = 'recruitment_endorsement'`) linked via `dgroup_approval_id`.
- `public.app_settings` — Stores `key = 'recruitment'` configuration and `upcoming_recruitment_reminders` schedule/digest settings.

**Key RPCs:**

- `get_public_recruitment_config`, `get_my_recruitment_application`, `get_recruitment_application_by_token`
- `complete_recruitment_vmt_registration`, `deploy_recruitment_applicant`, `apply_bulk_recruitment_import`, `apply_approval_decision`
- `list_my_recruitment_assignments`, `get_my_recruitment_assignment_detail`, `is_recruitment_reviewer`

### 4.3 Edge Functions Catalog

| Edge Function                          | Auth / Permission                                                                                    | Responsibility                                                                                                                                                                                                                                                                                 |
| :------------------------------------- | :--------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `submit-recruitment-application`       | `canSubmitRecruitmentApplication`                                                                    | Validates intake & survey, creates application + Step 1 tx + endorsement request, sends emails                                                                                                                                                                                                 |
| `update-recruitment-stage`             | Bearer auth (`canManageRecruitment` or assigned reviewer for `add_note`) or applicant `access_token` | Handles 14 actions: `update_stage`, `repeat_step`, `return_to_interview`, `return_to_observation`, `cancel_schedule`, `add_note`, `archive_applicant`, `restore_applicant`, `update_profile`, `upload_avatar`, `request_endorsement`, `resend_endorsement`, `complete_vmt`, `save_commitments` |
| `deploy-recruitment-applicant`         | `canDeployRecruitment`                                                                               | Promotes/reactivates applicant via `deploy_recruitment_applicant` RPC, sends welcome email & audit log                                                                                                                                                                                         |
| `batch-schedule-orientation`           | `canManageRecruitment`                                                                               | Bulk-schedules Step 3 orientation sessions & queues notifications                                                                                                                                                                                                                              |
| `batch-complete-recruitment-step`      | `canManageRecruitment`                                                                               | Bulk-completes scheduled Steps 2–6 sessions with optional reviewer assignment & endorsement override                                                                                                                                                                                           |
| `bulk-import-recruitment-applications` | `canManageRecruitment`                                                                               | Imports validated legacy CSV rows via `apply_bulk_recruitment_import` RPC                                                                                                                                                                                                                      |
| `save-recruitment-interview`           | `canManageRecruitment` or assigned Step 2 interviewer                                                | Saves draft or submits Step 2 digital interview sheet                                                                                                                                                                                                                                          |
| `save-recruitment-evaluation`          | `canManageRecruitment` or assigned Step 5 evaluator                                                  | Saves draft or submits Step 5 role-based evaluation sheet with auto-scoring                                                                                                                                                                                                                    |
| `start-member-reactivation`            | `canWriteAdminData`                                                                                  | Evaluates inactive Sundays and initiates `orientation` reactivation or audited `bypass`                                                                                                                                                                                                        |
| `update-recruitment-settings`          | `canManageRecruitment`                                                                               | Updates `app_settings` (`key = 'recruitment'`) including interview & evaluation templates                                                                                                                                                                                                      |
| `cron-upcoming-recruitment-reminders`  | `canManageRecruitment` / Cron / Service role                                                         | Dispatches applicant, coach, and leadership digest reminders (email + push + in-app)                                                                                                                                                                                                           |
| `process-approval-decision`            | Approval token or `canOverrideRecruitmentEndorsement` (override)                                     | Processes DGroup leader endorsement decisions and audited admin endorsement overrides                                                                                                                                                                                                          |

### 4.4 Email Templates (`supabase/functions/_shared/emailTemplates/registry.ts`)

| Template Slug                      | HTML Source (`email-templates/`)        | Trigger                                                              |
| :--------------------------------- | :-------------------------------------- | :------------------------------------------------------------------- |
| `recruitment-application-received` | `recruitment-application-received.html` | Step 1 submission confirmation + magic tracking link                 |
| `approval-review-request`          | `approval-review-request.html`          | Initial, changed-leader, or resent DGroup leader endorsement request |
| `recruitment-stage-update`         | `recruitment-stage-update.html`         | Individual or batch stage scheduling and completion updates          |
| `recruitment-deployment`           | `recruitment-deployment.html`           | Step 9 final deployment welcome email                                |
| `recruitment-activity-reminder`    | `recruitment-activity-reminder.html`    | Friday cron / manual reminder to scheduled applicants                |
| `recruitment-coach-reminder`       | `recruitment-coach-reminder.html`       | Friday cron / manual reminder to assigned coaches                    |
| `recruitment-upcoming-digest`      | `recruitment-upcoming-digest.html`      | Friday cron / manual digest to configured leadership roles           |

### 4.5 Frontend Code Map

- **Domain Logic, Schemas & API:** `src/lib/domain/recruitment/` (`constants.ts`, `types.ts`, `api.ts`, `schemas/`, `csv-import/`, interview & evaluation scoring helpers).
- **React Query Hooks:** `src/hooks/domain/recruitment/{queries,mutations}/` (one hook per file; all Edge/DB calls go through `src/lib/domain/recruitment/api.ts`).
- **Pages & Components:**
  - `src/pages/recruitment/` — Progress portal, Walk-in apply wizard, Step 2 Interview wizard, Step 5 Evaluation wizard.
  - `src/pages/assignments/` — Coach/reviewer assignments workspace.
  - `src/pages/admin/recruitment/` — Pipeline page, `components/dialog/` (master-detail review dialog, sidebar, scheduling sub-modal, step panels, endorsement & override dialogs, interview/evaluation summaries, share/print card), and `import/`.
  - `src/pages/admin/settings/recruitment/` — 6-tab Recruitment Settings page.
  - `src/pages/home/components/RecruitmentHubBanner.tsx` & `src/pages/admin/hub-calendar/components/selected-date-details/DateRecruitmentsSection.tsx`.
