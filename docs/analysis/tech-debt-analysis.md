# Technical Debt and Codebase Optimization Report

## Overview

This document outlines technical debt and antipatterns found within the `wc-event-registration` codebase. It also acts as an active refactoring roadmap for tracking and addressing these issues systematically.

**Last Audit:** December 12, 2026 (Previous Audits: December 10, 2026; December 9, 2026; December 8, 2026; December 2, 2026; October 6, 2026)

### Status Legend

- ✅ **Completed**: Successfully refactored and verified in the codebase.
- ⏳ **In Progress / Partial**: Partially addressed; optional or SQL-migration-gated sub-tasks remain.
- 📋 **Open / Pending**: Open technical debt item awaiting refactoring.
- 🚫 **Moot / Superseded**: No longer applicable due to architectural or requirement changes.

---

## Antipatterns Identified & Analysis

### 1. Large Components, Hooks, Edge Functions, and Test Files

**Status:** ✅ **Completed** _(Major Dec 2026 Decomposition Complete)_

All >700–1,870 line priority monoliths identified in the October and December 2026 audits have been decomposed into focused, maintainable modules and scenario test suites:

- **Resolved (Dec 2026):**
  - `src/pages/admin/hub-calendar/components/StandInRecommenderModal.tsx` (924 → 320 lines): Extracted `standInUtils.ts`, `StandInCandidateList.tsx`, and `StandInOutreachPanel.tsx` into `stand-in-recommender/`.
  - `supabase/functions/cron-sync-members-sheet/logic.ts` (854 lines → barrel): Split into `types.ts`, `parseSheetRows.ts`, `resolveSyncRows.ts`, and `buildSyncPreview.ts`.
  - `src/lib/domain/members/dashboard.ts` (828 lines → orchestrator/barrel): Split into `dashboard/types.ts`, `helpers.ts`, `demographicsAndHeatmap.ts`, `engagementAnalytics.ts`, and `exports.ts`.
  - `src/pages/events/[slug]/register/hooks/useEventRegistrationPageState.ts` (792 → 375 lines): Extracted `registrationFieldUtils.ts`, `useSignedInAutoLookup.ts`, and `useRegistrationSubmission.ts`.
  - `src/lib/domain/members/csv-import.ts` (768 lines → barrel): Split into `csv-import/types.ts`, `normalizers.ts`, `parser.ts`, and `preview.ts`.
  - `src/lib/domain/recruitment/schemas.ts` (711 lines → barrel): Split into `schemas/primitives.ts`, `applicationSchemas.ts`, `pipelineSchemas.ts`, and `recordSchemas.ts`.
  - `src/pages/admin/members/import/components/GoogleSheetSyncPanel.tsx` (702 → 278 lines): Extracted `StreamProgressCard.tsx`, `GoogleSheetSyncResultView.tsx`, `GoogleSheetPreviewTable.tsx`, and `constants.ts`.
  - `src/pages/admin/events/[id]/attendance/fields/components/AttendanceFieldEditPanel.tsx` (538 → 434 lines): Adopted shared `DynamicFieldValidationRulesSection`.
  - Split `AdminPublicRegistrationDetailPage.test.tsx` (1,871 lines) into `.display`, `.actions`, and `.formatting` scenario test suites.
  - Split `AttendanceFieldEditPanel.test.tsx` (1,292 lines) into `.rendering`, `.validation`, and `.submission` scenario test suites.

---

### 2. Missing Error Boundaries

**Status:** ✅ **Completed**

Global and route-level error boundaries have been implemented across the application:

- **Resolved:**
  - Global `ErrorBoundary` created in `src/components/ErrorBoundary.tsx` and wrapped around the root application tree in `src/App.tsx`.
  - Route-level `RouteErrorBoundary` created in `src/components/RouteErrorBoundary.tsx` and configured across all router branches in `src/app/router.tsx`.
  - Comprehensive unit test coverage added in `src/components/__tests__/ErrorBoundary.test.tsx` and `src/components/__tests__/RouteErrorBoundary.test.tsx`.

