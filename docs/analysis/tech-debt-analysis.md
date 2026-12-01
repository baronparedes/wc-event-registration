# Technical Debt and Codebase Optimization Report

## Overview

This document outlines technical debt and antipatterns found within the `wc-event-registration` codebase. It also acts as an active refactoring roadmap for tracking and addressing these issues systematically.

**Last Audit:** December 2, 2026 (Previous Audit: October 6, 2026)

### Status Legend

- ✅ **Completed**: Successfully refactored and verified in the codebase.
- ⏳ **In Progress / Partial**: Partially addressed, or minor regression identified after completion.
- 📋 **Open / Pending**: Open technical debt item awaiting refactoring.
- 🚫 **Moot / Superseded**: No longer applicable due to architectural or requirement changes.

---

## Antipatterns Identified & Analysis

### 1. Large Components, Hooks, Edge Functions, and Test Files

**Status:** 📋 **Open / Pending**

Several files remain excessively large (upwards of 540–1,870+ lines), making them difficult to maintain, test, and read. Between October and December 2026, 8 newly created frontend and Edge Function files crossed the 600–924 line mark.

- **Frontend Non-Test Files of Concern (Current Line Counts as of Dec 2026):**
  - `src/pages/admin/hub-calendar/components/StandInRecommenderModal.tsx` (924 lines) — _New; now the largest non-test frontend file_
  - `src/lib/domain/members/dashboard.ts` (828 lines) — _New; grows with each dashboard metric_
  - `src/pages/events/[slug]/register/hooks/useEventRegistrationPageState.ts` (792 lines; up from 772) — _Complex orchestration hook_
  - `src/lib/domain/members/csv-import.ts` (768 lines) — _Large CSV import logic_
  - `src/pages/approvals/review/components/RecruitmentEndorsementReviewSection.tsx` (758 lines) — _New; monolithic review section_
  - `src/pages/admin/hub-calendar/components/SelectedDateDetails.tsx` (756 lines) — _Large calendar detail view_
  - `src/lib/domain/recruitment/schemas.ts` (711 lines) — _New; candidate to split by recruitment sub-domain_
  - `src/pages/admin/members/import/components/GoogleSheetSyncPanel.tsx` (702 lines) — _New; combines dry-run diff preview, reverse sync, and live progress_
  - `src/pages/admin/recruitment/components/dialog/steps/StepCoachingSessionPanel.tsx` (649 lines) — _New; scheduling, coach assignment, notes, and completion_
  - `src/pages/admin/recruitment/components/dialog/PipelineStepsPanel.tsx` (632 lines) — _Re-grew after Phase 4 decomposition_
  - `src/pages/admin/events/_event-form/components/CoverPhotoCropDialog.tsx` (614 lines) — _New; canvas cropping + UI state_
  - `src/pages/admin/events/[id]/attendance/fields/components/AttendanceFieldEditPanel.tsx` (540 lines; down from 563) — _Monolithic edit panel_
- **Edge Function Files of Concern (Dec 2026):**
  - `supabase/functions/submit-registration/handler.ts` (1,023 lines)
  - `supabase/functions/submit-public-registration/handler.ts` (860 lines)
  - `supabase/functions/cron-sync-members-sheet/logic.ts` (854 lines) + `handler.ts` (520 lines) — _New; 1,374 lines combined_
- **Monolithic Test Files of Concern (Dec 2026):**
  - `src/pages/admin/events/[id]/public-registrations/[registration_id]/__tests__/AdminPublicRegistrationDetailPage.test.tsx` (1,871 lines)
  - `src/lib/domain/attendance-views/__tests__/transforms.test.ts` (1,680 lines)
  - `src/pages/admin/events/[id]/attendance/fields/components/__tests__/AttendanceFieldEditPanel.test.tsx` (1,290 lines)
  - `src/pages/admin/recruitment/__tests__/RecruitmentDetailDialog.steps.test.tsx` (1,203 lines)
  - `src/pages/approvals/review/__tests__/ApprovalReviewPage.test.tsx` (1,032 lines)
  - `src/lib/domain/event-fields/__tests__/schemas.test.ts` (1,026 lines)
  - `src/pages/events/[slug]/register/__tests__/useEventRegistrationPageState.test.ts` (968 lines)
  - `src/pages/admin/events/[id]/attendance/data/bulk-upload/components/__tests__/BulkUploadPanel.test.tsx` (923 lines)
