# AI Agent Operational Guidelines (`AGENTS.md`)

This file contains the core principles, architecture rules, and domain logic constraints for this repository. **All AI Agents MUST read and follow these instructions** before proposing or making changes.

## 1. Agent Workflow & Planning Mode

- **Deep Planning Mode**: Before making changes or creating an execution plan, you must ALWAYS enter a deep planning mode by asking clarifying questions to confirm the user's expectations and assumptions. Never assume requirements.
- **Verification & Fast Pre-Commit**: Validate changes using `npm run precommit`. This fast check validates formatting, linting, TypeScript types, related Vitest tests, and Deno Edge Function tests for all staged, unstaged, and untracked changed files in ~2-6s.
- **CI Gate**: `npm run ci:gate` runs the full repository test suite and coverage reports for CI pipeline validation. Agents must use `npm run precommit` (or targeted test commands) for validating work instead of running the full `ci:gate`.
- **PR Management & Merging**: AI Agents must **NEVER** approve, auto-merge, or merge Pull Requests into `main` (or any branch). Agents may only create feature branches, commit changes, and open PRs (`gh pr create`). All PR approvals and merges are strictly reserved for the USER.
- **Formatting**: If formatting fails, run `npm run format`.

## 2. Core Coding Standards & TypeScript Rules

- **Strict Typing**: Do NOT use `any` types.
- **No Linter Overrides**: Do NOT override linter rules with `@typescript-eslint/no-explicit-any` comments. Always prefer strict TypeScript typing, schema inference (e.g., Zod), and generics.
- **Tech Stack**: This project uses React 19, Vite, TypeScript, TailwindCSS, Supabase, React Query, and Zod. Ensure all solutions align with these tools.
- **React Anti-Patterns & Hook Rules**:
  - **No Inactive Event Listeners**: Never register `document` or `window` event listeners without guarding on the open/active state (`if (!isOpen) return;`).
  - **No Trivial Memoization**: Do NOT wrap cheap primitive expressions, booleans, or nullish fallbacks in `useMemo` (e.g., `a || b`, `Math.round(...)`, `raw ?? []`); derive them inline during render.
  - **Stable Memo Dependencies**: Ensure `useMemo` dependency arrays only contain stable references. Never instantiate arrays or object literals inside render and pass them into dependency arrays.
  - **No Mutations in Effects**: Never trigger mutations, network submissions, or cascading state chains inside `useEffect`. Orchestrate submissions directly from event handlers.
  - **Form State with RHF**: Do NOT use `useState` for form fields; use React Hook Form (`register`, `useWatch`) and `useFieldArray` for array structures.
  - See `.agent/skills/react-best-practices/references/anti-patterns.md` for full guidance.
- **UI Theme & Styling Rules (Class-Based Dark Mode & Semantic Tokens)**:
  - **Canonical Design System Reference**: Before building or modifying any UI, consult [`DESIGN.md`](DESIGN.md) for the authoritative Light & Cool Slate Dark palette, CSS variables, typography scale, border radii, shadows, animations, component catalog (`Button`, `Badge`, `Dialog`, `Tabs`, `ListTable`, `MobileCard`, etc.), and ergonomics checklist.
  - **Semantic Tokens First**: Strictly prefer CSS-variable design tokens (`text-text`, `text-muted`, `bg-surface`, `bg-surface-hover`, `bg-surface-subtle`, `bg-background`, `border-border`, `text-primary`, `bg-primary`, `bg-accent`, `text-danger`) over hardcoded `bg-white` or raw neutral Tailwind utilities (`neutral-*`, `gray-*`, `slate-*`) for backgrounds, surfaces, borders, or typography.
  - **Controlled Class-Based Dark Mode (`darkMode: 'class'`)**: Dark mode is toggled via `<html class="dark">` through `ThemeProvider` / `useTheme` (`light` | `dark` | `system`, default `system`). Only use `dark:` modifiers for translucent semantic tints/alerts/badges that do not map to a `:root`/`.dark` CSS variable — never scatter `dark:bg-neutral-*` on standard surfaces that should use `bg-surface` / `bg-background`. `ImageCanvas` PNG exports stay light-locked via `.theme-light`.