---

### 3. Improper TypeScript Types, Casting, and Suppressions

**Status:** ✅ **Completed**

All unsafe type assertions (`as any`, `: any`), `@typescript-eslint/no-explicit-any` overrides, and production `@ts-expect-error` suppressions have been eliminated across the application and test suites:

- **Resolved:**
  - `src/hooks/domain/forms/queries/useFormSubmissionsQuery.ts`: Unsafe `as unknown as FormSubmission[]` removed; now delegates strictly to typed API function `fetchFormSubmissions`.
  - `FormFieldEditPanel.tsx`, `EventFieldEditPanel.tsx`, and `AttendanceFieldEditPanel.tsx` refactored to use strongly typed Zod schemas and React Hook Form alignment.
  - `VisibilityRuleSection.tsx` refactored with generic `TFieldValues extends FieldValues` and `Path<TFieldValues>`.
  - Replaced loose `: any` and `any[]` declarations in `src/__tests__/integration.test.ts` and `src/__tests__/test-utils.ts` with explicit models.
  - `src/pages/long-leave-request/__tests__/LongLeaveRequestPage.test.tsx`: Removed `eslint-disable-next-line @typescript-eslint/no-explicit-any` and typed `TestWrapper` with `Partial<ReturnType<typeof useLongLeaveRequestPageState>>`.
  - `src/pages/admin/hub-calendar/components/VolunteerStaffingTargetsModal.tsx`: Replaced `z.coerce.number()` with `z.number()` + `z.infer`, eliminating the `@ts-expect-error` suppression on `zodResolver`.

---

### 4. Direct DOM Manipulation

**Status:** ✅ **Completed**

Direct DOM element queries have been eliminated in favor of React Refs and standard container scrolling:

- **Resolved:**
  - `src/pages/events/[slug]/register/hooks/useEventRegistrationPageState.ts`: Replaced `document.getElementById('app-shell-title-anchor')` lookups with `titleAnchorRef` (with fallback to `window.scrollTo`).
  - `src/pages/events/[slug]/register/index.tsx`: Attached `titleAnchorRef` to the root `<section>` container.
  - `src/pages/admin/recruitment/components/dialog/steps/StepCoachingSessionPanel.tsx`: Replaced `document.getElementById('addRecruiterNote')?.focus()` with an `autoFocusComposer` prop + `useRef<HTMLTextAreaElement>` in `StepRecruiterNotesThread`.

---

### 5. Improper `useEffect` Dependencies & Effect Hygiene

**Status:** ✅ **Completed**

All utility hooks and component effects align with `eslint-plugin-react-hooks` (`exhaustive-deps`) with zero `set-state-in-effect` overrides, and all audited dropdown/picker `document.addEventListener` hooks (`ApproverSelectField`, `ReviewerUserPicker`, `BroadcastRoleMultiSelect`, `BroadcastUserPicker`) properly guard on `if (!isOpen) return;`.

- **Resolved:**
  - `useWizardStepScroll` and `useStepCountdown` utilize clean dependency arrays, proper timer cleanup on unmount, and `useCallback`/`useRef` for stable closures.
  - `src/hooks/utils/useErrorAutoDismiss.ts`: Refactored to derive initial countdown/reset state during render and only update state inside the interval callback, eliminating both `eslint-disable-next-line react-hooks/set-state-in-effect` overrides.
  - Strict CI lint gate enforces exhaustive dependencies on all effect hooks.

---

### 6. Domain Hook Layer Abstraction

**Status:** ✅ **Completed**

Architecture rules for data access and domain separation are fully enforced across the codebase (zero direct `supabase.functions.invoke` calls in `src/`):

