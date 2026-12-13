# Supabase Exit & Future Migration Plan

> **Status:** Future Contingency Blueprint (No active migration)
> **Scope:** Full architectural inventory, target stack comparison, phased Strangler-Fig migration roadmap, cutover runbook, and ongoing portability guardrails for migrating off Supabase Cloud.

---

## 1. Executive Summary

This codebase is **significantly more portable than a typical Supabase application** because of strict architectural boundaries already enforced in `AGENTS.md`:

- **Clean Frontend API Boundary:** All 18 domain modules isolate data access inside `src/lib/domain/<feature>/api.ts`. React components and hooks do not call PostgREST directly.
- **Transport-Agnostic Edge Calls:** All **93** Edge Function call sites go through `createEdgeFunctionCaller` / `createEdgeFunctionTextCaller` in [`src/lib/infrastructure/supabase.ts`](../../src/lib/infrastructure/supabase.ts), which uses standard `fetch()` against a single `EDGE_FUNCTION_BASE_URL`.
- **Standardized Backend Handlers:** All **65** Edge Functions are standard `Request -> Response` Deno handlers sharing a centralized middleware wrapper (`useEdgeHook` in [`supabase/functions/_shared/edge.ts`](../../supabase/functions/_shared/edge.ts)).
- **Small Direct-DB, Storage & Realtime Footprint:** Only **8** files use `supabase.from()` (24 call sites), **10** files use `supabase.rpc()` (31 call sites), **2** storage buckets exist (`member_avatars`, `event_covers`), and **4** hooks use Supabase Realtime.

### Where the Real Lock-In Lives

1. **Database-Layer Auth & RLS Coupling (High):** **177** RLS policies, **60** `auth.uid()` references, **10** `auth.jwt()` references, and **61** `auth.users` references across 203 SQL migrations, including RBAC (`admin_role_permissions`, `has_admin_permission()`, `get_my_admin_auth_context()`).
2. **In-Postgres Scheduling, Queues & Secrets (Medium-High):** **9** `pg_cron` jobs calling Edge Functions via `pg_net`, **2** `pgmq` queues (`email_notifications`, `push_reminders`), and **2** Supabase Vault secrets (`project_url`, `cron_role_key`).
3. **Auth Identity & Session Continuity (High):** Admin Email/Password accounts (bcrypt hashes in `auth.users`), Google OAuth, and Custom Yahoo OAuth (`custom:yahoo`), with `auth.users.id` UUIDs referenced across admin roles, approvals, recruitment, and notifications.

### Recommended Strategy

Adopt a **two-stage exit capability**:

1. **Immediate Escape Hatch (1–2 weeks):** Lift-and-shift to **Self-Hosted Supabase** (VPS / Coolify / Hetzner / Cloud VM) if Supabase Cloud pricing, limits, or data residency become urgent. Requires **near-zero code changes**.
2. **Full Vendor Decoupling (6–10 weeks, phased):** If a complete exit from the Supabase ecosystem is needed, execute a **6-phase Strangler-Fig migration** onto **Managed PostgreSQL + Standalone Deno/Hono API + S3/R2 Storage + External Auth (Better Auth / Clerk)** without a big-bang rewrite.

---

## 2. Current Supabase Footprint Inventory