- **Admin UI Layout & Component Standards**:
  - **Admin Layout Shell**:
    - All admin listing and management views MUST use `AdminPageShell` with its subcomponents: `AdminPageShell.Header`, `AdminBaseNavigation`, `AdminPageShell.Filters`, and `AdminPageShell.Content`.
    - ALWAYS render `<AdminBaseNavigation />` as a direct sibling right below `<AdminPageShell.Header>` — NEVER pass it into `navLinks` (which double-wraps it in a second `border-b` + `<nav>`).
    - All `/admin/settings/*` pages MUST use `<AdminPageShell wide>` and include `breadcrumbs` (`Settings > <Page Title>`).
    - Header secondary navigation links (shortcuts to sibling/sub-pages) MUST use `variant="outline"` so solid `default` is reserved for the primary page CTA.
  - **Responsive Data Lists (Desktop vs Mobile)**: Admin data views must use `useIsMobileViewport` to conditionally render:
    - **Desktop**: `ListTable` primitives (`ListTableHead`, `ListTableHeaderRow`, `ListTableHeaderCell`, `ListTableBody`, `ListTableRow`, `ListTableCell`).
    - **Mobile**: `MobileCard` primitives (`MobileCardHeader`, `MobileCardBody`, `MobileCardContent`, `MobileCardActions`).
  - **Filter Toolbars & Controls**:
    - Segmented status filters, inline mode toggles, and view switches MUST use `ButtonGroup`.
    - Page-level section tabs MUST use `Tabs` (`TabsList` + `TabsTrigger`) placed directly below `<AdminBaseNavigation />` (never wrapped inside `AdminPageShell.Filters` or `AdminPageShell.Content`, and never using `ButtonGroup` for top-level page tabs). Inline section-level underline tab bars MUST use `UnderlineTabs`.
    - Search bars MUST use `SearchInputField`.
    - Dropdowns MUST use `FormSelectField` (never raw HTML `<select>`).
  - **Status Badges**: Use `Badge` with semantic variants (`default`, `secondary`, `accent`, `destructive`, `outline`) rather than custom raw-color pill containers.
  - **User Avatars**: Whenever displaying users, requesters, volunteers, or attendees in lists, tables, cards, dialogs, or drawers, ALWAYS include the `Avatar` component with `avatarObjectKey` and `name` fallback.
  - **Domain Text, Field Labels & Option Consistency**:
    - **Never Invent UI Text or Labels**: NEVER invent arbitrary labels, uppercase headings, or synthetic option names (e.g. inventing `"TARGET AUDIENCE"`, `"Church Members Only"`, or `"Open Public Only"`).
    - **Inspect & Mirror Existing Terminology**: Always inspect existing domain pages, components, and schemas to reuse established labels, casing, and select option lists (e.g. Forms `Audience` with `'Members and Public'`, `'Members Only'`, `'Public Only'`; Events `Allow Public Registrations` with `'Members + Public'`, `'Members'`, `'Public'`).
    - **Use Component Label Props Directly**: Pass `label="..."` directly to shared form primitives (`FormSelectField`, `FormInputField`, `FormTextareaField`) instead of detaching inputs from raw uppercase `<label>` elements.
    - **Dropdown Placeholder Discipline**: When a required dropdown has an initial valid value selected, explicitly pass `placeholder=""` so `FormSelectField` does not render a redundant `"Select..."` option that clears required state.
  - **Dialog & Modal Scroll/Overflow Ergonomics**:
    - **No Blind `overflow-y-auto` on `Dialog.Body`**: Never add `overflow-y-auto` or fixed max-heights to `Dialog.Body` when content naturally fits within the modal. The root `Dialog` container already handles page-level scrolling. Placing `overflow-y-auto` on `Dialog.Body` creates double scrollbars and traps/clips floating popovers and dropdowns (`FormSelectField`).
    - **Colocate Scrolling to Inner Dynamic Lists**: When rendering long, dynamic item lists inside a modal (e.g., question/field lists, attendee lists), keep `Dialog.Body` natural and apply scroll classes (`max-h-[...] overflow-y-auto pr-1`) directly to the inner list container. This keeps modal headers, tab toolbars, and action footers sticky and visible at all times.
    - **Form Hierarchy & Dropdown Occlusion**: In modal forms, order fields so primary content inputs (e.g. prompt textareas) come first, followed by secondary dropdowns/settings. This prevents open dropdown menus from obscuring primary inputs. Set `textareaClassName="resize-none"` on textareas within dialogs to avoid breaking modal geometry.
    - **Dialog Footer Buttons Full Width on Mobile**: Keep action buttons as direct children (or inside React fragments `<>`) of `Dialog.Footer` without unnecessary intermediate wrapping `<div>`s. `Dialog.Footer` automatically provides `flex-col-reverse sm:flex-row [&>button]:w-full sm:[&>button]:w-auto` so buttons are 100% full-width on mobile viewports.
    - **Responsive Alert & Error Summary Banners**: Alert and validation banners (`AlertBanner`, `FormErrorSummary`) must use responsive flex direction (`flex-col sm:flex-row`). On mobile devices, message content and bulleted checklists must occupy 100% card width to prevent cramped multi-line text wrapping, with action buttons placed below the message and stretched full width (`[&>button]:w-full justify-center`).