- **Resolved:**
  - Supabase database operations (`.from`, `.rpc`) extracted to `src/lib/domain/<feature>/api.ts` (repository pattern) and re-exported from feature barrels.
  - `src/hooks/domain/notifications/useBroadcastDashboardStatsQuery.ts`: Extracted `get_broadcast_dashboard_stats` RPC to `fetchBroadcastDashboardStats` in `src/lib/domain/notifications/api.ts`.
  - Realtime subscription hooks (`useAttendanceCheckInRealtime`, `useAttendanceSlotRecordRealtime`, `useServiceAttendanceRealtime`) reside in `state/` with well-defined lifecycle listeners.
  - Edge function invocations use `createEdgeFunctionCaller` from `@/lib/infrastructure`.

---

### 7. Database N+1 Queries (Supabase Edge Functions)

**Status:** ⏳ **In Progress / Partial** _(SQL-migration-free N+1 fixes completed)_

All application-level N+1 queries have been eliminated. Only optional Postgres stored procedure consolidations (which require SQL migrations) remain tracked in `docs/analysis/n-plus-one-analysis.md`.

- **Resolved:**
  - `bulk-upsert-registrations`: Batched via chunking and atomic `apply_bulk_registration_upsert` RPC.
  - `bulk-upsert-attendance-answers`: Batched via chunking and atomic `apply_bulk_attendance_answer_upsert` RPC.
  - `supabase/functions/chat/tools/getEvents.ts`: Eliminated per-event N+1 RPC loop (`get_event_registration_count` / `get_public_event_registration_count`) by replacing up to 50 RPC calls with 2 parallel batched queries against `registrations` and `public_registrations`.
  - 100% of Edge Functions (including `cron-sync-members-sheet` and `sync-disabled-members-to-sheet`) have Deno unit tests, and all newly created database views declare `with (security_invoker = true)`.
- **Deferred (SQL Migration Work):**
  - Sequential transactional Edge Functions (`submit-registration`, `submit-public-registration`, `submit-registration-v2`, `check-in-attendee`) can optionally be consolidated into atomic Postgres stored procedures / RPCs in a future SQL migration pass.

---

### 8. Dark Mode & Semantic Token Drift (Post-PR #459)

**Status:** ✅ **Completed** _(Dec 2026)_

Replaced raw `gray-*`, `neutral-*`, and `slate-*` utility classes across **36 non-test UI files** with semantic CSS-variable tokens (`bg-surface`, `bg-surface-hover`, `bg-surface-subtle`, `bg-background`, `text-text`, `text-muted`, `border-border`, `ring-border`) per `DESIGN.md`.

- **Intentional Exceptions Preserved:**
  - `Badge.tsx` & `Button.tsx` (`dark:text-slate-900` on amber `bg-accent`, per `DESIGN.md`).
  - `CoverPhotoCropDialog.tsx` (dark photo-cropper canvas).
  - `CountdownShareCard.tsx` (light-locked `.theme-light` PNG export via `ImageCanvas`).

---

### 9. Duplicated Dynamic Field Renderers

**Status:** ✅ **Completed** _(Dec 2026)_

Eliminated the parallel 6-file copy in `src/pages/events/[slug]/register/components/field-renderers/` (~1,197 lines + duplicate tests, 2,349 lines removed total) by switching `DynamicRegistrationFieldsStep.tsx` to import `DynamicFieldRenderer` directly from the shared `@/components/fields` module.

---

### 10. Post-PR #463 Remaining Non-SQL Hardening (Phase 6)

**Status:** ✅ **Completed** _(Dec 2026)_

All remaining non-SQL findings surfaced by the post-PR #463 full-codebase audit have been resolved:

- **UI Design System & Dialog Ergonomics**:
  - Replaced custom raw checkbox toggle in `GeneralSettingsTab.tsx` with the shared `Switch` component.
  - Moved `overflow-y-auto` off `Dialog.Body` onto the inner excuses list container in `FiledExcusesModal.tsx`.
  - Updated `docs/analysis/n-plus-one-analysis.md` to mark `getEvents.ts` as resolved.