| Subsystem                      | Current Usage in Repo                                                                                                                                 | Key Files / Objects                                                                                                                                                       |        Lock-In        |
| :----------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :-------------------: |
| **PostgreSQL Schema & SQL**    | 203 migrations, 189 SQL functions/RPCs, `pgcrypto`                                                                                                    | `supabase/migrations/`                                                                                                                                                    | **Low** (Standard PG) |
| **RLS & Auth SQL Coupling**    | 177 RLS policies, 60 `auth.uid()`, 10 `auth.jwt()`, 61 `auth.users` refs                                                                              | `supabase/migrations/` (`admin_role_permissions`, `has_admin_permission`, `get_my_admin_auth_context`, `users` RLS)                                                       |       **High**        |
| **Edge Functions (API)**       | 65 Deno functions + `_shared/edge.ts` (`useEdgeHook`)                                                                                                 | `supabase/functions/`, `supabase/functions/deno.json`                                                                                                                     |      **Low-Med**      |
| **Frontend Edge Callers**      | 93 callers via `createEdgeFunctionCaller` / `TextCaller` (plain `fetch`)                                                                              | `src/lib/infrastructure/supabase.ts`, `src/lib/domain/*/api.ts`                                                                                                           |        **Low**        |
| **Direct PostgREST (`.from`)** | 24 calls across 8 files                                                                                                                               | `ai-generator`, `attendance`, `event-fields`, `events`, `forms`, `members`, `recruitment`, `services` (`api.ts`)                                                          |      **Medium**       |
| **Direct RPC (`.rpc`)**        | 31 calls across 10 files                                                                                                                              | `app-settings`, `approvals`, `attendance-fields`, `auth`, `event-fields`, `forms`, `members`, `notifications`, `recruitment`, `services` (`api.ts`)                       |      **Medium**       |
| **Authentication (GoTrue)**    | Admin Email/Password, Google OAuth, Custom Yahoo OAuth (`custom:yahoo`); 17 files reference `supabase.auth`                                           | `src/app/providers/AppProviders.tsx`, `src/hooks/domain/auth/*`, `src/lib/domain/auth/queries.ts`                                                                         |       **High**        |
| **Storage**                    | 2 public buckets: `member_avatars`, `event_covers`                                                                                                    | `src/hooks/domain/members/queries/useMemberAvatarQuery.ts`, `src/lib/domain/events/api.ts`, `supabase/functions/submit-recruitment-application/`, `upload-member-avatar/` |        **Low**        |
| **Realtime**                   | 4 hooks subscribing to 4 tables (`attendance_check_ins`, `attendance_slot_records`, `service_attendance`, `app_notification_recipients`)              | `useAttendanceCheckInRealtime.ts`, `useAttendanceSlotRecordRealtime.ts`, `useServiceAttendanceRealtime.ts`, `useNotificationsQuery.ts`                                    |        **Low**        |
| **Cron, Queues & Vault**       | 9 `pg_cron` jobs, `pg_net` HTTP triggers, 2 `pgmq` queues (`email_notifications`, `push_reminders`), 2 Vault secrets (`project_url`, `cron_role_key`) | `supabase/migrations/`, `supabase/functions/cron-*`                                                                                                                       |     **Med-High**      |
| **CI/CD & Ops**                | Automated backup, restore, and keepalive workflows                                                                                                    | `.github/workflows/supabase-backup.yml`, `supabase-restore.yml`, `supabase_keepalive.yml`                                                                                 |        **Low**        |

### Scheduled `pg_cron` Jobs to Account For

1. `cleanup_expired_edge_rate_limit_buckets` (`0 * * * *`)
2. `process_email_queue_15m` (`*/15 * * * *`)
3. `process_push_reminders_15m` (`*/15 * * * *`)
4. `generate_upcoming_sunday_email_reminders_friday`
5. `generate_upcoming_sunday_push_reminders_friday`
6. `upcoming_sunday_excused_export_email_friday`
7. `weekly_sunday_debrief_monday_morning`
8. `sync_members_google_sheet_daily`
9. `reverse_sync_disabled_members_google_sheet_daily`

---

## 3. Target Architecture Options Comparison

### Option A: Self-Hosted Supabase (VPS / Coolify / Cloud VM)

Run the official Supabase open-source Docker stack (Postgres, GoTrue, PostgREST, Realtime, Storage, Edge Runtime, Kong) on your own infrastructure (e.g., Hetzner, DigitalOcean, AWS EC2, GCP Compute Engine, or managed via Coolify).

- **Effort:** 1–2 weeks
- **Code Changes:** Near-zero (env vars, OAuth redirect URIs, Vault secrets, storage sync)
- **Pros:** Preserves 100% of RLS, PostgREST, GoTrue, Realtime, Edge Functions, `pgmq`, `pg_cron`, `pg_net`, and Vault. Predictable flat infrastructure cost and full data residency.
- **Cons:** You own Postgres upgrades, automated offsite backups, TLS/reverse-proxy hardening, and Docker stack maintenance. Still coupled to Supabase's open-source components.
- **Best When:** Supabase Cloud pricing/tier limits or data-residency requirements trigger a move, and you want minimal engineering disruption.