## 3. Architecture & Code Organization

- **Domain Hooks**: Domain hooks must reside in `src/hooks/domain/`.
  - Supabase database operations (`.from`, `.rpc`) and Edge Function calls must live in `src/lib/domain/<feature>/api.ts` as explicitly named, strongly typed functions re-exported from the feature barrel; hooks call these functions.
  - Edge Function calls MUST use `createEdgeFunctionCaller` from `@/lib/infrastructure` rather than calling `supabase.functions.invoke` directly.
  - Hook files must not import `supabase`, except for `supabase.auth` and `supabase.storage` operations.
  - Do NOT create data abstraction files inside `src/hooks/`.
  - Each hook must be defined in its own file.
- **Pagination**: Admin paginated data views (Events, Members, Member Registrations, Public Registrations) must use the `useInfiniteScrollTrigger` custom hook (`src/hooks/utils/useInfiniteScrollTrigger.ts`). It utilizes `IntersectionObserver` for infinite scroll pagination via React Query's `useInfiniteQuery`.
- **Legal/Org Config**: Application legal and organization configuration details (app name, organization name, privacy contact email) are defined centrally in `src/config/constants/legal.ts`.
- **HTML-to-Image Sharing**: Any "share as image" feature must use the `ImageCanvas` compound component pattern (`<ImageCanvas.Provider>`, `<ImageCanvas>`, `<ImageCanvas.Actions>`, `<ImageCanvas.CancelButton>`) or `useImageCanvasGroup` (multiple cards, captured sequentially) from `@/components/ui`. Do not call `html-to-image`, `navigator.share`, or `navigator.clipboard.write` directly in dialogs. Non-React helpers (render options, `ensureResourcesReady`, `shareFiles`, device detection) live in `src/lib/infrastructure/share-image/`.
- **Database Views & RLS**: All public database views created in `supabase/migrations/` (`create or replace view ...`) MUST be created `with (security_invoker = true)`. By default, PostgreSQL views execute with owner privileges and bypass underlying RLS policies, triggering an "Unrestricted" warning in Supabase Studio. Declaring `with (security_invoker = true)` ensures the view runs under the querying caller's credentials and strictly respects table RLS.
- **Tech Debt**: The React codebase technical debt audit and multi-phase refactoring roadmap are documented in `docs/analysis/tech-debt-analysis.md`. Refer to this document before embarking on large refactors.

## 4. Authentication, Roles & Security

- **Authentication Flows**:
  - Non-admin users signing in via Google OAuth maintain an active Supabase session.
  - Email/password login remains strictly for Admin authentication.
- **Authorization, RBAC & Routing**:
  - **Backend-Driven RBAC**: Role definitions live in `public.admin_roles` (seeded with built-in system roles `super_admin`, `admin`, `slod`, `vmt`, `imt`, `kiosk` plus custom roles) and role-to-permission grants live in `public.admin_role_permissions` (FK to `admin_roles`), evaluated on the backend via `public.has_admin_permission(p_permission)` (which also powers `is_super_admin()`, `is_admin()`, `is_admin_viewer()`, `is_admin_member_viewer()`, `is_check_in_operator()`, and `is_recruitment_reviewer()`) and in Edge Functions via `requiredPermission` on `useEdgeHook` / `requireAdminAccess` (defaulting to `canWriteAdminData` when `requiredPermission` is omitted).
  - **Frontend Permission Resolution**: `fetchAdminAuthState` calls the `get_my_admin_auth_context` RPC to retrieve `{ role, permissions }` from the database. `useAdminAuthQuery()` exposes a memoized `can(permission)` helper backed by `canAdminPerform`. Route definitions in `src/config/constants/routes.ts` and `RequireAdminAuth` gate access via `requiredPermission` and `can(requiredPermission)`.
  - Access to admin-restricted routes (`RequireAdminAuth`) automatically redirects non-admin sessions to `/404` to mask admin routes.
  - The `/profile` route displays a read-only view of member details and event history for non-admin users. This is authorized via session email matching (`lower(email) = lower(auth.jwt() ->> 'email')`) on `public.users` RLS and the `get_member_event_history` RPC.
  - See [`docs/guides/rbac-architecture.md`](docs/guides/rbac-architecture.md).