- **Remaining Action Items:**
  - Decompose `StandInRecommenderModal.tsx`, `GoogleSheetSyncPanel.tsx`, `members/dashboard.ts`, and `cron-sync-members-sheet/logic.ts` into focused subcomponents and modules.
  - Decompose `AttendanceFieldEditPanel.tsx` by adopting shared validation components (e.g., `DynamicFieldValidationRulesSection`) similar to `FormFieldEditPanel.tsx`.
  - Extract sub-hooks from `useEventRegistrationPageState.ts` (e.g., auto-lookup logic, registration submission, step transitions).
  - Split massive test files by `describe` blocks and scenarios (e.g., form validation, error states, happy paths).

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

**Status:** ⏳ **In Progress / Partial**

Batching and RPC optimizations have been implemented for high-throughput bulk operations, while chat tool and sequential workflow optimizations remain open. Detailed analysis is tracked in `docs/analysis/n-plus-one-analysis.md`.

- **Resolved:**
  - `bulk-upsert-registrations`: Batched via chunking and atomic `apply_bulk_registration_upsert` RPC.
  - `bulk-upsert-attendance-answers`: Batched via chunking and atomic `apply_bulk_attendance_answer_upsert` RPC.
  - 100% of Edge Functions (including `cron-sync-members-sheet` and `sync-disabled-members-to-sheet`) have Deno unit tests, and all newly created database views declare `with (security_invoker = true)`.
- **Remaining Action Items:**
  - `supabase/functions/chat/tools/getEvents.ts:106-111`: Still executes `Promise.all` inside `.map()` calling `get_event_registration_count` and `get_public_event_registration_count` for each event (up to 25 items). Consolidate into a single batch query or multi-event count RPC.
  - Sequential transactional Edge Functions (`submit-registration`, `submit-public-registration`, `submit-registration-v2`, `check-in-attendee`) can be further consolidated into atomic Postgres stored procedures / RPCs.

---

### 8. Dark Mode & Semantic Token Drift (Post-PR #459)

**Status:** 📋 **Open / Pending** _(New — Dec 2026)_

Following the rollout of class-based Cool Slate Dark mode (`#459`), **40 non-test files** still contain **191 occurrences** of raw `gray-*`, `neutral-*`, or `slate-*` utility classes (`bg-gray-50`, `text-gray-900`, `text-gray-600`, `border-gray-100`, `hover:bg-gray-50`), which degrade contrast and surface consistency in dark mode.

- **Top Offenders (Dec 2026):**
  - `src/pages/admin/events/[id]/registrations/components/PublicRegistrationsList.tsx` (16 occurrences)
  - `src/pages/admin/events/[id]/registrations/components/RegistrationsList.tsx` (13 occurrences)
  - `src/pages/admin/events/[id]/registrations/[registration_id]/index.tsx` (11 occurrences)
  - `src/pages/admin/events/[id]/public-registrations/[registration_id]/index.tsx` (9 occurrences)
  - `src/pages/admin/events/[id]/attendance/data/components/AttendanceData{Table,Mobile,Card}View.tsx` (7 occurrences each; 21 total)
  - `src/pages/admin/events/_event-form/components/CoverPhotoCropDialog.tsx` (6 raw neutral/gray + 5 `bg-white`)
  - _(Note: `CountdownShareCard.tsx` has 15 occurrences — confirm `.theme-light` PNG export scope before modifying.)_
- **Remaining Action Items:**
  - Replace raw neutral/gray/slate surface, border, and text utilities with semantic CSS-variable tokens (`bg-surface`, `bg-surface-hover`, `bg-surface-subtle`, `bg-background`, `text-text`, `text-muted`, `border-border`) per `DESIGN.md`.

