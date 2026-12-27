# Full Offline PWA & Mobile Offline Architecture Plan

> **Status:** Planning Blueprint (design only — no application code changes yet)
> **Offline Model:** Read-only offline across the app; write actions disabled when offline (with the existing Event-Day Check-In queue preserved as an isolated exception)
> **Cache Strategy:** Hybrid (cache-on-visit + lightweight network-aware prefetch for Hub and signed-in member essentials)
> **SW Update Strategy:** Controlled user update prompt (`registerType: 'prompt'`)
> **Mobile Alignment:** Platform-agnostic offline core in `src/lib/offline/` first (ESLint-guarded, zero DOM coupling) for clean extraction to `apps/mobile` (Expo React Native)
> **Related Docs:** [`native-mobile-strategy.md`](./native-mobile-strategy.md), [`push-notification-scalability-roadmap.md`](./push-notification-scalability-roadmap.md), [`tech-debt-analysis.md`](./tech-debt-analysis.md), [`DESIGN.md`](../../DESIGN.md), [`rbac-architecture.md`](../guides/rbac-architecture.md)

---

## 1. Executive Summary

Welcome Hub already ships as an installable PWA (`vite-plugin-pwa`, `public/manifest.webmanifest`, `public/push-worker.js`, `PWAInstallPromptBanner`) and includes a targeted offline implementation for Event-Day Check-In (`attendanceDataSnapshot.ts` + `useQueuedCheckInAttendeeMutation.ts`). However, the rest of the application cannot be used offline:

- `OfflineNavigationGuard` in [`src/app/router.tsx`](../../src/app/router.tsx) blocks 68 of 70 routes whenever `navigator.onLine === false`.
- TanStack React Query keeps all fetched data in memory only (`AppProviders.tsx`), so any refresh or cold launch offline loses every query result.
- Workbox precaches static app assets, but does not cache Google Fonts or public Supabase Storage images (`member_avatars`, `event_covers`), and runs `registerType: 'autoUpdate'` with `skipWaiting: true`, which risks lazy-chunk mismatches mid-session.
- `RequireAdminAuth` and `useAdminAuthQuery` depend on a live `get_my_admin_auth_context` RPC call for all non-attendance routes.

This plan establishes a **read-only full offline PWA** that works reliably from cold start, protects member and admin PII through strict user-scoped cache isolation and deterministic logout purges, and shares its core offline architecture with the upcoming Expo React Native app in `apps/mobile`.

### Core Architectural Decisions

| Area                       | Decision                                                                                                                                                                                  | Rationale                                                                                                                                                            |
| :------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Offline Write Policy**   | **Read-only offline.** Do not introduce new offline write queues; disable mutations cleanly with clear messaging.                                                                         | Eliminates conflict resolution, partial-failure sync bugs, stale validation rules, and captcha/attestation bypasses.                                                 |
| **Check-In Exception**     | **Keep existing Event-Day Check-In queue isolated** (`useQueuedCheckInAttendeeMutation` + `attendanceDataSnapshot`).                                                                      | Already shipped and tested for kiosk/event-day operations; isolating it avoids regressing live event check-in while keeping the rest of the app simple.              |
| **Public / Captcha Flows** | **Viewing only offline.** Public event details, schedules, and form previews remain viewable offline; registration/submission & Turnstile steps are disabled until online.                | Turnstile tokens (and native App Check tokens) cannot be minted offline; avoids abuse risk and failed deferred submissions.                                          |
| **Cache Population**       | **Hybrid:** cache-on-visit for all eligible routes + lightweight background prefetch of Hub & signed-in member essentials when online.                                                    | Ensures core member views (Hub, Profile, Commitments, Notifications) work offline even if not opened in the current session, without downloading heavy admin tables. |
| **Data Persistence Layer** | **React Query persisted to IndexedDB (Web) / MMKV or SQLite (Mobile)** — never Service Worker HTTP cache for Supabase JSON/RPC responses.                                                 | Enables user-scoping, per-query allowlists, schema versioning, PII TTL caps, deterministic logout wipes, and 100% shared policy logic with Expo.                     |
| **PWA Update Experience**  | **Controlled update prompt** (`registerType: 'prompt'`) with a non-intrusive "Update available — Refresh" banner.                                                                         | Prevents silent mid-session SW swaps from breaking React lazy route chunks while keeping updates one tap away.                                                       |
| **Security & PII Posture** | **User-scoped cache namespaces, full wipe on sign-out, strict PII TTLs, fail-closed offline RBAC.**                                                                                       | Prevents cross-user data leakage on shared devices and bounds how long sensitive roster/member data remains on disk.                                                 |
| **Mobile Code Sharing**    | Build platform-agnostic offline modules + adapter interfaces in `src/lib/offline/` first (ESLint-guarded, zero DOM imports), then extract to shared packages when `apps/mobile` advances. | Respects the separate-lockfile monorepo rule in [`native-mobile-strategy.md`](./native-mobile-strategy.md) §5.1 while guaranteeing architectural parity.             |

---

## 2. Goals & Non-Goals

### Goals

| #   | Goal                                  | Success Measure                                                                                                                                                                                                       |
| :-- | :------------------------------------ | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| G1  | **True cold-start offline boot**      | Installed PWA (iOS Safari standalone, Android Chrome, Desktop) launches offline from home screen with full app shell, fonts, theme, and cached navigation without network errors.                                     |
| G2  | **Read-only offline browsing**        | Previously visited routes and prefetched member/Hub data render cleanly offline with cached avatars and event covers. Unvisited routes display a helpful offline empty state rather than crashing or hanging.         |
| G3  | **Explicit, consistent read-only UX** | A subtle global offline banner communicates read-only status; all write buttons/forms (except Event-Day Check-In) are consistently disabled with clear accessible explanations.                                       |
| G4  | **Zero cross-user PII leakage**       | Signing out or switching accounts deterministically purges all user-scoped IndexedDB/MMKV caches, runtime image caches (where appropriate), and in-memory query state.                                                |
| G5  | **Graceful offline auth & RBAC**      | Signed-in members and admins retain read-only access to their authorized cached screens within bounded TTLs; RBAC fails closed when no matching cached auth context exists and re-validates immediately on reconnect. |
| G6  | **Safe PWA updates**                  | Deploying a new build never triggers unhandled `ChunkLoadError` crashes; users see a controlled update prompt and reload cleanly on demand.                                                                           |
| G7  | **Web + Expo architectural parity**   | 100% of offline policy logic (cache allowlist, TTL rules, namespace keys, warmup manifest, mutation guard rules) is platform-neutral and ready for `apps/mobile`.                                                     |

### Non-Goals

- Building a general-purpose offline mutation queue, background sync replay engine, or CRDT/conflict-resolution layer.
- Allowing offline submissions for public registrations, public forms, excuse/long-leave requests, approvals, or admin authoring.
- Bypassing or deferring Cloudflare Turnstile (web) or App Check (native) verification offline.
- Refactoring or moving the root web app into npm workspaces (`apps/web`) as a prerequisite for offline PWA work (see [`native-mobile-strategy.md`](./native-mobile-strategy.md) §5.1).
- Expanding or redesigning the existing Event-Day Check-In offline queue beyond ensuring clean coexistence with the global offline banner and logout guard.

---

## 3. Current-State Gap Analysis

The table below maps what already exists in the repository against what is missing for a full offline read-only PWA and future mobile parity.

