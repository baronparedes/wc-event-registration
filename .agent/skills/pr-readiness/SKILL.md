---
name: pr-readiness
description: >-
  Pre-PR readiness audit, gap detection, verification, and PR authoring workflow
  for this repository. Activate before committing final changes, pushing a
  feature branch, or running `gh pr create`, or whenever the user asks to check
  for gaps before opening a Pull Request.
---

# Pull Request Readiness & Gap-Check Skill

Use this runbook before opening any Pull Request to ensure zero cross-layer, security, database, testing, or documentation gaps slip through.

---

## 1. Non-Negotiable PR Guardrails

- **Never merge or approve PRs:** AI agents must **NEVER** run `gh pr merge`, approve PRs, enable auto-merge, or push/fast-forward directly to `main`.
- **Allowed actions:** Create feature branches, commit changes, run validation checks, push the feature branch (`git push -u origin <branch>`), and open a PR (`gh pr create`).
- All PR reviews, approvals, and merges are strictly reserved for the USER.

---

## 2. Branch & Commit Standards

1. **Branch Naming:** Always work off a feature branch (never `main`) using a clear prefix:
   - `feat/<short-kebab-summary>`
   - `fix/<short-kebab-summary>`
   - `chore/<short-kebab-summary>`
   - `refactor/<short-kebab-summary>`
   - `docs/<short-kebab-summary>`
   - `test/<short-kebab-summary>`
2. **Conventional Commits:** Use concise, scoped Conventional Commit messages:
   - `feat(forms): add optional submission window`
   - `fix(attendance): guard RFID listener when modal is closed`
   - `chore(skills): add pr-readiness gap-check skill`
3. **Sync Check:** Ensure the branch is up to date with `main` (or clearly note any intentional base branch).

---

## 3. Five-Gate Pre-PR Gap Audit

Run through all five gates against `git status` and `git diff main...HEAD` before pushing or opening the PR.

### Gate 1 — Diff & Scope Hygiene

- [ ] Inspect `git status` and `git diff --stat main...HEAD`.
- [ ] Confirm no unintended files, scratch scripts, local logs (`local-broadcasts.log`), `.env` files, or unrelated refactors are staged.
- [ ] Confirm no leftover `console.log` debugging statements (outside structured Edge Function logs), hardcoded secrets, API keys, or real personal PII.
- [ ] Verify all user-requested requirements and edge cases are actually addressed in the diff.

### Gate 2 — Cross-Layer Completeness

Trace every changed entity or feature end-to-end and verify no downstream layer was missed:

- **Database ↔ Types ↔ RPCs:**
  - If columns, tables, or enums were added/changed in `supabase/migrations/`, verify `supabase/functions/_shared/database.types.ts` is updated to match.
  - Check related SQL RPCs (e.g., `duplicate_form`, `duplicate_event`, listing/export RPCs) to ensure new columns are copied/returned where expected.
- **Edge Functions ↔ Frontend Domain ↔ Hooks:**
  - Verify public/admin Edge Functions (`get-public-*`, `submit-*`, etc.) select and enforce new fields/constraints server-side (never rely on UI-only enforcement).
  - Verify frontend DB/Edge calls live in `src/lib/domain/<feature>/api.ts` (using `createEdgeFunctionCaller`), not directly inside React components or hooks.
  - Verify React Query mutations invalidate all affected query keys (admin lists, detail queries, AND public/Hub queries).
  - Verify date/time inputs convert cleanly between `datetime-local` (`toDatetimeLocal`) and UTC+8 ISO (`localDateTimeToUTC8ISO`) without double-appending offsets.
- **UI Surfaces (Admin + Mobile + Public/Hub):**
  - Admin listing views render both Desktop (`ListTable`) and Mobile (`MobileCard`) variants via `useIsMobileViewport`.
  - Semantic theme tokens (`bg-surface`, `text-text`, `border-border`, etc.) are used instead of hardcoded `bg-white` or raw neutral colors, and dark mode looks clean.
  - Labels and dropdown options mirror existing domain terminology (never invent synthetic labels; pass `placeholder=""` on required selects with default values).
- **AI & Automation Surfaces:**
  - If an entity schema changed (Events, Forms, Fields), check whether `supabase/functions/generate-entity-blueprint/`, `EntityBlueprintAiModal`, and `supabase/functions/chat/tools/` should also support the new fields.
- **Email Templates (if queued emails changed):**
  - Verify all 4 contract pieces: `public.email_templates` seed migration, `EMAIL_TEMPLATE_SLUGS` + `EMAIL_TEMPLATE_CONTRACTS` in `supabase/functions/_shared/emailTemplates/registry.ts`, fallback builder using `renderBaseEmailLayout`, and `email-templates/<slug>.html` matching Mustache variables.
- **Tests:**
  - New business logic, validation schemas, availability/boundary conditions, Edge Function rejections, and UI states have focused Vitest and/or Deno tests.