- **Super-Admin Role Management & Audit Logs**:
  - The role & assignment management page is at `/admin/settings/roles` and is strictly restricted to `super_admin` users (`canManageAdminRoles`).
  - Organized into two tabs: **User Assignments** (`get_admin_roles`, `list_auth_users`, `manage-admin-role`) and **Roles & Permissions** (`list_rbac_roles`, `manage-rbac-role`) for creating/deleting custom roles and editing permissions, labels, and descriptions on custom and non-`super_admin` system roles. `super_admin` is protected from modification and both `canManageAdminRoles` and `canViewAuditLogs` are strictly exclusive to `super_admin`.
  - The immutable audit trail UI is at `/admin/settings/audit-logs` (`canViewAuditLogs`), backed by `list_admin_audit_logs`, `get_admin_audit_log_facets`, and `export-audit-logs-csv` (`audit-logs-{timestamp}.csv`). Direct client `INSERT` access on `public.admin_audit_logs` is revoked; writes occur exclusively via `SECURITY DEFINER` triggers and `service_role` Edge Functions (`logAdminAction` correlated via `request_id` and `source`).

## 5. Domain Logic: Event Registration & Hub

- **Hub Page (`src/pages/home`)**:
  - Integrates open events and published forms into mixed sections using a generic `HubSection`.
  - Visually distinguishes them with title icons (`Calendar` for events, `FileText` for forms).
  - Past events are rendered as a compact list (`PastEventList`) to conserve UI space.
- **Registration Auto-Lookup**:
  - Event registration for signed-in members automatically performs a lookup using session credentials and advances to Step 2 so members explicitly confirm their details before proceeding to Step 3.
  - A dedicated verification loading card must be displayed during auto-lookup to avoid rendering the Step 1 input form.
  - For events without dynamic fields, signed-in members must explicitly confirm registration.
  - Kiosk inactivity reset timeouts are disabled for signed-in member registrations.
- **Attendee Details & Contact Number**:
  - The Attendee Details modal (`AttendeeDetailsModal`) and Manage Attendee Details page query attendees via `list_event_attendees_v2`, returning `phone` for both registered members and public registrants.
  - Displays as `Contact Number: {phone}` in the modal header and is available as a selectable/searchable dynamic member field (`member:phone`).
- **Field Visibility Rules**: Field visibility dependency rules are stored inside `validation_rules.visibility_rule` (`depends_on_field_key`, `equals_value`) for both Event Fields and Attendance Fields.
- **Attendance Export**: Attendance CSV export filenames must follow the `event-{eventId}-{type}-{timestamp}.csv` naming convention.
- **Hub Calendar & Sunday Schedules (`/admin/hub-calendar`)**:
  - Displays avatar border rings mapped to Member Attendance Rating scores (`ring-emerald-500` for $\ge 8$, `ring-indigo-500` for $\ge 4$, `ring-amber-500` for $\ge 0$, `ring-rose-500` for $< 0$).
  - Calculates expected turnup statistical forecasts and segments volunteers into `Solid`, `Moderate`, `At Risk`, or `Excused` tiers with interactive filtering.
  - Sunday schedule CSV export (`service-schedules-YYYY-MM-DD.csv`) includes `Confidence Level` and `Turnup Rate` but strictly excludes internal numerical attendance scores. See [`docs/guides/hub-calendar-forecast-and-attendance-rating.md`](docs/guides/hub-calendar-forecast-and-attendance-rating.md).
  - **Walk-in Volunteer Recommendations**: Accessible exclusively from the staffing forecast modeler's deficit card via `View Recommendations`. Evaluates candidate pools via PII-free Edge Function (`recommend-stand-in`), caches results in React Query (10-minute stale time with manual `Refresh`), and enables multi-selection with 1-click and bulk outreach across Viber, SMS, and Email.