| Layer                       | Current State in Repo                                                                                                                                                                                                                                                                                               | Gap / Blocker                                                                                                                                                                                                                                   |
| :-------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **PWA Build & SW**          | [`vite.config.ts`](../../vite.config.ts) uses `VitePWA` with `registerType: 'autoUpdate'`, `skipWaiting: true`, `clientsClaim: true`, `globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}']`, `navigateFallback: '/index.html'`, `importScripts: ['/push-worker.js']`.                                            | No runtime caching for Google Fonts or Supabase Storage images (`member_avatars`, `event_covers`). `autoUpdate` + `skipWaiting` can invalidate lazy chunks mid-session. `manifest.webmanifest` lacks `id`, `scope`, and maskable icon metadata. |
| **Routing & Offline Guard** | [`src/app/router.tsx`](../../src/app/router.tsx) defines `OfflineNavigationGuard` + `isOfflineSupportedPath`, which hard-blocks all routes offline except `adminEventAttendanceDataPattern` and `adminEventAttendanceCheckInPattern`.                                                                               | Users cannot open Hub (`/`), Profile (`/profile`), Event details, Forms, Approvals, or Admin views offline even if cached.                                                                                                                      |
| **Query Cache**             | [`src/app/providers/AppProviders.tsx`](../../src/app/providers/AppProviders.tsx) creates a plain in-memory `QueryClient` (`retry: 1`, default `networkMode: 'online'`).                                                                                                                                             | All cached data disappears on reload/app restart. Offline queries pause or error instead of serving persisted data seamlessly.                                                                                                                  |
| **Auth & RBAC Offline**     | [`src/lib/domain/auth/queries.ts`](../../src/lib/domain/auth/queries.ts) calls `supabase.auth.getSession()` then `fetchMyAdminAuthContext()` (`get_my_admin_auth_context` RPC). `RequireAdminAuth` only bypasses offline for attendance routes.                                                                     | Reloading offline while on an admin/member route causes `fetchMyAdminAuthContext` to fail; `supabase.auth` auto-refresh attempts network calls while offline.                                                                                   |
| **Online Detection**        | [`src/hooks/utils/useOnlineStatus.ts`](../../src/hooks/utils/useOnlineStatus.ts) wraps `window` `online`/`offline` events and `navigator.onLine`.                                                                                                                                                                   | Browser-coupled (cannot share with Expo) and lacks integration with React Query's `onlineManager`.                                                                                                                                              |
| **Media & Fonts**           | [`index.html`](../../index.html) loads Google Fonts (`Arimo`, `JetBrains Mono`). [`useMemberAvatarQuery.ts`](../../src/hooks/domain/members/queries/useMemberAvatarQuery.ts) and [`src/lib/domain/events/api.ts`](../../src/lib/domain/events/api.ts) resolve public URLs from `member_avatars` and `event_covers`. | Fonts and public images fail to load offline unless cached by Workbox (web) or `expo-image` (mobile).                                                                                                                                           |
| **Write Controls**          | Individual pages/forms assume online connectivity (except [`useQueuedCheckInAttendeeMutation.ts`](../../src/hooks/domain/attendance/mutations/useQueuedCheckInAttendeeMutation.ts)).                                                                                                                                | Attempting mutations offline triggers raw network/Edge Function errors instead of clear, consistent disabled UI states.                                                                                                                         |
| **Logout & Cache Hygiene**  | `AppProviders.tsx` removes only `myRecruitmentApplication` and invalidates auth/profile queries on `SIGNED_OUT`.                                                                                                                                                                                                    | No centralized purge for persisted caches, IndexedDB stores, or runtime caches on sign-out or account switch.                                                                                                                                   |
| **Hosting & Rewrites**      | [`vercel.json`](../../vercel.json) rewrites `/events/:slug` and `/forms/:slug` to `/api/og`, plus catch-all `/(.*)` to `/index.html`, and enforces strict CSP.                                                                                                                                                      | SW navigation handling must serve precached `/index.html` cleanly for `/events/:slug/*` and `/forms/:slug/*` offline without being broken by `/api/og` or `/.well-known/*`.                                                                     |
| **Existing Check-In Queue** | [`attendanceDataSnapshot.ts`](../../src/lib/infrastructure/attendanceDataSnapshot.ts) (IndexedDB + `localStorage`, 24h TTL) and `useQueuedCheckInAttendeeMutation.ts` (`localStorage` queue).                                                                                                                       | Works independently today; must be explicitly preserved as an isolated exception and protected against accidental wipe while unsynced check-ins exist.                                                                                          |

---

## 4. Target Architecture (Web PWA + Native Mobile Parity)

### 4.1 Layered Architecture

The architecture strictly separates **platform-neutral offline policy** from **platform-specific storage, network, and asset caching**. All platform-neutral code starts in `src/lib/offline/` under the existing ESLint `no-restricted-imports` boundary (no imports from `@/hooks`, `@/pages`, `@/components`, DOM globals, or React Native), ready for clean extraction to `@welcomehub/platform` / `@welcomehub/query` per [`native-mobile-strategy.md`](./native-mobile-strategy.md) §5.2.

```mermaid
flowchart TD
    subgraph Core["Shared Platform-Agnostic Offline Core (src/lib/offline/ -> future @welcomehub/offline)"]
        Policy["Query Persistence & PII TTL Policy"]
        Namespace["User-Scoped Cache Namespace Resolver"]
        Lifecycle["Cache Lifecycle & Logout Purge Orchestrator"]
        Warmup["Hybrid Prefetch Manifest & Throttling Rules"]
        MutGuard["Offline Mutation Guard Policy (incl. Check-In Exception)"]
        Adapters["Adapter Interfaces (OfflineStorageAdapter, NetworkStatusAdapter, AssetCacheAdapter)"]
    end

    subgraph Web["Web PWA Platform Layer (src/lib/infrastructure/offline/ + VitePWA)"]
        IDB["IndexedDB Persister (per-user namespace)"]
        WebNet["Browser Online Adapter (navigator.onLine + onlineManager)"]
        Workbox["Workbox SW (injectManifest / prompt, App Shell + Fonts + Public Storage Images)"]
        WebUI["Web Shell UX (OfflineStatusBanner, PWAUpdatePromptBanner, OfflineUnavailableState)"]
    end

    subgraph Mobile["Expo Native Platform Layer (apps/mobile/src/platform/offline/)"]
        MMKV["Encrypted MMKV / expo-sqlite Persister"]
        NetInfo["@react-native-community/netinfo + AppState"]
        ExpoImg["expo-image Disk Cache + EAS Update"]
        MobileUI["Native Shell UX (Offline Banner, Disabled CTAs, Empty States)"]
    end

    subgraph SharedRuntime["Shared App Layer"]
        RQ["TanStack React Query (PersistQueryClientProvider, networkMode: offlineFirst)"]
        CheckIn["Isolated Exception: Event-Day Check-In Queue"]
    end

    Web --> Adapters
    Mobile --> Adapters
    RQ --> Core
    WebUI --> RQ
    MobileUI --> RQ
    WebUI -. "coexists with" .-> CheckIn
```

### 4.2 Platform-Agnostic Core Contracts (`src/lib/offline/`)

These interfaces deliberately align with the `PlatformServices` / `KeyValueStorage` contract proposed in [`native-mobile-strategy.md`](./native-mobile-strategy.md) §5.3 so zero rework is needed when extracting shared packages:

```ts
// src/lib/offline/types.ts (illustrative contract — zero DOM/RN imports)

export type OfflineStorageKind = 'query_cache' | 'auth_snapshot' | 'metadata';

export interface OfflineKeyValueStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
  clearNamespace(prefix: string): Promise<void>;
}

export interface NetworkStatusSnapshot {
  isOnline: boolean;
  /** Optional hint for throttling background prefetch (e.g. cellular / save-data / 2g) */
  isConstrained: boolean;
}

export interface NetworkStatusAdapter {
  getSnapshot(): NetworkStatusSnapshot;
  subscribe(listener: (snapshot: NetworkStatusSnapshot) => void): () => void;
}

export interface AssetCacheAdapter {
  /** Purges runtime-cached images/assets if required on logout or version bump */
  clearDynamicAssetCaches(): Promise<void>;
}

export type CacheSensitivityTier =
  | 'public' // Tier 1: Hub listings, public event/form definitions, static settings
  | 'member_personal' // Tier 2: Signed-in user's own profile, commitments, notifications, applications
  | 'admin_pii' // Tier 3: Admin lists/details containing other members' PII
  | 'never_persist'; // Tier 4: Auth mutations, one-time tokens, live search, AI streams, signed URLs

export interface QueryCacheRule {
  tier: CacheSensitivityTier;
  persist: boolean;
  /** Maximum age in ms before persisted entry is discarded on hydration */
  maxPersistAgeMs: number;
}
```

### 4.3 Web PWA Layer Design

#### A. Service Worker Strategy (`vite-plugin-pwa` + Workbox)

Switch [`vite.config.ts`](../../vite.config.ts) from silent `autoUpdate` to **controlled prompt updates** and add targeted runtime caching:

1. **Registration mode:** `registerType: 'prompt'` (remove `skipWaiting: true` from auto-activation; trigger `SKIP_WAITING` only when the user clicks "Refresh" on `PWAUpdatePromptBanner`, or automatically on fresh cold start when no tabs are active).
2. **Precaching (App Shell & Route Chunks):**
   - Keep `globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}']` so all Vite lazy-loaded route chunks are precached during SW install.
   - Audit `maximumFileSizeToCacheInBytes` against chunk sizes (`vite.config.ts` already splits vendor chunks cleanly).
   - Keep `importScripts: ['/push-worker.js']` (or merge cleanly if migrating to `injectManifest` later).
3. **Navigation Fallback & Vercel Rewrites:**
   - Keep `navigateFallback: '/index.html'`.
   - Expand `navigateFallbackDenylist` to exclude:
     - `/^\/sdk\//` (Welcome Hub Sign-in SDK)
     - `/^\/api\//` (Vercel OG serverless endpoints)
     - `/^\/\.well-known\//` (Apple AASA & Android `assetlinks.json` from `native-mobile-strategy.md` §7.2)
   - Note on `/events/:slug` and `/forms/:slug`: when online, Vercel's `/api/og` rewrite serves HTML with OG tags for crawlers and redirects/serves the SPA for browsers; when offline, Workbox intercepts navigation requests matching `/events/*` and `/forms/*` and serves precached `/index.html`, letting React Router boot cleanly into the cached route.
4. **Runtime Caching Rules (Assets ONLY — NO Supabase JSON/RPC):**
   - **Google Fonts stylesheets** (`https://fonts.googleapis.com`): `StaleWhileRevalidate`, cache `google-fonts-stylesheets`, max 10 entries, 30 days.
   - **Google Fonts webfont files** (`https://fonts.gstatic.com`): `CacheFirst`, cache `google-fonts-webfonts`, max 30 entries, 365 days, `CacheableResponsePlugin({ statuses: [0, 200] })`.
   - **Supabase public event covers** (`https://*.supabase.co/storage/v1/object/public/event_covers/*` and `/storage/v1/render/image/public/event_covers/*`): `StaleWhileRevalidate`, cache `supabase-event-covers`, max 60 entries, 14 days.
   - **Supabase public member avatars** (`https://*.supabase.co/storage/v1/object/public/member_avatars/*` and `/storage/v1/render/image/public/member_avatars/*`): `CacheFirst` (with background expiration), cache `supabase-member-avatars`, max 200 entries, 7 days.
   - **Strictly excluded from SW Cache Storage:**
     - `https://*.supabase.co/rest/v1/*`
     - `https://*.supabase.co/functions/v1/*`
     - `https://*.supabase.co/auth/v1/*`
     - `https://*.supabase.co/realtime/v1/*`
     - Rationale: Keeping all API/DB data exclusively inside user-scoped IndexedDB (managed by React Query Persister) guarantees strict user isolation, per-query PII TTLs, schema version busting, and deterministic logout wipes — and avoids duplicated caching layers.
5. **Manifest Enhancements ([`public/manifest.webmanifest`](../../public/manifest.webmanifest)):**
   - Add stable `"id": "/"`, `"scope": "/"`, `"orientation": "portrait-primary"`, and separate `"purpose": "any"` + `"purpose": "maskable"` icon entries for Android adaptive icons and Lighthouse PWA compliance.

#### B. IndexedDB Query Persistence (`@tanstack/react-query-persist-client`)

- Wrap `AppProviders` with a custom `PersistQueryClientProvider` (or controlled `persistQueryClient` lifecycle bound to the active user namespace).
- Store serialized query dehydration snapshots in a dedicated IndexedDB database (`wc-offline-query-cache`, separate from the existing `wc-event-registration-offline` database used by `attendanceDataSnapshot.ts` so the check-in exception stays isolated).
- Configure `QueryClient` defaults:
  - `queries.networkMode: 'offlineFirst'` — immediately serves cached data when offline instead of pausing or showing spinners, while still revalidating normally when online.
  - `queries.gcTime`: sufficiently long (e.g. 24h default, capped per query tier on dehydration/hydration) so persisted entries are not immediately garbage-collected before persisting.
  - `mutations.networkMode: 'online'` (default) — paired with UI-level disablement so non-check-in mutations never silently queue or hang offline.
- Wire `onlineManager` from `@tanstack/react-query` directly to `NetworkStatusAdapter` (browser `online`/`offline` on web; `NetInfo` on Expo).
- Persist a `buster` string (`${OFFLINE_CACHE_SCHEMA_VERSION}`) so incompatible data-shape releases automatically invalidate old persisted caches cleanly on upgrade.

#### C. Controlled Update Prompt & Lazy-Chunk Safety

- Replace `registerSW({ immediate: true })` in [`src/main.tsx`](../../src/main.tsx) with a dedicated hook/controller (`usePwaUpdateController`) using `registerSW` callbacks (`onNeedRefresh`, `onOfflineReady`, `onRegisteredSW`).
- Render a compact `PWAUpdatePromptBanner` (reusing the `NotificationPrompt` primitive already used by `PWAInstallPromptBanner`) whenever `needRefresh` is true:
  - Message: _"A new version of Welcome Hub is available."_
  - Actions: **Later** (dismisses for session) and **Refresh** (calls `updateServiceWorker(true)`).
- Enhance [`RouteErrorBoundary`](../../src/components/RouteErrorBoundary.tsx) to detect dynamic import / chunk load failures (`Failed to fetch dynamically imported module`, `ChunkLoadError`):
  - If offline → render `OfflineUnavailableState` ("This page isn't available offline yet").
  - If online → offer one-tap reload (with a single-attempt guard to prevent infinite reload loops).