### Option B: Managed Postgres + Standalone Deno/Hono API + Dedicated Auth & Object Storage _(Recommended for True Vendor Exit)_

Move completely off the Supabase platform onto standard, replaceable building blocks:

- **Database:** Managed PostgreSQL (Neon, AWS RDS, GCP Cloud SQL, Railway, or self-managed PG) — keeps your entire `public` schema, indexes, views, triggers, and `pgcrypto`.
- **Backend API:** Single **Deno + Hono** (or Node + Hono/Fastify) service deployed on Fly.io, Railway, Cloud Run, or a VPS. Choosing **Deno** lets you reuse almost all 65 Edge Functions and `_shared/` utilities (including `deno.json` npm/jsr deps like `ai`, `@ai-sdk/google`, `web-push`, `zod`) with minimal syntax changes.
- **Data Access:** `postgres.js` / `pg` + Drizzle ORM or Kysely inside the API server (replacing PostgREST).
- **Auth:** **Better Auth** (open-source, TypeScript, stores users directly in your Postgres database, supports Email/Password + Google OAuth + Custom OAuth for Yahoo) or a managed provider (**Clerk** / **Auth0**).
- **Object Storage:** **Cloudflare R2** (zero egress fees, S3-compatible) or **AWS S3**.
- **Queues & Cron:** Keep `pgmq` (it is a standard open-source PG extension) or adopt **PgBoss** (pure Postgres, no extension required) + external cron triggers (Cloud Scheduler / Railway Cron / GitHub Actions / in-process cron).
- **Realtime:** Server-Sent Events (SSE) on the API server backed by PostgreSQL `LISTEN/NOTIFY` (or 5–10s React Query polling for kiosk/notifications).

- **Effort:** 6–10 weeks (incremental, zero big-bang rewrite)
- **Pros:** Zero vendor lock-in; every layer is standard and independently swappable; simpler local dev and debugging; full control over SQL, connection pooling, and auth middleware.
- **Cons:** Requires replacing 55 direct `.from()`/`.rpc()` calls, migrating auth & RLS enforcement to the API layer, and refactoring cron/queue triggers.
- **Best When:** You want permanent independence from Supabase's architecture and ecosystem.

### Option C: Cloud-Native Managed Stack (GCP / AWS / Cloudflare)

- **Example (GCP):** Cloud SQL (Postgres) + Cloud Run (API) + Cloud Storage (GCS) + Cloud Scheduler + Cloud Tasks + Firebase Auth / Identity Platform.
- **Example (Cloudflare):** Workers + Hyperdrive + External Postgres + R2 + Queues + Cron Triggers.
- **Effort:** 8–12 weeks
- **Pros:** Fully managed serverless scaling, strong enterprise IAM/compliance.
- **Cons:** Trades Supabase lock-in for GCP/AWS/Cloudflare lock-in; Cloudflare Workers requires adapting Deno-specific APIs and `web-push` Node polyfills.

### Comparison Matrix

| Criterion             | Option A: Self-Hosted Supabase | Option B: Managed PG + Deno/Hono + Better Auth + R2 | Option C: Cloud-Native (GCP / AWS / CF) |
| :-------------------- | :----------------------------- | :-------------------------------------------------- | :-------------------------------------- |
| **Migration Effort**  | **1–2 weeks**                  | **6–10 weeks (phased)**                             | **8–12 weeks**                          |
| **App Code Rewrite**  | Near-zero                      | Moderate (API & Auth layer)                         | Moderate–High                           |
| **Vendor Lock-In**    | Medium (Supabase OSS)          | **Very Low**                                        | High (Cloud vendor)                     |
| **Ops / Maintenance** | Medium–High (Docker/PG)        | Low–Medium                                          | Low                                     |
| **Predictable Cost**  | Excellent (fixed VPS)          | Very Good                                           | Variable (usage-based)                  |
| **Recommended Role**  | **Stage 1 Escape Hatch**       | **Stage 2 Long-Term Target**                        | Only if org standardizes on GCP/AWS     |