## 6. Domain Logic: Forms Entity

- The Forms entity supports non-event data gathering using the `forms`, `form_fields`, `form_submissions`, and `form_submission_answers` tables.
- **Features include**:
  - Dynamic field configurations.
  - Audience access controls: `members`, `public`, `members_and_public`.
  - Duplicate policies: `block`, `allow_update`, `allow_multiple`, `allow_multiple_update`.
  - Optional Submission Window (`submission_opens_at` / `submission_closes_at`, nullable = always open while published): upcoming and closed forms are hidden from the Hub (`/`), and submissions/updates outside the window are blocked in both the UI (`/forms/:slug/submit`) and `submit-form-submission`.
- Active forms currently open for submission are displayed directly on the main Hub page (`/`) alongside events.

## 7. Domain Logic: Service Attendance & Layouts

- Service attendance and seat layout configurations are managed as an _independent domain_ (`service_attendance`, `service_layouts`, `service_seats`), entirely separate from standard events.
- In this domain, RFID tags correspond to `users.member_id`.
- Service commitments are snapshotted in `public.user_commitment_history` via the `users_snapshot_commitment_metadata` trigger on `public.users`. The trigger function `snapshot_user_commitment_metadata` is declared `SECURITY DEFINER` with `search_path = public`, and only snapshots when Sunday commitment keys (`first_sunday` through `fifth_sunday`) change. Snapshots are effective-dated to the nearest upcoming Sunday (`get_nearest_upcoming_sunday`).
- The profile service attendance history UI (`ServiceAttendanceHistoryTab`) queries snapshots to evaluate historical schedule alignment per Sunday using `resolveMetadataForDate`.

## 8. Domain Logic: Unified Approval Workflow & SLOD Delegation

- **Unified Approval Requests (`/admin/approvals`)**:
  - Centralizes review workflows across `form_submission`, `service_excuse` (Long Leave), and `recruitment_endorsement` (DGroup Leader Endorsement).
  - Admins can inspect details, track review assignment status, delegate review to SLOD users (`list_slod_users`), or approve/decline directly at any time.
- **Volunteer Long Leave (Service Excuses)**:
  - Members self-file from `/profile?tab=commitments` without entering reviewer emails.
  - Leave Dates & Duration: Both `start_date` and `end_date` must strictly fall on a Sunday, spanning at least 4 weeks (28 days / 4 Sundays).
  - Approved excuses populate `approved_service_excuse_sundays_view` (declared with `security_invoker = true`), automatically excusing commitments on the Hub Calendar and Sunday schedules.
  - See [`docs/guides/unified-approval-workflow-and-slod-delegation.md`](docs/guides/unified-approval-workflow-and-slod-delegation.md).

## 9. Domain Logic: App Notifications & Multi-Channel Broadcasting

- **Notification Center & Header Drawer**:
  - The notification bell in the main app header renders unread alert badges, supports real-time listening via Supabase Realtime on `app_notification_recipients`, and offers a slide-over drawer with filtering (`All` and `Unread`), tab switching, mark-as-read, and deletion.
- **Admin Broadcasting (`/admin/notifications`)**:
  - Restricted to administrators (`admin`, `super_admin`).
  - **Multi-Channel Delivery**: Administrators can toggle **Push** and **Email** channels simultaneously (or individually) for any broadcast.
  - **Target Audiences**:
    - `all`: Broadcasts to all registered members.
    - `role`: Multi-role selection across Auth Roles (`super_admin`, `admin`, `slod`, `imt`, `kiosk`) and Member/Volunteer Roles (`Prayer Coach`, `Backroom Support`, `IMT Support`, `VMT Support`, `OIC`, `Usher`).
    - `user`: Mention-style autocomplete user search (`BroadcastUserPicker`) with debounced querying.
    - `event`: Searchable event dropdown (`BroadcastEventPicker`) automatically targeting registered members and public registrants of the selected event.
  - **Live Audience Reach Validation**: Queries `get_broadcast_audience_stats` to display real-time reachable member/public counts, email reach, and push subscription counts before dispatching.
  - **Mandatory Confirmation Gate (`BroadcastConfirmDialog`)**: Displays channels, rich recipient profiles, role/event pills, warning notices, and message payload previews.