- **Production `as unknown as` Double Casts**:
  - Eliminated all 5 frontend UI double casts (`SundayForecastCard`, `SundayForecastShareCard`, `ApplicantApplicationWizard`, `DuplicateEntityDialog`).
  - Eliminated all 7 redundant `adminClient.rpc.bind(adminClient) as unknown as` casts across Edge Functions (`duplicate-event`, `duplicate-form`, `list-attendees-v2`, `download-attendance-csv`, `bulk-upsert-registrations`, `bulk-upsert-public-registrations`, `bulk-upsert-attendance-answers`).
- **Next-Tier >700 LOC Source & Edge Files**:
  - `RecruitmentEndorsementReviewSection.tsx` (758 → 219 LOC): extracted `recruitment-endorsement/` subcomponents and shared cards.
  - `SelectedDateDetails.tsx` (756 → 325 LOC): extracted `DateMilestonesSection.tsx` and `ServiceMemberDirectory.tsx` into `selected-date-details/`.
  - `supabase/functions/_shared/validation.ts` (821 → 27 LOC barrel): split into 6 focused modules under `_shared/validation/`.
  - `supabase/functions/member-lookup/handler.ts` (748 → 229 LOC): extracted `types.ts`, `lookupHelpers.ts`, and `existingStateHelpers.ts`.
  - `supabase/functions/process-approval-decision/handler.ts` (722 → 100 LOC): extracted `types.ts`, `endorsementHelpers.ts`, `reviewDataHandler.ts`, and `decisionHandler.ts`.
  - `supabase/functions/submit-registration/handler.ts` (1,023 → 340 LOC): extracted `types.ts`, `validationHelpers.ts`, and `persistenceHelpers.ts`.
  - `supabase/functions/submit-public-registration/handler.ts` (860 → 275 LOC): extracted `types.ts`, `validationHelpers.ts`, and `persistenceHelpers.ts`.
- **Monolithic Test Suites (>1,000 LOC)**:
  - Split `update-recruitment-stage/__tests__/handler.test.ts` (2,086 LOC, deduplicating 11 verbatim duplicate test blocks) into 4 scenario files + `testHelpers.ts`.
  - Split `attendance-views/__tests__/transforms.test.ts` (1,680 LOC) into 3 scenario files + `transforms.test-helpers.ts`.
  - Split `RecruitmentDetailDialog.steps.test.tsx` (1,203 LOC) into 3 scenario files + `recruitmentDetailDialogTestUtils.tsx`.
  - Split `ApprovalReviewPage.test.tsx` (1,032 LOC) into 2 scenario files + `approvalReviewPageTestUtils.tsx`.
  - Split `event-fields/__tests__/schemas.test.ts` (1,026 LOC) into 2 scenario files.
- **Zero-Warning ESLint Baseline**:
  - Eliminated all **191 remaining `no-nested-ternary` ESLint warnings** across 110 files — `npm run lint` now passes with **0 errors, 0 warnings** repo-wide.

---

### 11. December 8, 2026 Audit & Prioritized Backlog (Phase 7)

**Status:** ✅ **Completed** _(All Phase 7 items 11.1–11.5 completed)_

Decisions recorded with user during the Dec 8, 2026 audit:

- Legacy `.xls` (Excel 97–2003) support can be dropped in favor of `.xlsx`-only parsing.
- Full PWA Workbox precaching (`globPatterns` in `vite.config.ts`) should be **preserved** to support planned future offline functionality.

#### 11.1 Security & Production Dependencies (PR #475)