---

### 9. Duplicated Dynamic Field Renderers

**Status:** 📋 **Open / Pending** _(New — Dec 2026)_

Event registration maintains a full parallel copy of the shared field renderers in `src/components/fields/`, totaling **1,197 duplicated lines** across 6 files:

- **Shared (`src/components/fields/`):** `SelectFieldRenderer.tsx` (583), `DateFieldRenderer.tsx` (314), `RatingFieldRenderer.tsx` (173), `DynamicFieldRenderer.tsx` (125), `TextFieldRenderer.tsx` (83), `CheckboxFieldRenderer.tsx` (25)
- **Event Registration Copy (`src/pages/events/[slug]/register/components/field-renderers/`):** `SelectFieldRenderer.tsx` (575), `DateFieldRenderer.tsx` (322), `DynamicFieldRenderer.tsx` (107), `RatingFieldRenderer.tsx` (87), `TextFieldRenderer.tsx` (82), `CheckboxFieldRenderer.tsx` (24)
- **Remaining Action Item:**
  - Consolidate event-specific props (such as role allotment / remaining slot indicators on `SelectFieldRenderer`) into `src/components/fields/` and remove the parallel directory to prevent behavioral drift.

---

## Multi-Phase Refactoring Roadmap

| Phase                                              | Task                                    |     Status     | Target Area                                                                                      |
| :------------------------------------------------- | :-------------------------------------- | :------------: | :----------------------------------------------------------------------------------------------- |
| **Phase 1: Critical Fixes & Type Safety**          | Implement Error Boundaries              |  ✅ Completed  | Root router & Layout error boundaries                                                            |
|                                                    | Remove `as any` Casting                 |  ✅ Completed  | Zero `any` / `no-explicit-any` / prod `@ts-expect-error` across app & tests                      |
|                                                    | Fix Direct DOM Manipulation             |  ✅ Completed  | Scroll ref + React ref focus in `StepRecruiterNotesThread`                                       |
| **Phase 2: Component & Hook Refactoring**          | Break down Large Files                  |    📋 Open     | `StandInRecommenderModal`, `GoogleSheetSyncPanel`, `useEventRegistrationPageState`, `dashboard`  |
|                                                    | Review `useEffect` Dependencies         |  ✅ Completed  | Listeners guarded; zero `set-state-in-effect` overrides                                          |
| **Phase 3: Architectural & Backend Optimizations** | Supabase Edge Function N+1 Optimization | ⏳ In Progress | `getEvents.ts` count RPC, transactional RPCs                                                     |
|                                                    | Test File Restructuring                 | ⏳ In Progress | Recruitment dialogs split; split remaining >1,000-line test files                                |
|                                                    | Strict Domain Hooks                     |  ✅ Completed  | Repository pattern in `src/lib/domain/` (incl. `fetchBroadcastDashboardStats`)                   |
| **Phase 4: Recruitment Phase 5 Hardening**         | Decompose Monolithic Panel & Handlers   |  ✅ Completed  | `PipelineStepsPanel.tsx` subcomponents, `update-recruitment-stage` actions                       |
|                                                    | Migration Squashing & Metadata Trigger  |  ✅ Completed  | Squashed RPC migration & forward `sync_user_dob_metadata` trigger                                |
| **Phase 5: Dec 2026 Audit & UI Hardening**         | Fix P0 Regressions                      |  ✅ Completed  | `useBroadcastDashboardStatsQuery`, `LongLeaveRequestPage.test`, `StepCoachingSessionPanel`, etc. |
|                                                    | Dark Mode Semantic Token Sweep          |    📋 Open     | 191 raw `gray-*`/`neutral-*`/`slate-*` occurrences across 40 files                               |
|                                                    | Consolidate Duplicated Field Renderers  |    📋 Open     | Merge `register/components/field-renderers/` into `src/components/fields/` (~1,197 LOC)          |
|                                                    | Migration Hygiene Watchlist             |    📋 Open     | 198 SQL migrations (+74 since Oct 2026); consider squashing older migrations if `db reset` slows |