- **Edge Functions & Multi-Channel Delivery**:
  - **`send-app-notification`**: Modularized with dedicated services (`pushService.ts`, `emailService.ts`) and target resolvers in `targets/` (`eventTarget.ts`, `roleTarget.ts`, `allTarget.ts`, `userTarget.ts`).
  - **`cron-process-email-queue`**: Consumes `email_queue` messages and dispatches via Resend API (`/emails`). Both `directDispatcher.ts` and `outlookBatchDispatcher.ts` resolve configured `public.email_templates` IDs first, then fall back to `payload.html` or `wrapPlainTextAsHtml` (backed by `renderBaseEmailLayout`).
  - **Standardized Email Templates & Resend Contract**:
    - Resend is the primary template engine so admins can edit copy/design without code deploys; `email-templates/<slug>.html` stores source-controlled Mustache HTML templates for manual Resend sync.
    - All queued template slugs and their variable contracts are registered centrally in `supabase/functions/_shared/emailTemplates/registry.ts` (`EMAIL_TEMPLATE_SLUGS` and `EMAIL_TEMPLATE_CONTRACTS`). Never hardcode raw `template_slug` strings in Edge Functions.
    - Every new queued email notification MUST include: (1) a `public.email_templates` seed migration with a `tmpl_<slug>_placeholder` default, (2) a registry entry in `registry.ts`, (3) a fallback builder in `supabase/functions/_shared/emailTemplates/` using `renderBaseEmailLayout` (never inline custom email HTML inside feature Edge Functions), and (4) a matching `email-templates/<slug>.html` file with exact `{{{variable}}}` Mustache tags.
    - `supabase/functions/_shared/emailTemplates/__tests__/templates.test.ts` enforces 1:1 filename-to-slug and Mustache-tag-to-contract alignment.
  - **Local Broadcast Safety Harness (`_shared/resend.ts`)**: When running in local development (`LOCAL_BROADCAST=true` or non-production environment without Resend API keys), all email dispatches through `sendResendEmail` are safely simulated and logged locally (`./local-broadcasts.log`) instead of reaching real email addresses. Output files are gitignored.

## 10. Domain Logic: Volunteer Recruitment Pipeline & Applicant Lifecycle

- **9-Step Recruitment Lifecycle**:
  - Step 1 (Registration & 20-Q Doctrinal Survey), Step 2 (Interview), Step 3 (Orientation), Step 4 (Observation), Step 5 (Evaluation), Step 6 (Onboarding — Usher service, required only for Prayer Coach candidates; automatically skipped for other roles), Step 7 (CCF VMT Registration), Step 8 (RFID Releasing & Sunday Commitments), Step 9 (Deployment).
  - Walk-in applications are submitted via staff-authenticated kiosk (`/recruitment/apply`). Applicants monitor live progress on their own phone (`/recruitment`) by signing in with Google using their Step 1 email (`lower(email) = lower(auth.jwt() ->> 'email')`).
- **Endorsement Gate & Multi-Endorsement Lifecycle**:
  - DGroup Leader endorsement approval is strictly required before Step 4 (Observation) and final Step 9 (Deployment), unless an administrator explicitly provides an override.
  - Authorized reviewers (`admin`, `super_admin`, `slod`, `vmt`) can change the DGroup Leader via "Change DGroup Leader", even if the candidate was already endorsed.
  - Changing the leader resets endorsement status back to `'pending'`, dispatches a new endorsement link to the updated leader, re-locks Step 4 and Step 9 gates, and re-enables "Resend Endorsement Email". Prior endorsements and attestation answers are preserved in endorsement history.
- **Recruiter Profile Editing (`EditApplicantDetailsDialog`)**:
  - Reviewers can update applicant profile details (contact info, emergency contacts, CCF/GLC background, life stage, etc.) via `action: 'update_profile'` on `update-recruitment-stage`.
  - If the applicant's email address is modified, they simply sign in with the new email address on `/recruitment` to access their progress portal.
- **Lifecycle & Archive Protection**:
  - Reviewers can archive active applicants with a mandatory archive reason, which is automatically recorded in the step notes thread.
  - Deployed volunteers (`application.status === 'deployed'`) CANNOT be archived; the archive action is hidden in the UI to protect active member audit trails.