- **Status:** ✅ **Completed** (merged in [PR #475](https://github.com/baronparedes/wc-event-registration/pull/475))
- Patched all fixable production `npm audit` vulnerabilities (`cross-spawn`, `dompurify`, `react-router` / `react-router-dom`, `ws`, `zod` / `@vercel/functions`).
- Replaced unmaintained `xlsx` (`0.18.5`, unpatched Prototype Pollution & ReDoS CVEs) with `read-excel-file` (`9.3.24`) in `src/lib/domain/services/excel-parser.ts` and updated `vite.config.ts` manual chunk rules (`0` production vulnerabilities).

#### 11.2 UI & Bundle Quick Wins

- **Status:** ✅ **Completed** _(Dec 2026)_
- **Dropped `react-icons`**: Replaced the 4 brand icons (`FaYahoo`, `PiMicrosoftOutlookLogoFill`, `SiApple`, `SiGooglecalendar`) in `src/pages/events/[slug]/countdown/components/AddToCalendarDialog.tsx` with lightweight inline SVGs and removed `react-icons` from `package.json`.
- **Dark Mode Straggler**: Added `dark:` amber palette tokens to `OfflineNavigationFallback` in `src/app/router.tsx` matching `AlertBanner`.

#### 11.3 Legacy Edge Functions & Integration Test Alignment

- **Status:** ✅ **Completed** _(Dec 2026)_
- **Integration Test Drift**: Updated `src/__tests__/integration.test.ts` and `src/__tests__/test-utils.ts` to call `submit-registration-v2` (acquiring signed `member_token` via `member-lookup` and separating `httpStatus` from payload `status`).
- **Retired Unused Edge Functions**: Removed `supabase/functions/list-attendees/`, `supabase/functions/submit-registration/`, and `supabase/functions/cron-tokenize-users/` along with their `supabase/config.toml` entries and cron doc reference.

#### 11.4 Domain Hook Layer Consistency — `createEdgeFunctionCaller`

- **Status:** ✅ **Completed** _(Dec 2026)_
- Extracted all **36 remaining `createEdgeFunctionCaller` calls** across 10 domains (`attendance`, `auth`, `chat`, `event-fields`, `events`, `forms`, `members`, `public-registrations`, `registrations`, `services`) from `src/hooks/domain/` into `src/lib/domain/<feature>/api.ts` (including new `src/lib/domain/chat/api.ts`), bringing `src/hooks/` to **0 direct `createEdgeFunctionCaller` calls** per `AGENTS.md` §3.

#### 11.5 Deferred Watchlist (Future Passes)

- **Public Endpoint Abuse Hardening**:
  - **Distributed Rate Limiting** — ✅ **Completed** _(Dec 2026)_: Implemented atomic Postgres-backed rate limiting (`public.edge_rate_limit_buckets`, `check_and_increment_rate_limit` RPC, hourly `pg_cron` cleanup) in `_shared/security/rateLimit.ts` and `_shared/edge.ts` with automatic fail-open fallback to in-memory limiting.
  - **Proof-of-Human (Cloudflare Turnstile)** — ✅ **Completed** _(Dec 2026)_: Implemented `_shared/security/captcha.ts` + `requireCaptcha` gate in `_shared/edge.ts` on 5 high-risk public endpoints (`member-lookup`, `submit-public-registration`, `submit-registration-v2`, `submit-form-submission`, `submit-service-excuse`), plus `TurnstileWidget` + `X-Captcha-Token` header integration on the frontend (automatically bypassed for authenticated sessions and when keys are unset in local dev).
- **Next-Tier Large Files (580–691 LOC)** — ✅ **Completed** _(Dec 2026)_:
  - `supabase/functions/search-attendees/handler.ts` (691 → ~235 LOC): extracted `types.ts` and `matchingHelpers.ts`.
  - `supabase/functions/_shared/security.ts` (666 → 27 LOC barrel): split into `_shared/security/{types,rateLimit,cors,authGuards}.ts`.
  - `src/pages/admin/recruitment/components/dialog/steps/StepCoachingSessionPanel.tsx` (652 → ~315 LOC): extracted `CoachingStatusBanners.tsx`, `CoachingScheduleActionBar.tsx`, and `CoachingStageOutcomeSection.tsx`.
  - `src/pages/admin/recruitment/components/dialog/PipelineStepsPanel.tsx` (632 → ~340 LOC): extracted `PipelineStepperNav.tsx` and `PipelineConfirmDialogs.tsx`.
- **Aging Markdown Editor (`easymde` / `react-simplemde-editor`)** — ✅ **Completed** _(Dec 2026)_: Replaced CodeMirror 5 editor in `src/components/ui/FormMarkdownField.tsx` with a lightweight, dark-mode-native Write/Preview markdown textarea + Lucide formatting toolbar reusing `MarkdownRenderer`; removed `easymde`, `react-simplemde-editor`, 162 lines of `.EasyMDEContainer` CSS overrides in `src/index.css`, and the `editor-vendor` chunk rule in `vite.config.ts`.
- **Dual DOM Test Runners (`jsdom` retained)**: Verified Dec 9, 2026 that `happy-dom` v20 still breaks DOMPurify's `afterSanitizeAttributes` hook in `src/lib/infrastructure/__tests__/dompurify.test.ts` (all 4 tests fail under `happy-dom`), so `jsdom` is intentionally retained in `devDependencies` for that suite.

---

### 12. December 11–12, 2026 Audit & Cleanup (Phase 8)

**Status:** ✅ **Completed** _(Focused Phase 8 quick wins, API splits, and bulk-upsert Edge Function extractions completed; remaining medium-tier items tracked in watchlist)_

#### 12.1 Dead Code, Dependency, and React/UI Quick Wins

- **Status:** ✅ **Completed** _(Dec 2026)_
- Removed 2 orphaned UI components and their standalone tests: `ActionConfirmButton.tsx` and `AdminPaginationControls.tsx` (superseded by `useInfiniteScrollTrigger`).
- Removed unused production dependency `@vercel/functions` from `package.json`.
- Replaced trivial `useMemo` wrappers with direct render derivation / stable module-level `EMPTY_*` constants in `ServiceAttendanceHistoryTab.tsx`, `hub-calendar/index.tsx`, `useAttendanceForecastData.ts`, and `useFormSubmissionPageState.ts`.
- Moved `overflow-y-auto` off `<Dialog.Body>` onto an inner scroll wrapper in `RecruitmentApplicantDetailDialog.tsx` per `AGENTS.md` §2.

#### 12.2 Domain API Type Consolidation (`api.ts` Convention Preserved)

- **Status:** ✅ **Completed** _(Dec 2026)_
- Preserved single-file `src/lib/domain/<feature>/api.ts` per `AGENTS.md` §3 instead of introducing `api/` subdirectories.
- Moved inline API type/interface declarations out of `src/lib/domain/members/api.ts` into `src/lib/domain/members/types.ts` and out of `src/lib/domain/services/api.ts` into `src/lib/domain/services/types.ts`, organizing both `api.ts` files with clear section headers.

#### 12.3 Bulk-Upsert Edge Function Handler Extractions

- **Status:** ✅ **Completed** _(Dec 2026)_
- `supabase/functions/bulk-upsert-public-registrations/index.ts` (559 → 3 LOC entrypoint): extracted `answerNormalizer.ts` and `handler.ts`, plus Deno unit tests in `__tests__/answerNormalizer.test.ts`.
- `supabase/functions/bulk-upsert-attendance-answers/index.ts` (549 → 3 LOC entrypoint): extracted `answerNormalizer.ts` and `handler.ts`, plus Deno unit tests in `__tests__/answerNormalizer.test.ts`.

#### 12.4 Remaining Watchlist (Future Passes)

- **Medium-Tier Source & Edge Files (520–615 LOC)**: `CoverPhotoCropDialog.tsx` (614), `useAttendanceViewControlsState.ts` (606), `VolunteerAttendanceModal.tsx` (597), `SelectFieldRenderer.tsx` (583), `EntityBlueprintAiModal.tsx` (578), `approvals/review/[token].tsx` (576), `recruitment/api.ts` (576), `ForecastMonthlyTrendChart.tsx` (564), `get-excuse-sunday-forecast/handler.ts` (581), `submit-form-submission/handler.ts` (570), `_shared/edge.ts` (549), `submit-public-registration/persistenceHelpers.ts` (539).
- **Data-Boundary `as unknown as` Casts**: 16 casts across `src/lib/domain/*/api.ts` (`notifications`, `services`, `approvals`, `forms`, `public-registrations`, `registrations`) and 15 across `supabase/functions/` (mostly RPC/JSON payload casts).
- **Approaching-1,000 LOC Test Suites**: `process-approval-decision/__tests__/handler.test.ts` (988), `useEventRegistrationPageState.test.ts` (968), `chat/__tests__/tools-payloads.test.ts` (954), `EventRegistrationPage.test.tsx` (933), `BulkUploadPanel.test.tsx` (923).

---

## Multi-Phase Refactoring Roadmap

| Phase                                              | Task                                      |     Status     | Target Area                                                                                                                             |
| :------------------------------------------------- | :---------------------------------------- | :------------: | :-------------------------------------------------------------------------------------------------------------------------------------- |
| **Phase 1: Critical Fixes & Type Safety**          | Implement Error Boundaries                |  ✅ Completed  | Root router & Layout error boundaries                                                                                                   |
|                                                    | Remove `as any` Casting                   |  ✅ Completed  | Zero `any` / `no-explicit-any` / prod `@ts-expect-error` across app & tests                                                             |
|                                                    | Fix Direct DOM Manipulation               |  ✅ Completed  | Scroll ref + React ref focus in `StepRecruiterNotesThread`                                                                              |
| **Phase 2: Component & Hook Refactoring**          | Break down Large Files                    |  ✅ Completed  | `StandInRecommenderModal`, `GoogleSheetSyncPanel`, `useEventRegistrationPageState`, `dashboard`                                         |
|                                                    | Review `useEffect` Dependencies           |  ✅ Completed  | Listeners guarded; zero `set-state-in-effect` overrides                                                                                 |
| **Phase 3: Architectural & Backend Optimizations** | Supabase Edge Function N+1 Optimization   | ⏳ In Progress | `getEvents.ts` batched (✅); optional transactional Postgres RPCs deferred to SQL migration pass                                        |
|                                                    | Test File Restructuring                   |  ✅ Completed  | Split `AdminPublicRegistrationDetailPage` & `AttendanceFieldEditPanel` monoliths                                                        |
|                                                    | Strict Domain Hooks                       |  ✅ Completed  | Repository pattern in `src/lib/domain/` (incl. `fetchBroadcastDashboardStats`)                                                          |
| **Phase 4: Recruitment Phase 5 Hardening**         | Decompose Monolithic Panel & Handlers     |  ✅ Completed  | `PipelineStepsPanel.tsx` subcomponents, `update-recruitment-stage` actions                                                              |
|                                                    | Migration Squashing & Metadata Trigger    |  ✅ Completed  | Squashed RPC migration & forward `sync_user_dob_metadata` trigger                                                                       |
| **Phase 5: Dec 2026 Audit & UI Hardening**         | Fix P0 Regressions                        |  ✅ Completed  | `useBroadcastDashboardStatsQuery`, `LongLeaveRequestPage.test`, `StepCoachingSessionPanel`, etc.                                        |
|                                                    | Dark Mode Semantic Token Sweep            |  ✅ Completed  | Replaced raw `gray-*`/`slate-*` classes across 36 UI files with semantic tokens                                                         |
|                                                    | Consolidate Duplicated Field Renderers    |  ✅ Completed  | Consolidated `register/components/field-renderers/` into `@/components/fields` (-2,349 LOC)                                             |
|                                                    | Migration Hygiene Watchlist               |    📋 Open     | 198 SQL migrations (+74 since Oct 2026); deferred per user request (SQL migrations excluded)                                            |
| **Phase 6: Post-PR #463 Full Hardening**           | UI Quick Wins & Doc Sync                  |  ✅ Completed  | `GeneralSettingsTab` `Switch`, `FiledExcusesModal` scroll ergonomics, `n-plus-one-analysis.md`                                          |
|                                                    | Eliminate `as unknown as` Double Casts    |  ✅ Completed  | 5 UI double casts + 7 Edge Function `rpc.bind` double casts removed                                                                     |
|                                                    | Next-Tier >700 LOC & >1,000 LOC Splits    |  ✅ Completed  | 2 frontend components, 5 Edge Function files, 5 monolithic test suites                                                                  |
|                                                    | Zero-Warning ESLint Baseline              |  ✅ Completed  | All 191 `no-nested-ternary` warnings eliminated repo-wide (0 errors, 0 warnings)                                                        |
| **Phase 7: Dec 8, 2026 Audit & Backlog**           | Security & Dependency Hardening (PR #475) |  ✅ Completed  | `npm audit fix` + `xlsx` → `read-excel-file` (0 prod vulns; merged in PR #475)                                                          |
|                                                    | UI & Bundle Quick Wins                    |  ✅ Completed  | Dropped `react-icons` (4 inline SVGs in `AddToCalendarDialog`) + `OfflineNavigationFallback` dark mode                                  |
|                                                    | Legacy Edge Functions & Tests             |  ✅ Completed  | Pointed `integration.test.ts` to `submit-registration-v2`; retired `list-attendees`, `submit-registration`, `cron-tokenize-users`       |
|                                                    | Domain Hook Layer Consistency             |  ✅ Completed  | Moved all 36 remaining `createEdgeFunctionCaller` hooks into `src/lib/domain/<feature>/api.ts`                                          |
|                                                    | Next-Tier Large Files (580–691 LOC)       |  ✅ Completed  | Split `search-attendees/handler.ts`, `_shared/security.ts`, `StepCoachingSessionPanel.tsx`, and `PipelineStepsPanel.tsx`                |
|                                                    | Replace Aging Markdown Editor (`easymde`) |  ✅ Completed  | Replaced `easymde` / `react-simplemde-editor` in `FormMarkdownField.tsx` with lightweight Write/Preview editor (-9 packages)            |
|                                                    | Distributed Rate Limiting                 |  ✅ Completed  | Postgres atomic RPC (`check_and_increment_rate_limit`) + hourly `pg_cron` sweep + fail-open fallback in `_shared/security/`             |
|                                                    | Proof-of-Human (Cloudflare Turnstile)     |  ✅ Completed  | `_shared/security/captcha.ts` + `TurnstileWidget` across 5 public endpoints (bypasses auth sessions & local dev)                        |
|                                                    | Watchlist Note (`jsdom`)                  |  🚫 Verified   | `jsdom` verified required for `dompurify.test.ts` (`happy-dom` v20 breaks `afterSanitizeAttributes`)                                    |
| **Phase 8: Dec 12, 2026 Audit & Cleanup**          | Dead Code, Deps & React/UI Quick Wins     |  ✅ Completed  | Removed `ActionConfirmButton`, `AdminPaginationControls`, `@vercel/functions`; cleaned trivial `useMemo` & `Dialog.Body` scroll         |
|                                                    | Domain API Type Consolidation             |  ✅ Completed  | Preserved single-file `api.ts` per `AGENTS.md` §3; moved inline API types into `members/types.ts` and `services/types.ts`               |
|                                                    | Bulk-Upsert Edge Function Extractions     |  ✅ Completed  | Extracted `answerNormalizer.ts`, `handler.ts`, and Deno tests for `bulk-upsert-public-registrations` & `bulk-upsert-attendance-answers` |
|                                                    | Medium-Tier Splits & API Boundary Casts   |    📋 Open     | 520–615 LOC UI/Edge files, 31 data-boundary `as unknown as` casts, and 900–990 LOC test suites                                          |