### 4.4 Native Mobile (`apps/mobile`) Alignment Blueprint

Designing the web PWA around `src/lib/offline/` directly accelerates `apps/mobile` (Expo SDK 58 + React Native 0.88.2). Every concern maps 1:1 between platforms:

| Concern                      | Web PWA (`src/`)                                                                        | Expo Native (`apps/mobile/`)                                                                            | Shared Code (`src/lib/offline/` → `@welcomehub/offline`)                          |
| :--------------------------- | :-------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------ | :-------------------------------------------------------------------------------- |
| **App Shell / Code Bundle**  | Workbox precache of Vite JS/CSS/HTML chunks                                             | Native binary + JS bundle compiled in app (offline by default)                                          | N/A (platform-native)                                                             |
| **Query Cache Persistence**  | IndexedDB (`OfflineKeyValueStore` web adapter)                                          | `react-native-mmkv` (encrypted) or `expo-sqlite` KV store                                               | Query persistence policy, dehydration filter, `buster` versioning, TTL validation |
| **Network Detection**        | `navigator.onLine` + `window` events → `onlineManager`                                  | `@react-native-community/netinfo` (`isConnected && isInternetReachable !== false`) → `onlineManager`    | `NetworkStatusAdapter` interface + `useOfflineStatus()`                           |
| **Foreground / Resume Sync** | `visibilitychange` / `online` events                                                    | `AppState` listener → React Query `focusManager` + `supabase.auth.startAutoRefresh/stopAutoRefresh`     | Reconnect invalidation policy                                                     |
| **Image & Avatar Cache**     | Workbox runtime cache (`member_avatars`, `event_covers`)                                | `expo-image` built-in disk cache (`cachePolicy="disk"`)                                                 | Cache key/URL helpers & `AssetCacheAdapter.clearDynamicAssetCaches()`             |
| **Auth Session Storage**     | `supabase-js` `localStorage` + persisted `AdminAuthState`                               | Large Secure Store (`expo-secure-store` AES key + encrypted MMKV, per `native-mobile-strategy.md` §5.3) | Offline auth grace window & fail-closed RBAC rules                                |
| **Offline UX Shell**         | `OfflineStatusBanner` in `AppShell`, disabled `Button`/forms, `OfflineUnavailableState` | Native top banner in Expo Router layout, disabled native `Button`/forms, empty state view               | `useOfflineMutationGuard()` hook & domain copy constants                          |
| **Logout Cache Wipe**        | Clears `QueryClient`, user IndexedDB store, dynamic caches, badge                       | Clears `QueryClient`, user MMKV partition, `expo-image.clearDiskCache()`, badge                         | `clearAllOfflineUserData()` orchestrator                                          |
| **App Updates**              | Workbox `registerType: 'prompt'` + `PWAUpdatePromptBanner`                              | EAS Update (`expo-updates`) + `min_supported_app_version` gate                                          | Update state UX copy                                                              |

> [!NOTE]
> Per [`native-mobile-strategy.md`](./native-mobile-strategy.md) §5.1, `apps/mobile` keeps its own `package.json` and lockfile during early phases. Placing the offline core in `src/lib/offline/` with zero DOM imports lets web ship immediately while guaranteeing drop-in extraction into `@welcomehub/offline` (or `@welcomehub/platform` + `@welcomehub/query`) once Phase 2 of the mobile roadmap begins.

---

## 5. Data Caching, Prefetching & Classification Policy

### 5.1 Cache Classification Matrix

Not all React Query keys should be persisted equally. Dehydration (`shouldDehydrateQuery`) and hydration enforce an explicit **allowlist policy** by query key prefix:

| Tier                           | Sensitivity                                                  | Examples (`QUERY_KEYS` / Domain Keys)                                                                                                                                                                                                    |                                              Persist to Disk?                                              |                  Max Offline TTL                  |               Prefetch When Online?                |
| :----------------------------- | :----------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------: | :-----------------------------------------------: | :------------------------------------------------: |
| **Tier 1 — Public**            | Non-sensitive public content                                 | `publicEventListing`, `publicEventBySlug`, `publicEventFields`, `eventSlotAvailability`, `publicAppSettings`, `publicForms`, `publicFormBySlug`, `publicRecruitmentConfig`                                                               |                                    Yes (`anon` + signed-in namespaces)                                     |                     24 hours                      |          Yes (Hub listing & public forms)          |
| **Tier 2 — Member Personal**   | Signed-in user's own data                                    | `ADMIN_AUTH_QUERY_KEY` (RBAC context), `CURRENT_PROFILE_QUERY_KEY`, member's own event history, own service attendance & commitment history, own excuse/long-leave requests, own notifications (latest page), `myRecruitmentApplication` |                                      Yes (`user:<id>` namespace only)                                      | 7 days (profile/history); 24h (auth/RBAC context) | Yes (lightweight essentials on sign-in / Hub load) |
| **Tier 3 — Admin / Staff PII** | Other members' names, emails, phones, submissions, schedules | `adminEvents`, `adminForms`, `adminHubCalendar`, `adminApprovals`, `adminMemberDetail`, `adminRegistrations`, `adminRecruitmentApplications`, `adminServices`, `adminSettings`                                                           | **Selective** (on-visit only, `user:<id>` namespace only; exclude unbounded search queries & bulk exports) |          **2–4 hours** (strict PII cap)           |               **No** (on-visit only)               |
| **Tier 4 — Never Persist**     | Secrets, one-time tokens, ephemeral/streaming data           | `recruitmentApplicationByToken`, approval review tokens (`/approvals/review/:token`), `connectedAppsKeys.connectInspect`, `adminAttendanceSearchByTerm`, `memberSearch`, AI chat streams, CSV export blobs, push subscription mutations  |                                         **No** (`persist: false`)                                          |                  0 (memory only)                  |                       **No**                       |

### 5.2 Hybrid Cache Population Strategy

1. **Cache-on-Visit (All Tier 1–3 Queries):**
   - Any eligible screen the user opens while online automatically dehydrates its query results into the user-scoped persistent store (throttled writes, e.g. 1s debounce, to avoid IndexedDB thrashing).
2. **Lightweight Background Prefetch (`useOfflineWarmup`):**
   - Runs lazily (`requestIdleCallback` on web; post-interaction idle on mobile) once per session (and at most once every 30 minutes) **only when**:
     - `isOnline === true`
     - `isConstrained === false` (skips if `navigator.connection?.saveData === true` or `effectiveType` is `'slow-2g'` / `'2g'`)
   - **Anonymous warmup bundle (small, ~2–3 requests):**
     - Public Hub event listing (`publicEventListing`)
     - Published public forms listing
     - Public app settings (`publicAppSettings`)
   - **Signed-in member warmup bundle (additive, ~4–5 requests):**
     - Current member profile (`CURRENT_PROFILE_QUERY_KEY`)
     - Member's own event registration history
     - Member's own service commitments & recent attendance history
     - Latest page of notifications (`useNotificationsQuery`)
     - Own recruitment application (`myRecruitmentApplication`, if applicable)
   - **Explicit exclusions from prefetch:** Admin member directory, full event registration lists, Hub Calendar forecast pools, recruitment pipeline lists, and analytics dashboards. Those remain strictly cache-on-visit so we never pull bulk PII onto devices unnecessarily.

### 5.3 Storage Quota, Versioning & Eviction