---

## 4. Recommended Phased Exit Roadmap (Strangler-Fig)

If you decide to leave Supabase Cloud, **do not do a big-bang rewrite**. Use a Strangler-Fig approach where each subsystem is migrated and verified independently while the app stays live.

```mermaid
flowchart LR
    S0["Stage 0: Guardrails\n(Ongoing)"] --> S1{"Urgent exit\nneeded?"}
    S1 -->|Yes| SH["Stage 1: Self-Hosted Supabase\n(1-2 wks, zero code change)"]
    S1 -->|No / Planned| P1
    SH -->|Later| P1
    P1["Phase 1: Storage\n(R2 / S3)"] --> P2["Phase 2: Cron & Queues\n(PgBoss / Scheduler)"]
    P2 --> P3["Phase 3: Edge Functions\n-> Deno/Hono API"]
    P3 --> P4["Phase 4: Replace .from/.rpc\n(55 call sites)"]
    P4 --> P5["Phase 5: Realtime\n(SSE / LISTEN-NOTIFY)"]
    P5 --> P6["Phase 6: Auth & RLS Cutover\n(Better Auth + PG)"]
```

### Phase 1: Object Storage → Cloudflare R2 / AWS S3 (3–5 days)

Lowest risk, completely decoupled from database and auth.

1. Create two buckets (`member-avatars`, `event-covers`) in R2/S3 behind a custom CDN domain.
2. Sync existing objects from Supabase Storage preserving exact relative object keys (`avatar_object_key`, `cover_image_key`) so **zero database rows need updating**.
3. Route uploads/deletes through backend endpoints (expanding `upload-member-avatar` and adding an event-cover upload/delete endpoint) using S3 SDK or presigned URLs.
4. Update the 2 frontend files (`useMemberAvatarQuery.ts`, `src/lib/domain/events/api.ts`) and `submit-recruitment-application/handler.ts` to resolve URLs from `VITE_STORAGE_PUBLIC_BASE_URL` instead of `supabase.storage`.

### Phase 2: Cron, Queues & Vault → External Scheduler + PgBoss / PG (1 week)

Eliminates `pg_cron`, `pg_net`, and `vault.decrypted_secrets` dependencies.

1. Move `project_url` and `cron_role_key` out of Supabase Vault into standard server environment variables (`API_BASE_URL`, `CRON_ROLE_KEY`).
2. Replace the 9 `pg_cron` + `pg_net` triggers with an external scheduler (Cloud Scheduler, Railway Cron, Coolify Cron, or GitHub Actions scheduled workflows) invoking the existing `cron-*` HTTP endpoints with `X-Cron-Key`.
3. For `email_notifications` and `push_reminders` queues:
   - If staying on Postgres with `pgmq` available: keep `pgmq` as-is.
   - If moving to a managed Postgres without `pgmq` (e.g., RDS/Cloud SQL): replace with **PgBoss** (pure Postgres tables, no C extension needed) or a simple `job_queue` table with `SELECT ... FOR UPDATE SKIP LOCKED`.
4. Retire `.github/workflows/supabase_keepalive.yml`.

### Phase 3: Edge Functions → Standalone Deno + Hono API Server (1–2 weeks)

Unlocks all 65 backend endpoints with minimal code churn.

1. Stand up a single Deno + Hono HTTP server (e.g., `server/main.ts`) mounting each existing `supabase/functions/<name>/handler.ts` at `POST /api/<name>` (or `/functions/v1/<name>` for drop-in compatibility).
2. Adapt `supabase/functions/_shared/edge.ts` (`useEdgeHook`) to work with Hono's `Request -> Response` lifecycle while initially keeping Supabase JWT verification + Postgres access working during the transition.
3. Point `EDGE_FUNCTION_BASE_URL` in `src/lib/infrastructure/supabase.ts` to the new API base URL via `VITE_API_BASE_URL`. **All 93 frontend callers switch over in a single config change.**
4. Keep Deno unit tests (`supabase/functions/*/__tests__/`) running unchanged against the handlers.