### Gate 3 — Security & Database Safety

- **Migrations (`supabase/migrations/`):**
  - Filename uses real UTC creation timestamp (`YYYYMMDDHHMMSS_description.sql`), strictly newer than the latest existing migration, with no fabricated suffixes.
  - Wrapped in `begin; ... commit;` with idempotent DDL (`if not exists`, `drop policy if exists`, `drop constraint if exists`).
  - **Strictly no `anon` access:** No `grant ... to anon` or `anon` RLS policies on internal/domain tables; `revoke execute ... from public, anon` on `security definer` RPCs.
  - **Views:** Every `create or replace view` declares `with (security_invoker = true)`.
  - **RPCs:** Existing parameter names/order preserved; authorization checks (`has_admin_permission(...)`, `service_role`) intact.
- **Edge Functions & CodeQL Safety:**
  - Admin Edge Functions enforce `requiredPermission` (or `requireAdmin: true`) via `useEdgeHook`.
  - **Auditability Check:** Every new or modified privileged Edge Function (mutating data, overriding gates, or exporting PII/CSV) must either rely on a covered DB audit trigger (correlated via `useEdgeHook`'s `x-request-id` / `x-admin-id` headers) or call `logAdminAction({ ..., requestId: guard.requestId })`. Every new sensitive config or security table must evaluate whether a DB audit trigger (`SET search_path = public`, skipping empty `jsonb_diff`, excluding secret/token columns) is required.
  - Fetch mock URL assertions parse `new URL(...)` and check `url.hostname` / `url.pathname` strictly (avoid substring `.includes()` on full URLs to prevent CodeQL `js/incomplete-url-substring-sanitization`).
- **Frontend Code Quality:**
  - Zero `any` types and zero `@typescript-eslint/no-explicit-any` overrides.
  - No inactive `window`/`document` listeners, no trivial `useMemo`, no mutations in `useEffect`, and `useEffect` dependency arrays are complete.

### Gate 4 — Docs & `AGENTS.md` Sync

- Check whether the PR introduces new domain rules, routes, RBAC permissions, background jobs, or architectural patterns that should be documented in `AGENTS.md`, `DESIGN.md`, or `docs/guides/`.
- If documentation should be updated, either update it in the same PR (when straightforward) or flag it explicitly in the PR notes.

### Gate 5 — Verification Commands

1. **Always run fast pre-commit:**
   ```sh
   npm run precommit
   ```
   This validates Prettier formatting, ESLint, TypeScript & Vite build, related Vitest tests, and Deno Edge Function checks/tests. Do **not** run `npm run ci:gate` unless explicitly requested by the user.
2. **If `supabase/migrations/` changed (Local Supabase Migration Dry-Run):**
   - Check local Supabase status:
     ```sh
     npm run supabase:status
     ```
   - If local Supabase is running, apply and verify migrations cleanly (e.g., `supabase migration up --local` or `npm run supabase:db:reset`, plus `supabase test db` if pgTAP tests exist for the area).
   - If Docker / local Supabase is **not** running, do not fabricate results—explicitly record in the PR body under **Migration / Rollout Notes** that local migration dry-run was skipped because local Supabase was offline.

---

## 4. Gap Resolution Policy

- **Auto-fix straightforward gaps:** Formatting (`npm run format`), missing `database.types.ts` entries, missing query invalidations, missing unit/handler tests, minor TypeScript/ESLint issues, or missing `security_invoker = true`. After fixing, re-run `npm run precommit` until green.
- **Ask the user on ambiguous gaps:** If a gap involves product/UX decisions, breaking API/RPC changes, or scope expansion beyond the original request, stop and ask the user before making assumptions.

---

## 5. Creating the PR (`gh pr create`)

Push the feature branch and open the PR against `main` using the standardized template below:

```markdown
## Summary

- <1-3 concise bullets explaining what changed and why>

## Changes by Layer

- **Database / Migrations:** <migration file(s), schema/RPC changes, or "None">
- **Edge Functions / Backend:** <handlers, shared helpers, AI/chat tools, or "None">
- **Frontend / UI:** <domain logic, hooks, Admin/Hub/Public UI changes, or "None">
- **Tests / Docs:** <unit, handler, and UI tests added/updated; doc updates>

## Verification Evidence

- [ ] `npm run precommit` — <pass/notes>
- [ ] Local Supabase migration dry-run — <passed (`supabase migration up --local` / `db reset`) | skipped (local Supabase not running) | N/A>
- [ ] Additional targeted checks (if any): `<command>` — <result>

## Migration / Rollout Notes

- <Required migration order, env vars, Resend template syncs, or "No special rollout steps.">

## Risk & Rollback

- **Risk:** <Low / Medium / High + brief rationale>
- **Rollback:** <How to safely revert if needed>
```

After `gh pr create` succeeds, share the PR URL and a brief summary of any caveats with the user—never merge or approve it.
