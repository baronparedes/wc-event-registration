---
name: feature-docs-sync
description: >-
  Repeatable codebase-to-documentation audit and sync workflow for
  `docs/features/` (Gherkin `.feature` files, `README.md`, `future/`) and
  `docs/guides/`. Activate whenever the user asks to re-analyze the codebase
  to ensure feature docs or guides are up to date, audit undocumented
  capabilities, or clean up stale/duplicate feature specs.
---

# Feature Docs & Guides Sync Skill

Use this runbook to systematically re-analyze the codebase against `docs/features/` (all epics + `future/`) and `docs/guides/`, resolve structural drift, update outdated specs, document new capabilities, and keep `docs/features/README.md` 100% accurate.

---

## 1. Clarify Scope First (Deep Planning Mode)

Before modifying any files, inspect the current doc tree and recent git history (read-only), then confirm three decisions with the user:

1. **Documentation scope**:
   - `docs/features/` only (`.feature` files, `README.md`, `future/`), OR
   - `docs/features/` + diverged `docs/guides/`, OR
   - `docs/features/` + root `README.md`.
2. **Audit depth**:
   - **Full audit** across all epics against current routes, UI pages, domain modules, and Edge Functions, OR
   - **Incremental update** covering only commits since the last `docs/features/` update.
3. **Structural cleanup**:
   - Deduplicate overlapping specs, fix numbering collisions, replace obsolete specs, and graduate already-implemented items out of `docs/features/future/`, OR
   - Preserve existing file paths and only edit/add content.

---

## 2. Baseline Discovery (Read-Only)

Run these read-only checks first to anchor the audit:

```sh
# 1. List all existing feature docs & guides
find docs/features docs/guides -type f | sort -V

# 2. Find when docs/features/ was last updated and what shipped since
LAST_DOC_COMMIT=$(git log -n 1 --format=%H -- docs/features/)
git log "${LAST_DOC_COMMIT}..HEAD" --oneline
```

Also read:

- `src/config/constants/routes.ts` — canonical inventory of every public, member, and admin route + RBAC `requiredPermission`.
- `docs/features/README.md` — current epic index and Gherkin writing rules.
- `docs/features/future/README.md` — planned features backlog to check for graduated items.

---

## 3. Parallel Domain-Sliced Audit

Split the codebase into **disjoint vertical slices** and audit each slice (using parallel read-only research subagents when doing a full audit) so every route, UI page, hook, and Edge Function is checked against its corresponding `.feature` files and `docs/guides/`:

| Slice                                 | Epics (`docs/features/`)                                                                                                           | Codebase Surfaces to Inspect                                                                                                                                                                         | Related `docs/guides/`                                                                                                                                                                                                                                                    |
| :------------------------------------ | :--------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **A. Events & Attendance**            | `1-public-registration`, `3-admin-events`, `4-admin-fields`, `5-admin-registrations`, `8-event-day-attendance-tracking`            | `src/pages/home`, `src/pages/events`, `src/pages/admin/events`, `src/lib/domain/{events,registrations,attendance}`, event/attendance Edge Functions                                                  | `event-creation-lifecycle.md`, `event-cover-photos-and-storage-lifecycle.md`, `dynamic-field-types.md`, `auto-resolvers.md`                                                                                                                                               |
| **B. Members, Services & Profile**    | `6-admin-members`, `10-admin-services`, `12-admin-hub-calendar`, `14-excuse-request`, `16-long-leave-request`, `21-member-profile` | `src/pages/admin/{members,services,hub-calendar}`, `src/pages/{profile,excuse-request,long-leave-request}`, service/member/reminder Edge Functions                                                   | `member-csv-import-and-upsert.md`, `service-dashboard-computation.md`, `commitment-dashboard-computation.md`, `user-commitment-history.md`, `hub-calendar-forecast-and-attendance-rating.md`, `automated-sunday-email-reminders.md`, `automated-sunday-push-reminders.md` |
| **C. Forms, Approvals, Chat & Hello** | `11-admin-forms`, `13-chat`, `15-approvals`, `17-hello-carousel`, `18-public-forms`                                                | `src/pages/admin/{forms,approvals,chat}`, `src/pages/{forms,approvals,hello}`, form/approval/chat Edge Functions                                                                                     | `form-creation-lifecycle.md`, `unified-approval-workflow-and-slod-delegation.md`, `chat-tools-timeframe.md`                                                                                                                                                               |
| **D. Auth, System & Settings**        | `2-admin-authentication`, `7-system-features`, `9-account-access`, `19-admin-settings`                                             | `src/pages/login`, `src/pages/connect`, `src/pages/admin/settings`, `src/app/router.tsx`, `src/lib/domain/{auth,notifications,connectedApps,auditLogs}`, settings/notification/broker Edge Functions | `rbac-architecture.md`, `email-notifications-and-templates.md`, `connected-apps-integration.md`, `notifications-deployment-and-mobile-testing.md`, `scheduled-jobs-and-crons.md`                                                                                          |
| **E. Recruitment & Future Backlog**   | `20-recruitment`, `19.4-recruitment-settings`, `future/`                                                                           | `src/pages/recruitment`, `src/pages/admin/recruitment`, `src/pages/admin/settings/recruitment`, recruitment Edge Functions                                                                           | `inactive-member-reactivation.md`                                                                                                                                                                                                                                         |