### Phase 4: Replace Direct PostgREST Calls (`.from` & `.rpc`) (2–3 weeks)

Removes PostgREST as a dependency.

1. In the new Deno/Hono API server, introduce a direct PostgreSQL pool (`postgres.js` or `pg`) with Drizzle or Kysely.
2. Migrate the **24** `supabase.from()` calls (8 files) and **31** `supabase.rpc()` calls (10 files) domain-by-domain into typed REST endpoints on the new API server:
   - Existing SQL RPCs (`list_event_attendees_v2`, `get_my_admin_auth_context`, `get_member_event_history`, etc.) can be invoked directly via `SELECT * FROM public.rpc_name($1, $2)` initially—no need to rewrite all 189 SQL functions!
3. Update each `src/lib/domain/<feature>/api.ts` to call `createApiCaller` (the renamed `createEdgeFunctionCaller`). Because hooks and components only import from `api.ts`, **zero UI components need to change**.

### Phase 5: Replace Supabase Realtime (3–5 days)

Only 4 hooks depend on `supabase.channel()`:

- `src/hooks/domain/attendance/state/useAttendanceCheckInRealtime.ts`
- `src/hooks/domain/attendance/state/useAttendanceSlotRecordRealtime.ts`
- `src/hooks/domain/services/state/useServiceAttendanceRealtime.ts`
- `src/hooks/domain/notifications/useNotificationsQuery.ts`

Replacement options (pick per use case):

1. **PostgreSQL `LISTEN/NOTIFY` + SSE endpoint** (`/api/realtime/stream`) on the Deno/Hono server: lightweight triggers publish row IDs on insert/update, and the frontend subscribes via `EventSource` to invalidate the relevant React Query keys.
2. **React Query `refetchInterval`** (e.g., 5–15s when tab is visible) as a zero-infrastructure fallback for notifications or low-frequency admin dashboards.

### Phase 6: Auth & RLS Cutover (2–3 weeks)

Performed **last**, once 100% of data traffic flows through your own API server (so PostgREST RLS is no longer exposed directly to browsers).

1. **Provision Auth Provider (Recommended: Better Auth on Postgres):**
   - Configure Email/Password (admin login), Google OAuth, and Custom OAuth for Yahoo (`custom:yahoo`).
   - Register new OAuth callback URLs in Google Cloud Console and Yahoo Developer Console alongside existing Supabase callbacks for zero-downtime cutover.
2. **Migrate `auth.users` Data:**
   - Export `auth.users` (`id`, `email`, `encrypted_password`, `raw_user_meta_data`, `email_confirmed_at`, `created_at`) and `auth.identities`.
   - **Preserve `id` (UUID)** so all foreign keys/references in `admin_roles`, `approvals`, `recruitment`, `app_notification_recipients`, and `member_notes` remain intact.
   - **Preserve bcrypt hashes:** Supabase GoTrue stores standard bcrypt (`$2a$`/`$2b$`) hashes, which Better Auth (and Clerk/Auth0 custom imports) can verify directly—admins keep their existing passwords without forced resets.
   - OAuth users (Google/Yahoo) authenticate seamlessly via verified email matching.
3. **Replace Auth-Coupled SQL & RLS:**
   - Move authorization checks into API middleware using your existing `admin_role_permissions` table (already data-driven!).
   - For the 189 SQL functions that call `auth.uid()` or `auth.jwt()`: either pass `p_actor_id` / `p_actor_email` explicitly, or wrap DB transactions with `SET LOCAL app.current_user_id = '...'` and replace `auth.uid()` with `current_setting('app.current_user_id', true)::uuid` to retain Postgres RLS as defense-in-depth.
   - Decouple any `REFERENCES auth.users(id)` foreign keys to point to the new `app_users(id)` (or Better Auth `user(id)`) table.
4. **Update Frontend Auth Adapter:**
   - Replace `supabase.auth` calls across `AppProviders.tsx`, `src/hooks/domain/auth/*`, and `src/lib/domain/auth/queries.ts` with the new Auth client SDK.
   - Remove `@supabase/supabase-js` from `package.json` and `supabase/functions/deno.json`.

---