- **Session Scheduling with Optional Coach & Completion Gate**:
  - Schedulable coaching steps (Step 2 Interview, Step 3 Orientation, Step 4 Observation, Step 5 Evaluation) can be scheduled with date & time while leaving the coach blank (`assigned_reviewer_id: null`). Sessions scheduled without a coach render an `Unassigned (Assign on service day)` badge.
  - Reviewer assignment is strictly required before completing the step: the "Complete Step" button remains disabled and backend validation returns 400 Bad Request if completion is attempted without an assigned coach.
- **Frontend Name Normalization**: All recruitment person names (applicant `full_name`/`first_name`/`middle_name`/`last_name`/`nickname`, emergency contact, DGroup leader/endorser names, and reviewer/interviewer/note-author names) are normalized to Smart Title Case (`JUAN DELA CRUZ` -> `Juan Dela Cruz`, preserving Roman numeral suffixes like `II`/`III`/`IV`, hyphens, apostrophes, and Unicode characters) at the frontend API boundary via `src/lib/domain/recruitment/nameNormalization.ts` (applied in `src/lib/domain/recruitment/api.ts` and `src/lib/domain/approvals/api.ts`).
- **Stepper Navigation & Dialog Ergonomics**:
  - Stepper navigation pills must use semantic theme tokens (`border-primary bg-surface text-primary font-semibold` for active step) without Tailwind opacity modifiers (`/80`, `/10`), ensuring full 2px border rendering without vertical clipping.
  - Scroll tracks must provide vertical breathing room (`py-1.5`) and sanitized focus styles (`outline-none`) to prevent browser-native focus rings from obscuring tab geometry.
- **Inactive Member Reactivation Rules & Audited Bypass**:
  - Deactivated members (`is_active = false`) are evaluated by Sundays inactive since `last_activity` (falling back to `created_at`) against configurable thresholds in `app_settings` (`recruitment.reactivation_rules`, defaulting to `13` Sundays for Orientation-only and `26` Sundays for Full Recruitment).
  - Orientation-only reactivations (`application_type = 'reactivation_orientation'`) enter `/admin/recruitment` at Step 3 via `start-member-reactivation` (`mode: 'orientation'`), jump directly to Step 9 on Orientation completion, and reactivate the existing `users` record while preserving RFID/avatar/commitments.
  - Full reactivations (`application_type = 'reactivation_full'`) open `/recruitment/apply?reactivateMemberId=<id>` pre-filled from the member profile and existing `avatar_object_key`, completing all 9 steps (including 20-Q survey and DGroup endorsement).
  - Admins with `canWriteAdminData` can bypass these rules via `start-member-reactivation` (`mode: 'bypass'`) with a required reason logged to both Member Notes (`add_member_note`) and `admin_audit_logs` (`member_reactivation_bypass`). See [`docs/guides/inactive-member-reactivation.md`](docs/guides/inactive-member-reactivation.md).

## 11. Domain Logic: Connected Apps (Broker Identity & Access)

- **Broker Pattern (No Supabase Details Shared)**: Connected apps (starting with `miner-companion`) never receive Welcome Hub's Supabase URL, anon key, service-role key, or user JWTs. Volunteers sign in through Welcome Hub's `/connect/:appSlug` flow, which issues a 60-second single-use hashed code (`app_auth_codes`) exchanged server-to-server via `app-auth-exchange` using a per-app `x-app-key` (`connected_app_keys`, max 2 active keys per app for zero-downtime rotation).
- **Permissions & Tables**: Managed via the `canManageAppAccess` RBAC permission (`super_admin`, `admin`, `vmt`) across `connected_apps`, `connected_app_keys`, `app_access_grants`, `app_user_links`, and `app_access_events`. Grants write audit entries (`grant_app_access`, `revoke_app_access`, `update_app_access`) to `admin_audit_logs` under `resource_type = 'member'`.
- **Live Checks & Revocation Webhooks**: `app-access-check` evaluates live access only for users already linked to that app (`app_user_links`) and fails closed (`not_granted`) for unlinked IDs. Grant revocation, grant expiry (`sweep_expired_app_access_grants_5m`), member deactivation/deletion (including sheet sync), and app deactivation enqueue HMAC-SHA256 signed `access.revoked` webhooks onto the `app_access_webhooks` PGMQ queue (`dispatch-app-access-webhooks`).
- See [`docs/guides/connected-apps-integration.md`](docs/guides/connected-apps-integration.md).

## 12. Testing