For every file in each slice, classify it as:

- **UP TO DATE** — matches current routes, UI controls, validation rules, RBAC permissions, and backend behavior.
- **NEEDS UPDATE** — list exact factual divergences (e.g., pagination changed from page numbers to infinite scroll, new tabs/filters/actions, changed field types or required fields, updated RBAC permissions, renamed UI labels).
- **OBSOLETE / DUPLICATE** — describes removed/unimplemented behavior or duplicates another `.feature` file.
- **MISSING** — shipped route or user-facing capability with no `.feature` coverage.

---

## 4. Structural Hygiene & Cleanup (If Approved)

Before editing or adding content:

1. **Resolve duplicate epics or feature numbers**: Verify zero two folders share the same numeric prefix and zero two files in an epic share the same `<epic>.<n>` prefix.
2. **Consolidate duplicate feature specs**: Merge overlapping files into one canonical location using `git rm` / `git mv`.
3. **Graduate implemented `future/` specs**: Remove any `.feature` file in `docs/features/future/` that is now implemented in a main epic folder, record it under _"Recently Graduated to Implemented Features"_ in `docs/features/future/README.md`, and remove stale blockers/timelines.

---

## 5. Authoring Standards

### A. `.feature` Files (`docs/features/`)

Strictly follow the business-readable Gherkin conventions in `docs/features/README.md`:

- **Plain business language only**: Do **NOT** include database table/column names, SQL RPC names, HTTP status codes, React hook/component names, or internal file paths.
- **Consistent structure**:
  - `Feature:` / `As a ...` / `I want to ...` / `So that ...`
  - `Context: Business Rules` listing non-negotiable validation rules, state restrictions, permissions, and policies in plain language.
  - ~4–6 `Scenario:` blocks covering happy paths, error cases, and edge cases.
- **Mirror real UI terminology**: Use exact labels, tab names, status names, and button labels from the codebase (e.g., `Regular` / `Occasional` / `Infrequent`, `Members and Public`, `Hub AI`, `Fill out as Guest`).
- **Disjoint parallel edits**: When updating many epics in parallel, assign strictly disjoint epic folders to each writer so there are zero conflicting edits.

### B. Technical Guides (`docs/guides/`)

When updating diverged guides (if in scope):

- Fix stale routes (e.g., `/admin/notifications` → `/admin/settings/notifications`), stale hook/API boundaries (DB/Edge calls live in `src/lib/domain/<feature>/api.ts`), outdated field type counts/names, stale file paths, and broken local `file://` links.
- Verify Mermaid diagrams have unique node IDs and reflect current jobs/flows.
- Preserve accurate existing prose and make surgical updates rather than rewriting unrelated sections.

---

## 6. Sync `docs/features/README.md`

After all `.feature` additions, updates, renames, and removals are complete:

1. Run `find docs/features -type f | sort -V` to get the exact ground-truth file list.
2. Update `docs/features/README.md` so:
   - Total epic folder count matches reality.
   - Every epic's feature count `(N features)` matches the exact number of `.feature` files in that folder.
   - Every `.feature` file is listed with its exact filename and concise business summary.
   - `Future/Planned` section matches the remaining files in `docs/features/future/`.
   - `**Last updated**` date is updated to the current date (`YYYY-MM-DD`).

---

## 7. Verification & PR Handoff

1. Run formatting and fast pre-commit validation:
   ```sh
   npm run format
   npm run precommit
   ```
   Confirm Prettier formatting and TypeScript/Vite checks pass cleanly.
2. Inspect `git status --short` to verify only intended documentation files (and no stray/unrelated files) were touched.
3. If the user asks to open a PR, work on a `docs/<short-kebab-summary>` branch, commit with a Conventional Commit message (e.g., `docs(features): re-analyze codebase and sync all feature docs and guides`), push, and open the PR via `gh pr create`. Never approve or merge the PR.