- **Schema Buster:** Maintain `OFFLINE_CACHE_SCHEMA_VERSION` in `src/lib/offline/constants.ts`. Incrementing it discards incompatible persisted caches cleanly on startup.
- **Size Guardrails:**
  - Cap persisted infinite-query pages (e.g. dehydrate at most the first 2 pages of paginated lists so an admin scrolling 2,000 members doesn't bloat IndexedDB or slow startup deserialization).
  - Wrap IndexedDB writes in graceful error handling (`QuotaExceededError` or Safari private-mode restrictions degrade silently to in-memory cache without crashing the app).
  - Run an expiry sweep on hydration: drop any individual query entry whose `dataUpdatedAt + rule.maxPersistAgeMs < Date.now()`.

---

## 6. Offline Auth, Session Expiry & RBAC Behavior

Offline authentication and role gating are the trickiest parts of an RBAC-driven Supabase app. The plan enforces **fail-closed security with smooth read-only continuity**:

```mermaid
flowchart TD
    Start["App boots or navigates while OFFLINE"] --> HasSession{"supabase.auth.getSession()\nhas stored session?"}
    HasSession -- "No" --> Anon["Use 'anon' cache namespace\nPublic routes viewable; auth routes show Offline Sign-In Required"]
    HasSession -- "Yes (user.id = U)" --> MatchCache{"Persisted AdminAuthState\nexists for user U AND\nwithin 24h RBAC TTL?"}
    MatchCache -- "No" --> FailClosed["Fail Closed for Admin Routes:\nisAuthenticated = false, permissions = []\nMember /profile still works if user U profile cache is valid"]
    MatchCache -- "Yes" --> ReadOnlyRBAC["Allow read-only access to cached routes\nmatching cached permissions()\nShow 'Offline (Read-Only)' banner"]
    ReadOnlyRBAC --> Reconnect["Device reconnects"]
    FailClosed --> Reconnect
    Reconnect --> Revalidate["Refresh JWT + refetch get_my_admin_auth_context()"]
    Revalidate -- "Valid" --> Live["Resume live mode & invalidate stale queries"]
    Revalidate -- "401 / Revoked / Role Changed" --> Purge["Purge user cache if signed out\nor re-evaluate RequireAdminAuth immediately"]
```

### Key Implementation Rules

1. **Prevent Offline Auto-Refresh Failures:**
   - Pause `supabase.auth.stopAutoRefresh()` when transitioning offline, and call `supabase.auth.startAutoRefresh()` immediately on reconnect (mirrors the native `AppState` pattern in [`native-mobile-strategy.md`](./native-mobile-strategy.md) §7.3).
   - Never treat a transient offline network error during token refresh as a `SIGNED_OUT` event that wipes valid cached read-only state prematurely — only genuine auth invalidation (`401`/`invalid_grant` while online) or explicit user sign-out clears the session.
2. **Offline `RequireAdminAuth` Behavior ([`src/app/router.tsx`](../../src/app/router.tsx)):**
   - Remove the special-case `if (isOfflineAttendanceRoute) return children;` bypass that skips RBAC checks completely.
   - Instead, rely on `useAdminAuthQuery()` backed by persisted `ADMIN_AUTH_QUERY_KEY` (with `networkMode: 'offlineFirst'`).
   - If offline and `data` is hydrated from user `U`'s valid cache (`<= 24h` old): evaluate `hasSession`, `isAuthenticated`, and `can(requiredPermission)` normally!
   - If offline and no valid cached `AdminAuthState` exists: fail closed (do not redirect into a broken online `/login` loop; show an inline "Reconnect to verify admin access" offline state).
3. **Hard Offline TTL Caps:**
   - **Admin/RBAC context & Tier 3 Admin PII:** max **24 hours** offline (and 2–4 hours for sensitive list/detail PII). Once expired offline, the user sees an explicit "Cached data expired — reconnect to refresh" state.
   - **Personal Member Profile & Commitments (Tier 2):** max **7 days** offline.
4. **Realtime & Push Resilience Offline:**
   - Update Realtime hooks (`useNotificationsQuery`, `useServiceAttendanceRealtime`, `useAttendanceSlotRecordRealtime`, `useAttendanceCheckInRealtime`) to pause subscriptions or suppress reconnect toast noise while offline, then resubscribe and invalidate active queries on reconnect.

---

## 7. Read-Only Offline UX & Mutation Disablement Strategy

All offline UI must follow [`DESIGN.md`](../../DESIGN.md) semantic tokens (`bg-surface`, `text-text`, `text-muted`, `border-border`, and translucent amber/semantic tints for offline alerts), responsive mobile-first layouts (`flex-col sm:flex-row`), and `AGENTS.md` ergonomics.

### 7.1 Global & Route-Level UX

1. **Global `OfflineStatusBanner` in [`AppShell.tsx`](../../src/components/layout/AppShell.tsx):**
   - Displayed cleanly beneath `AppShellHeader` whenever `!isOnline`.
   - Copy: _"You're offline — viewing cached content in read-only mode."_ (On Event-Day Check-In routes, adapts to reference the active check-in sync status bar instead of contradicting it.)
   - Automatically disappears on reconnect, accompanied by a subtle non-spammy toast (_"Back online — refreshing data"_) only if the user was offline for > 3 seconds.
2. **Replace Restrictive `OfflineNavigationGuard` in [`src/app/router.tsx`](../../src/app/router.tsx):**
   - Remove the blanket block that traps users on `OfflineNavigationFallback` for 68/70 routes.
   - Allow navigation across all routes offline.
   - Introduce a reusable `OfflineUnavailableState` component rendered by pages/views when `!isOnline && !hasCachedData` (or when an uncached lazy route fails to load):
     - Clear icon (`WifiOff`), concise explanation (_"This content hasn't been saved for offline viewing yet. Reconnect to load it."_), and action buttons (**Go Back** / **Go to Hub**).
3. **Cache Freshness Indicator:**
   - When `!isOnline` and cached data is shown, display a compact subtle timestamp badge (_"Saved 2h ago"_) using React Query's `dataUpdatedAt` where helpful (e.g. Hub, Profile, Hub Calendar, Admin lists).

### 7.2 Consistent Mutation Disablement

Introduce a shared, platform-agnostic guard hook (`useOfflineMutationGuard`) and optional wrapper/prop conventions so every write surface behaves predictably:

```ts
// Illustrative API (platform-agnostic via NetworkStatusAdapter)
export function useOfflineMutationGuard(options?: { allowOfflineException?: boolean }) {
  const { isOnline } = useOfflineStatus();
  const isDisabledOffline = !isOnline && !options?.allowOfflineException;
  return {
    isOnline,
    isDisabledOffline,
    offlineReason: isDisabledOffline ? 'Requires an internet connection' : undefined,
  };
}
```

**Enforcement layers (defense in depth):**

1. **UI Layer:**
   - Primary submit/action buttons (`Create`, `Save`, `Submit`, `Approve`, `Decline`, `Delete`, `Archive`, `Send Broadcast`, `Upload`, `Export CSV`, `Sign In`, `Sign Out` warning) disable (`disabled={isDisabledOffline || ...}`) with `title` / helper hint (_"Reconnect to submit"_ or _"Available when online"_).
   - For public/member registration & form routes (`/events/:slug/register`, `/events/:slug/register-public`, `/forms/:slug/submit`):
     - Render event/form header, description, schedule, and field preview in read-only mode with an `AlertBanner` (_"You're offline. You can view details now and submit once you're back online."_).
     - Hide/disable the Cloudflare Turnstile widget and Submit CTA while offline so Turnstile doesn't spin or error.
   - For interactive admin drawers/modals (Approvals approve/decline, Recruitment stage updates, Hub Calendar outreach/recommendations, AI Chat composer):
     - Keep detail views readable; disable mutating controls in footers/headers.
2. **Mutation Hook Layer:**
   - Shared mutation wrapper or `QueryClient` default `mutationCache` guard throws a friendly typed `OfflineMutationBlockedError` if a non-exempt mutation is ever triggered programmatically offline (prevents stray clicks or keyboard shortcuts like Enter from firing doomed requests).

### 7.3 Isolated Exception: Event-Day Check-In Queue

The existing Event-Day Check-In offline subsystem stays **explicitly preserved and isolated**:

- **Scope:** Strictly limited to `adminEventAttendanceCheckInPattern` (`/admin/events/:id/attendance/check-in`) and `adminEventAttendanceDataPattern` (`/admin/events/:id/attendance/data`).
- **Storage Isolation:** Keeps its own IndexedDB store (`wc-event-registration-offline` in `attendanceDataSnapshot.ts`) and queue (`wc:attendance:check-in-queue:<eventId>` in `useQueuedCheckInAttendeeMutation.ts`), separate from the general read-only query cache (`wc-offline-query-cache`).
- **Coexistence Rules:**
  - `useOfflineMutationGuard({ allowOfflineException: true })` opts check-in actions out of the global offline write lock.
  - Global `OfflineStatusBanner` yields to or complements `AttendeeCacheStatusBar` on check-in routes so staff aren't told "read-only" while actively checking in attendees.
  - **Logout Protection:** If an operator attempts to sign out while `pendingCount > 0` in the check-in queue, show a confirmation warning (_"You have N unsynced check-ins. Reconnect to sync before signing out, or confirm to discard them."_) instead of silently deleting queued check-ins.
- **Mobile Continuity:** Maps cleanly to optional Phase 5 Kiosk (`native-mobile-strategy.md` §8.4) without forcing general offline write queues into the core member/public app.

---

## 8. Security, Privacy & Multi-User Cache Isolation

### 8.1 User-Scoped Cache Namespaces

Every persisted query cache entry lives under an explicit namespace key derived from the authenticated Supabase `user.id`:

- Unauthenticated visitor: `wc:rq:v<schema>:anon`
- Signed-in user: `wc:rq:v<schema>:user:<auth_user_id>`

**Invariant:** When `auth_user_id` changes (anonymous → User A, User A → signed out, User A → User B), the active persister switches namespaces immediately. User B can never hydrate User A's cached profile, notifications, or admin PII.

### 8.2 Deterministic Logout & Session-Mismatch Purge

A single platform-agnostic orchestrator (`clearAllOfflineUserData`) executes on:

- Explicit logout (`useAdminLogoutMutation` / `AppShell.handleLogout`)
- Supabase `onAuthStateChange` receiving `SIGNED_OUT`
- Startup detection of a cached `user:<oldId>` namespace that does not match the current `session.user.id`

**Purge sequence:**

1. Cancel in-flight queries and call `queryClient.clear()`.
2. Delete all `wc:rq:v*:user:*` entries from `OfflineKeyValueStore` (IndexedDB on web; MMKV/SQLite partition on mobile).
3. Call `AssetCacheAdapter.clearDynamicAssetCaches()` to purge `supabase-member-avatars` (web Workbox cache / `expo-image` disk cache) so member photos do not linger on shared devices.
4. Clear user-specific `sessionStorage` / `localStorage` caches (preserving non-PII UI preferences such as `wc-theme`, and respecting the Event-Day Check-In pending-queue confirmation rule).
5. Clear app notification badge (`navigator.clearAppBadge()` on web; `Notifications.setBadgeCountAsync(0)` on mobile) and post `CLEAR_NOTIFICATIONS` to the Service Worker.

### 8.3 Sensitive Data Guardrails

- **No SW HTTP caching for API/DB traffic:** Prevents opaque browser caches from serving User A's REST/RPC payloads after logout.
- **Short PII TTLs:** Admin routes carrying other members' contact numbers, emails, recruitment profiles, or form answers expire from disk after 2–4 hours.
- **No sensitive tokens on disk cache:** One-time approval review links (`/approvals/review/:token`), connected-app broker inspection payloads (`/connect/:appSlug`), and Turnstile tokens are Tier 4 (`never_persist`).
- **iOS Safari 7-Day Eviction Awareness:** Safari evicts script-writable storage (IndexedDB, Cache Storage) for PWAs not opened in 7 days (unless installed to Home Screen in newer iOS versions, where behavior is improved but still subject to OS storage pressure). All hydration paths must treat missing/evicted caches gracefully as a cold cache, never an error.

---

## 9. Route & Feature Offline Matrix (Web PWA & Mobile)

Legend: **Read-Only (Prefetched)** = proactively warmed when online + viewable offline; **Read-Only (On-Visit)** = viewable offline if previously visited within TTL; **Exception (Queued)** = existing check-in queue preserved; **Online-Only** = requires active network, shows clear offline notice.

| Route / Domain                                                                                                                                           | Persona           | Offline Behavior                                             | Write Controls Offline                                                    | Mobile Parity Notes (`apps/mobile`)                            |
| :------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------- | :----------------------------------------------------------- | :------------------------------------------------------------------------ | :------------------------------------------------------------- |
| Hub (`/`)                                                                                                                                                | Public / Member   | **Read-Only (Prefetched)**                                   | N/A (read view)                                                           | Phase 3 MVP — identical warmup bundle                          |
| Privacy & Terms (`/privacy`, `/terms`)                                                                                                                   | Public            | **Read-Only (Precached)**                                    | N/A                                                                       | Bundled or cached static content                               |
| Event Details & Registration (`/events/:slug/register`, `/register-public`, `/countdown`)                                                                | Public / Member   | **Read-Only (On-Visit)** — view event info, schedule, fields | Submit, Member Lookup (if uncached), & Turnstile disabled                 | Phase 3 MVP — native view-only banner offline                  |
| Public & Member Forms (`/forms/:slug/submit`)                                                                                                            | Public / Member   | **Read-Only (On-Visit)** — view form details & fields        | Submit & Turnstile disabled                                               | Phase 3 MVP — native view-only banner offline                  |
| Member Profile, Event History, Commitments & Service Attendance (`/profile`)                                                                             | Member            | **Read-Only (Prefetched)**                                   | Edit / File Long Leave / Upload Avatar disabled                           | Phase 3–4 — shares `resolveMetadataForDate` + warmup           |
| My Approvals & Excuse / Long Leave Requests (`/approvals`, `/excuse-request`, `/long-leave-request`)                                                     | Member / SLOD     | **Read-Only (Prefetched for own / On-Visit for assigned)**   | File Request, Approve, Decline disabled                                   | Phase 4 — role-gated cached view                               |
| Notifications Center (Header Drawer)                                                                                                                     | Signed-in         | **Read-Only (Prefetched)**                                   | Mark-as-read, Delete, Push toggle disabled                                | Phase 4 — native list + badge preserved                        |
| Applicant Recruitment Portal (`/recruitment`)                                                                                                            | Applicant         | **Read-Only (Prefetched if applicant)**                      | N/A (status portal)                                                       | Phase 4 — sign-in email matched cache                          |
| Event-Day Check-In & Attendance Data (`/admin/events/:id/attendance/check-in`, `/data`)                                                                  | Staff / Kiosk     | **Exception (Queued)** — existing IndexedDB snapshot + queue | **Check-in writes enabled via existing queue**; bulk upload disabled      | Optional Phase 5 Kiosk (web-first until approved)              |
| Admin Read Views (`/admin/events`, `/admin/forms`, `/admin/hub-calendar`, `/admin/members`, `/admin/services`, `/admin/approvals`, `/admin/recruitment`) | Admin / Reviewer  | **Read-Only (On-Visit, 2–4h PII TTL)**                       | All Create/Edit/Delete/Publish/Broadcast/Delegate/Export actions disabled | Admin console stays web-first (`native-mobile-strategy.md` §6) |
| Login & OAuth (`/login`)                                                                                                                                 | All               | **Online-Only**                                              | Sign-in disabled with offline message                                     | Same on native (Google/Apple/Yahoo require network)            |
| Connected Apps Consent (`/connect/:appSlug`)                                                                                                             | Member            | **Online-Only** (Tier 4 never persist)                       | Authorize/Deny disabled                                                   | Web-first / requires live code issuance                        |
| One-Time Token Review (`/approvals/review/:token`)                                                                                                       | External Reviewer | **Online-Only** (Tier 4 never persist)                       | Approve/Decline disabled                                                  | Token validation requires live server                          |
| AI Chat, Bulk CSV Imports, Walk-In Kiosk Apply (`/admin/chat`, `/*/import`, `/recruitment/apply`), Settings & Roles (`/admin/settings/*`)                | Admin / Staff     | **Online-Only** (or read-only settings preview if visited)   | All streaming/upload/mutation controls disabled                           | Web-first                                                      |

---

## 10. Phased Implementation Roadmap

Each phase is independently shippable, verifiable via `npm run precommit`, and introduces zero risk to live production flows.

```mermaid
flowchart LR
    P1["Phase 1: Platform-Agnostic\nOffline Core"] --> P2["Phase 2: IndexedDB Persistence,\nAuth Grace & Purge"]
    P2 --> P3["Phase 3: SW Hardening,\nAsset Caching & Update Prompt"]
    P3 --> P4["Phase 4: Open Offline Routing\n& Read-Only Mutation Guards"]
    P4 --> P5["Phase 5: Hybrid Warmup\n& Real-Device QA"]
    P5 -. "when apps/mobile\nreaches Phase 2+" .-> P6["Phase 6: Expo Mobile\nAdapter Adoption"]
```

### Phase 1: Platform-Agnostic Offline Core (`src/lib/offline/`)

- **Deliverables:**
  - Create `src/lib/offline/` with adapter interfaces (`OfflineKeyValueStore`, `NetworkStatusAdapter`, `AssetCacheAdapter`), cache tier classification registry (`classifyQueryKey`), user-scoped namespace helpers, `OfflineMutationBlockedError`, and `clearAllOfflineUserData` orchestrator.
  - Add ESLint rule in `eslint.config.js` prohibiting browser globals/DOM imports and React Native imports inside `src/lib/offline/**` (extending the existing `src/lib/**` boundary rule).
  - Refactor `useOnlineStatus` to consume `NetworkStatusAdapter` (with browser adapter as default on web) and wire TanStack Query's `onlineManager`.
- **Exit Criteria:** 100% unit-test coverage of policy/classification/TTL/namespace rules in Vitest; zero DOM imports in `src/lib/offline/**`.

### Phase 2: IndexedDB Persistence, Offline Auth/RBAC Grace & Logout Purge

- **Deliverables:**
  - Add `@tanstack/react-query-persist-client` (lightweight official TanStack package) and implement the web IndexedDB `OfflineKeyValueStore` (`src/lib/infrastructure/offline/indexedDbStore.ts`, separate DB `wc-offline-query-cache`).
  - Integrate user-scoped persistence into `AppProviders.tsx` with `networkMode: 'offlineFirst'` for queries, per-query `shouldDehydrateQuery` allowlist, infinite-query page cap, `OFFLINE_CACHE_SCHEMA_VERSION` buster, and per-entry hydration TTL enforcement.
  - Wire `supabase.auth.stopAutoRefresh()` / `startAutoRefresh()` to network status transitions.
  - Update `RequireAdminAuth` to use persisted `ADMIN_AUTH_QUERY_KEY` (24h cap, fail-closed on mismatch/expiry) and remove the blanket attendance-only RBAC bypass.
  - Hook `clearAllOfflineUserData()` into logout and `SIGNED_OUT` / user-mismatch events, plus add a logout guard when Event-Day Check-In has unsynced items.
- **Exit Criteria:** Reloading the app offline preserves Hub, Profile, and authorized Admin views for the signed-in user; signing out leaves zero user-scoped entries in IndexedDB.

### Phase 3: Service Worker Hardening, Runtime Asset Caching & Controlled Updates

- **Deliverables:**
  - Update `vite.config.ts` `VitePWA` configuration:
    - Switch `registerType: 'prompt'` (remove automatic `skipWaiting: true`).
    - Expand `navigateFallbackDenylist` (`/^\/sdk\//`, `/^\/api\//`, `/^\/\.well-known\//`).
    - Add Workbox `runtimeCaching` for Google Fonts (`fonts.googleapis.com`, `fonts.gstatic.com`), `event_covers`, and `member_avatars` (explicitly excluding Supabase REST/RPC/Auth/Realtime).
  - Enrich `public/manifest.webmanifest` (`id`, `scope`, `maskable` icon entry).
  - Implement `usePwaUpdateController` + `PWAUpdatePromptBanner` (using `NotificationPrompt` UI primitive) and replace `registerSW({ immediate: true })` in `src/main.tsx`.
  - Add chunk-load error detection and offline fallback inside `RouteErrorBoundary`.
  - Implement Web `AssetCacheAdapter` (`caches.delete('supabase-member-avatars')`) wired into `clearAllOfflineUserData()`.
- **Exit Criteria:** Offline cold start renders styles, fonts, avatars, and event covers cleanly; deploying a new build shows the controlled update prompt without mid-session chunk errors; zero Supabase JSON responses appear in Cache Storage.

### Phase 4: Open Offline Routing, Global Banner & Read-Only Mutation Guards

- **Deliverables:**
  - Replace the restrictive `OfflineNavigationGuard` in `src/app/router.tsx` so all routes are navigable offline.
  - Build `OfflineStatusBanner` (mounted in `AppShell.tsx`), `OfflineUnavailableState` (shared empty state for uncached views), and `useOfflineMutationGuard` (with `allowOfflineException` for Event-Day Check-In).
  - Apply `useOfflineMutationGuard` across write surfaces in priority order:
    1. Public & Member flows (Event Registration, Public Registration, Forms, Excuse/Long Leave, Profile actions, Notifications actions, Login)
    2. SLOD / Reviewer flows (Approvals review, Recruitment review)
    3. Admin flows (Events, Forms, Members, Services, Hub Calendar, Notifications broadcast, Settings/Roles, AI Chat)
  - Add defensive `QueryClient` mutation-level guard rejecting non-exempt mutations offline with `OfflineMutationBlockedError`.
  - Pause/quiet Realtime subscriptions (`useNotificationsQuery`, attendance realtime hooks) while offline and re-invalidate on reconnect.
- **Exit Criteria:** Every non-exempt write CTA is visibly disabled offline with accessible guidance; visiting an uncached route offline renders `OfflineUnavailableState`; existing Event-Day Check-In offline queue tests continue to pass untouched.

### Phase 5: Hybrid Background Prefetch & Real-Device Verification

- **Deliverables:**
  - Implement `useOfflineWarmup` (network-aware `saveData`/2G throttling, idle scheduling, 30-minute cooldown) prefetching the Tier 1 Hub bundle and Tier 2 signed-in member essentials.
  - Run automated Playwright offline E2E test suite (`context.setOffline(true)`).
  - Execute real-device QA pass across iOS Safari (installed Home Screen PWA), Android Chrome (installed PWA), and Desktop Chrome/Safari, plus Lighthouse PWA & offline audit.
- **Exit Criteria:** Cold-launched installed PWA shows Hub, Profile, Commitments, and recent Notifications offline even when the user hasn't opened those sub-tabs in the current session.

### Phase 6: Expo Native Mobile Adoption (`apps/mobile`)

- **Deliverables (aligned with `native-mobile-strategy.md` Phases 2–4):**
  - Extract `src/lib/offline/` into `@welcomehub/offline` (or alongside `@welcomehub/platform` and `@welcomehub/query`) once workspace sharing is enabled.
  - Implement Expo adapters in `apps/mobile/src/platform/offline/`:
    - Encrypted MMKV (or `expo-sqlite`) `OfflineKeyValueStore`
    - `@react-native-community/netinfo` `NetworkStatusAdapter` wired to `onlineManager`
    - `AppState` wired to `focusManager` & Supabase auto-refresh
    - `expo-image` disk cache & `AssetCacheAdapter`
  - Mount native `OfflineStatusBanner`, `OfflineUnavailableState`, and reuse `useOfflineMutationGuard` and `useOfflineWarmup` across mobile screens.
- **Exit Criteria:** iOS and Android apps share identical offline read-only behavior, PII TTLs, warmup scope, and logout purge guarantees with the web PWA.

---

## 11. Testing, Verification & Rollout Checklist

### Automated Testing

| Layer                   | Tooling                                              | Key Test Scenarios                                                                                                                                                                                                                                                                                                                                                                                                                             |
| :---------------------- | :--------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Offline Core Policy** | Vitest (`src/lib/offline/__tests__/`)                | `classifyQueryKey` tier mapping (all Tier 1–4 keys), TTL expiry checks, infinite-query page truncation, user namespace switching, `clearAllOfflineUserData` ordering, `OfflineMutationBlockedError` enforcement, check-in exemption flag.                                                                                                                                                                                                      |
| **Web Infrastructure**  | Vitest (`src/lib/infrastructure/offline/__tests__/`) | IndexedDB read/write/clearNamespace, `QuotaExceededError` graceful degradation, `usePwaUpdateController` state transitions, `useOnlineStatus` + `onlineManager` sync.                                                                                                                                                                                                                                                                          |
| **Auth & Routing**      | Vitest (`src/app/__tests__/router.test.tsx`)         | Offline navigation allowed for all routes; `RequireAdminAuth` allows valid cached admin session, fails closed on missing/expired cache or mismatched user ID; `RouteErrorBoundary` handles offline chunk failure vs. online reload.                                                                                                                                                                                                            |
| **E2E Offline Flows**   | Playwright (`context.setOffline(true)`)              | 1) Load Hub online → go offline → reload → Hub & event covers render; 2) Sign in as member → warmup → go offline → reload → `/profile` & commitments render, submit/edit buttons disabled; 3) Navigate to uncached event detail offline → `OfflineUnavailableState`; 4) Sign out → IndexedDB & avatar cache empty; 5) Event-Day Check-In offline queue still enqueues & drains on reconnect; 6) New SW build triggers `PWAUpdatePromptBanner`. |