- **Unit Tests (React/Frontend)**: Executed with `npm run test:unit` using Vitest.
- **Unit Tests (Edge Functions)**: Executed with Deno test runner (`npm run test:edge` or `npm run precommit`). Tests reside in `supabase/functions/<name>/__tests__/`. AI Agents modifying or adding Edge Functions MUST always author or update corresponding Deno unit tests.
- **Environment**: Vitest expects Supabase environment variables to be defined in `.env.local`.
- **Coverage**: Supabase Edge Functions (`supabase/functions/**`) are intentionally excluded from Vitest test coverage reporting as they are tested via Deno.

## 13. Repository Skills & Specialized Guides (`.agent/skills/`)

The repository maintains specialized skills in [`.agent/skills/`](.agent/skills/). AI Agents MUST check and follow these skills when working in their respective domains:

- **React Architecture & Standards**:
  - [`DESIGN.md`](DESIGN.md): Canonical visual design system — color tokens, typography, elevation, motion, shared UI component catalog, layout/dialog ergonomics, and accessibility standards. Consult before creating or modifying any UI.
  - [`react-best-practices`](.agent/skills/react-best-practices/skill.md): Component decomposition, hook design rules, state colocation, performance, accessibility, and avoiding anti-patterns. Consult when creating, reviewing, or refactoring React components.
  - [`react-ui-patterns`](.agent/skills/react-ui-patterns/skill.md): Repository UI design system patterns, component composition, and layout conventions (backed by `DESIGN.md`).
  - [`styleguide`](.agent/skills/styleguide/skill.md): Frontend style guide enforcer covering Tailwind utility rules, UI primitives, state boundaries, and form validation (backed by `DESIGN.md` and `docs/STYLEGUIDE.md`).
- **TypeScript & Planning**:
  - [`typescript-standards`](.agent/skills/typescript-standards/skill.md): Strict typing, Zod schema inference, generic patterns, and zero-linter-override policies.
  - [`deep-planning`](.agent/skills/deep-planning/skill.md): Structured planning requirements, clarifying questions, and risk verification.
- **Backend, Queries & Edge Functions**:
  - [`domain-hooks`](.agent/skills/domain-hooks/skill.md): Rules for authoring TanStack React Query hooks and direct Supabase client queries in `src/hooks/domain/`.
  - [`domain-logic`](.agent/skills/domain-logic/skill.md): Entity business rules, Hub sectioning, Sunday commitment triggers, service attendance domain boundaries, and attendee details phone support.
  - [`edge-functions`](.agent/skills/edge-functions/skill.md): Supabase Edge Function standards, Deno runtime conventions, security-definer patterns, and CORS configurations.
  - [`edge-function-testing`](.agent/skills/edge-function-testing/SKILL.md): Incremental Deno unit, handler, and local-Supabase integration testing for Supabase Edge Functions.
  - [`chat-tools`](.agent/skills/chat-tools/SKILL.md): Guidelines for authoring chat tools in `supabase/functions/chat/tools/`, standardized timeframe schemas, and tool parameter validation.
  - [`background-jobs`](.agent/skills/background-jobs/skill.md): Asynchronous database job queues, email queues, retry patterns, and worker logic.
  - [`scheduled-jobs`](.agent/skills/scheduled-jobs/SKILL.md): Authoring, scheduling, securing, and testing recurring background cron jobs using Supabase `pg_cron`, `pg_net`, PGMQ queues, Vault secrets, and GitHub Actions scheduled workflows.
  - [`database-migrations`](.agent/skills/database-migrations/SKILL.md): Supabase SQL migration authoring rules, timestamp naming conventions, single responsibility decomposition, idempotent DDL/RLS patterns, and RPC signature preservation.
- **Data Transformation, Formatting & Testing**:
  - [`dynamic-fields`](.agent/skills/dynamic-fields/SKILL.md): Centralized Dynamic Field registry, schema validation, parsing, admin controls, and modular renderers across Events, Forms, and Attendance.
  - [`csv-timezone`](.agent/skills/csv-timezone/skill.md): CSV parsing/export conventions and timezone conversions (UTC vs Asia/Manila).
  - [`attendance-json-filter-translator`](.agent/skills/attendance-json-filter-translator/skill.md): Translating plain-language filter criteria into structured JSON query filter trees.
  - [`testing-vitest`](.agent/skills/testing-vitest/skill.md): Vitest mocking patterns, factory utilities, and React Testing Library standards.