## 5. Data Migration & Cutover Runbook

When executing either Stage 1 (Self-Hosted) or Stage 2 (Final DB Cutover):

1. **Pre-Cutover Rehearsal:**
   - Run a full rehearsal against a staging Postgres instance using the existing `pg_dump` / `restore-guide.md` flow.
   - Verify row counts across critical tables (`users`, `events`, `registrations`, `public_registrations`, `forms`, `form_submissions`, `service_attendance`, `recruitment_applications`, `admin_roles`).
   - Verify all 203 migrations replay cleanly on a fresh database.
2. **Storage Sync:**
   - Sync `member_avatars` and `event_covers` ahead of time (incremental sync), then run a final delta sync during the cutover window.
3. **Maintenance Window (Recommended: off-peak weekday night, 30–60 mins):**
   - Enable read-only / maintenance banner on the frontend.
   - Pause all scheduled cron jobs (`pg_cron` / external scheduler) and drain `email_notifications` and `push_reminders` queues.
   - Take a final consistent `pg_dump` (custom format `-Fc`) of `public` (and `auth` if migrating identities).
   - Restore to target Postgres, run `ANALYZE`, and verify row counts + sequences (`setval`).
   - Switch frontend env vars (`VITE_API_BASE_URL`, auth config, storage base URL) and deploy.
   - Re-enable scheduled jobs pointing to the new API.
4. **Post-Cutover Smoke Verification:**
   - Admin Email/Password login + RBAC route gating (`/admin/settings/roles`, `/admin/approvals`).
   - Member Google OAuth + Yahoo OAuth login + `/profile` event/commitment history.
   - Event registration + public registration + dynamic fields + CSV export.
   - Event cover photo upload & member avatar display.
   - Kiosk check-in realtime updates + notification bell delivery.
   - Manual trigger of `cron-process-email-queue` (using local/test recipient).
5. **Rollback Trigger:**
   - Keep Supabase Cloud project intact (paused/read-only) for **14–30 days** post-cutover. If a critical regression occurs within the maintenance window before new writes accumulate, revert frontend env vars and re-enable Supabase crons.

---

## 6. "Stay Portable" Guardrails for Future Development

Following these lightweight practices in day-to-day PRs keeps Supabase lock-in from growing and preserves a low-cost exit path:

1. **Preserve the `src/lib/domain/*/api.ts` Boundary:** Never import `supabase` in React components or hooks (beyond existing `supabase.auth` and `supabase.storage`). Consider wrapping the 3 realtime hooks and `useMemberAvatarQuery.ts` behind domain API helpers as well.
2. **Prefer Edge Functions for New Endpoints:** Route new mutations and complex queries through Edge Functions + `createEdgeFunctionCaller` instead of adding new direct `supabase.from()` / `supabase.rpc()` calls from the browser.
3. **Keep Edge Handlers Framework-Light:** Keep business logic in `handler.ts` operating on standard Web `Request` / `Response` objects, and keep Supabase client instantiation isolated inside `supabase/functions/_shared/edge.ts`.
4. **Avoid New `auth.users` / `auth.uid()` SQL Coupling:** Where practical in new tables and RPCs, reference `public.users(id)` (or pass verified actor IDs/emails from Edge Functions) instead of adding new foreign keys to `auth.users` or inline `auth.jwt()` expressions.
5. **Always Store Relative Storage Keys:** Continue storing relative keys (`avatar_object_key`, `cover_image_key`) in Postgres rather than full `https://<project>.supabase.co/storage/v1/...` URLs.
6. **Keep `pg_cron` / `pgmq` SQL Thin:** Cron definitions should only dispatch HTTP calls or enqueue small JSON payloads—keep all business logic in TypeScript handlers so scheduling engines remain trivially swappable.
7. **Stick to Standard PostgreSQL:** Avoid introducing proprietary or Supabase-only Postgres extensions beyond standard PG + `pgcrypto`.
8. **Test Backup Portability Quarterly:** Periodically validate [`docs/guides/restore-guide.md`](../guides/restore-guide.md) against a clean local Postgres instance to guarantee backups are always restorable outside Supabase Cloud.