### Real-Device Verification Matrix

| Device / Runtime                            | Must Verify                                                                                                                                                                                                  |
| :------------------------------------------ | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **iOS Safari (Home Screen Standalone PWA)** | Cold launch in Airplane Mode; theme-color & dark mode flash prevention; Web Push still registers (`push-worker.js`); controlled update prompt reloads cleanly; graceful behavior if Safari evicts IndexedDB. |
| **Android Chrome (Installed PWA)**          | Install prompt + maskable icon; cold launch offline; cached avatars/covers; reconnect toast & live refetch; logout wipe verified in DevTools Application tab.                                                |
| **Desktop Chrome / Edge / Safari**          | Multi-tab behavior when SW update prompt is clicked; private/incognito fallback when IndexedDB is restricted; admin read-only view with 2–4h PII expiry.                                                     |
| **Expo iOS & Android (Phase 6)**            | Airplane Mode cold launch; `NetInfo` transition online/offline; `AppState` background → foreground refresh; sign-out clears MMKV + `expo-image` disk cache.                                                  |

---

## 12. Risks, Trade-offs & Mitigations

| Risk                                                               | Likelihood | Impact | Mitigation                                                                                                                                                                                  |
| :----------------------------------------------------------------- | :--------: | :----: | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Stale UI shown briefly after offline period**                    |    High    |  Low   | Show `OfflineStatusBanner` + subtle "Saved X ago" indicator while offline; immediately invalidate active queries on reconnect via `onlineManager`.                                          |
| **iOS Safari evicts PWA storage after 7 days unused**              |   Medium   | Medium | Treat cache misses as normal cold start (`OfflineUnavailableState`); never assume persisted cache is guaranteed to exist.                                                                   |
| **Mid-session lazy chunk 404 after Vercel deploy**                 |   Medium   |  High  | Controlled SW updates (`registerType: 'prompt'`) keep active tabs on their matching precached bundle until user refreshes; `RouteErrorBoundary` handles fallback gracefully.                |
| **Supabase `autoRefreshToken` loops or logs user out offline**     |   Medium   |  High  | Pause `stopAutoRefresh()` when offline and resume on reconnect; never clear cached session on pure network failure.                                                                         |
| **Cross-user PII leak on shared browser/tablet**                   |    Low     |  High  | Strict `user:<id>` IndexedDB namespaces; no SW HTTP caching of Supabase JSON/RPC; deterministic `clearAllOfflineUserData()` on logout and user-ID mismatch; 2–4h TTL on admin PII.          |
| **Accidental loss of unsynced Event-Day Check-In items on logout** |    Low     |  High  | Separate IndexedDB database (`wc-event-registration-offline`) + explicit confirmation modal before logout if check-in queue `pendingCount > 0`.                                             |
| **IndexedDB blocked in private browsing or full disk**             |    Low     | Medium | Catch storage errors in `IndexedDBStore` and silently fall back to standard in-memory React Query without breaking online UX.                                                               |
| **Push notification worker regression (`push-worker.js`)**         |    Low     |  High  | Keep `importScripts: ['/push-worker.js']` intact in Workbox config and verify Web Push delivery + `CLEAR_NOTIFICATIONS` after switching to `registerType: 'prompt'`.                        |
| **Bundle / storage bloat from large paginated admin queries**      |   Medium   | Medium | Allowlist-only dehydration, cap persisted infinite-query pages to 2, exclude search/export queries from persistence, and keep background prefetch restricted to Tier 1 + Tier 2 essentials. |
