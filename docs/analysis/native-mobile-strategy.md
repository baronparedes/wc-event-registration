# Native Mobile Strategy (Android & iOS)

> **Status:** Strategy Blueprint (no active implementation)
> **Chosen Approach:** React Native + Expo, with shared TypeScript logic packages extracted from the existing web app
> **Scope:** Members, volunteers, admin/staff tools, and kiosk mode on tablets
> **Related Docs:** [`tech-debt-analysis.md`](./tech-debt-analysis.md), [`push-notification-scalability-roadmap.md`](./push-notification-scalability-roadmap.md), [`supabase-exit-migration-plan.md`](./supabase-exit-migration-plan.md), [`DESIGN.md`](../../DESIGN.md), [`rbac-architecture.md`](../guides/rbac-architecture.md)

---

## 1. Executive Summary

Welcome Hub is a React 19 + Vite single-page app on Vercel, backed by Supabase (Postgres + RLS, Auth, Realtime, Storage, and 65+ Deno Edge Functions). It already ships as an installable PWA (`public/manifest.webmanifest`, `vite-plugin-pwa`, `public/push-worker.js`) with Web Push via VAPID.

We want native Android and iOS apps for four reasons:

1. **Being in the stores:** members can find and install the app from Google Play and the App Store.
2. **Reliable push notifications:** on iOS, Web Push only works for PWAs added to the home screen (iOS 16.4+), and delivery and badge behavior are inconsistent. Native APNs/FCM fixes this.
3. **Device features:** NFC/RFID, camera QR/barcode scanning, biometric unlock, secure storage, offline queues, and managed kiosk lockdown.
4. **Native look, feel, and speed:** native navigation, gestures, haptics, and list virtualization.

### Recommendation

Build **one Expo (React Native) app** in a **monorepo** alongside the existing web app. Pull the platform-neutral code (domain types, Zod schemas, API functions, query keys, pure calculators, and most React Query hooks) out of `src/lib` and `src/hooks` into **shared workspace packages** that both apps use. The backend (Supabase, RLS, Edge Functions) stays the single source of truth, extended only where native clients need something different (device push tokens, deep links, client versioning, attestation in place of captcha).

The web app stays the primary admin console. The native app ships in phases: **Member MVP, then Staff/Admin Mobile, then Kiosk Tablet**. All of this is preceded by a **web-side readiness phase** that pays down coupling to browser APIs without changing what users see.

### Why this codebase is a good fit

The architecture rules in `AGENTS.md` have already done much of the work:

- **Clean data boundary:** All Supabase access lives in `src/lib/domain/<feature>/api.ts` (~21.6k LOC across `src/lib`). Hooks call those functions and do not import `supabase` directly, except for `auth` and `storage`.
- **Transport-agnostic Edge calls:** Every Edge Function call goes through `createEdgeFunctionCaller` and its siblings in [`supabase.ts`](../../src/lib/infrastructure/supabase.ts), which use plain `fetch()`. This runs unchanged in React Native.
- **Backend-driven RBAC:** Permissions come from `get_my_admin_auth_context`, so a native client gets exactly the same `can(permission)` behavior with no duplicated role logic.
- **Zod + React Hook Form + React Query** all run in React Native unchanged.

---

## 2. Goals & Non-Goals

### Goals

| #   | Goal                    | Success Measure                                                                                        |
| :-- | :---------------------- | :----------------------------------------------------------------------------------------------------- |
| G1  | Store presence          | App approved and live on Google Play and the App Store under the organization's developer accounts     |
| G2  | Reliable push           | ≥ 95% delivery success to active devices; correct app icon badge counts on iOS and Android             |
| G3  | Device capabilities     | Camera QR/barcode check-in, RFID/NFC scanning, biometric unlock, and offline-tolerant kiosk attendance |
| G4  | Native UX & performance | Cold start < 2.5s on mid-range Android; 60fps scrolling on long attendee/member lists                  |
| G5  | Shared logic, no fork   | ≥ 70% of domain/data code (types, schemas, API functions, query hooks) shared between web and native   |
| G6  | Full audience coverage  | Members, volunteers, staff/admin (prioritized subset), and kiosk tablets                               |

### Non-Goals (for this strategy)

- Replacing the web app. The web stays the canonical admin console and the public registration/OG-share surface.
- Rewriting the backend or leaving Supabase. This strategy stays compatible with [`supabase-exit-migration-plan.md`](./supabase-exit-migration-plan.md).
- Sharing UI components between web and native at the start (see §5.4 for why).
- Porting every heavy admin authoring workflow (bulk CSV imports, attendance migrations, email template editing, AI blueprint generation) to native in the first releases.

---

## 3. Options Considered

| Criterion                      | PWA only               | Capacitor wrapper            | **React Native + Expo (chosen)**   | Fully native (Kotlin/Swift) |
| :----------------------------- | :--------------------- | :--------------------------- | :--------------------------------- | :-------------------------- |
| Store presence                 | ❌ (Play via TWA only) | ✅                           | ✅                                 | ✅                          |
| iOS push reliability           | ⚠️ Home-screen only    | ✅ via plugin                | ✅ `expo-notifications` (APNs/FCM) | ✅                          |
| Native look/feel & performance | ❌                     | ⚠️ Still a WebView           | ✅ Native views                    | ✅                          |
| Kiosk/NFC/camera/biometrics    | ⚠️ Limited             | ✅ via plugins               | ✅ Expo modules + config plugins   | ✅                          |
| Code reuse with current web    | 100%                   | ~95% (same UI)               | ~70% logic, 0% UI at start         | ~0%                         |
| Team skills (TypeScript/React) | ✅                     | ✅                           | ✅                                 | ❌ Two new stacks           |
| App Store guideline 4.2 risk   | n/a                    | ⚠️ "Repackaged website" risk | ✅ Low                             | ✅ Low                      |
| Long-term maintenance          | Low                    | Low–Medium                   | Medium                             | High (3 codebases)          |

**Decision:** React Native + Expo. It meets all four goals while keeping one language (TypeScript), one data layer, and one set of mental models (React, RHF, Zod, React Query). Capacitor would be faster to ship, but it doesn't deliver native look and performance and carries App Store 4.2 rejection risk. Fully native would triple maintenance cost.

---

## 4. Current-State Readiness Assessment

Measured on `main` at commit `c9006e6`. Counts exclude `__tests__`.

### 4.1 Codebase size

| Area                         | Size                                          |
| :--------------------------- | :-------------------------------------------- |
| `src/**/*.tsx`               | 501 files                                     |
| `src/**/*.ts`                | 507 files                                     |
| `src/lib` (domain + infra)   | ~21.6k LOC across 22 domain modules           |
| `src/hooks` (domain + utils) | ~10.7k LOC                                    |
| `src/components/ui`          | 63 shared primitives (web-only, Tailwind DOM) |
| Routes (`routes.ts`)         | 67 route paths                                |
| Edge Functions               | 65+ handlers sharing `useEdgeHook`            |

### 4.2 Coupling to browser APIs (what blocks sharing)

| API / Dependency                      |   Files in `src` | In `src/lib` | In `src/hooks` | Native Replacement                                               |
| :------------------------------------ | ---------------: | -----------: | -------------: | :--------------------------------------------------------------- |
| `window.*`                            |               48 |            2 |             14 | Platform adapter / RN APIs (`Dimensions`, `Linking`, `AppState`) |
| `document.*`                          |               48 |            4 |              6 | Not applicable on native; keep in web-only code                  |
| `navigator.*`                         |               20 |            4 |              4 | `expo-sharing`, `expo-clipboard`, `expo-device`, `NetInfo`       |
| `localStorage` / `sessionStorage`     |            8 / 3 |        1 / 0 |          3 / 1 | `StorageAdapter` (MMKV / AsyncStorage / `expo-secure-store`)     |
| `'keydown'` listeners (RFID, hotkeys) |               12 |            0 |              3 | Hidden `TextInput` capture / Android key events (§8.3)           |
| `URL.createObjectURL` (CSV/file DL)   |               22 |            1 |              0 | `expo-file-system` + `expo-sharing`                              |
| `matchMedia` (theme/viewport)         |                8 |            0 |              3 | `useColorScheme`, `useWindowDimensions`                          |
| `react-router-dom`                    |               90 |            0 |              0 | Expo Router (file-based, typed routes)                           |
| `html-to-image` (`ImageCanvas`)       | 1 (13 consumers) |            1 |              0 | `react-native-view-shot` + `expo-sharing`                        |
| `react-webcam` / `getUserMedia`       |                3 |            0 |              0 | `expo-camera` (with built-in barcode scanning)                   |
| `recharts`                            |                6 |            0 |              0 | `victory-native` or `react-native-gifted-charts`                 |
| `framer-motion`                       |                3 |            0 |              0 | `react-native-reanimated` / `moti`                               |
| Turnstile captcha                     |                4 |            2 |              0 | App attestation (App Attest / Play Integrity), §7.4              |
| Web Push (`PushManager`, VAPID)       |                1 |            0 |              1 | `expo-notifications` device tokens, §7.1                         |
| `import.meta.env`                     |                2 |            0 |              0 | `EXPO_PUBLIC_*` via a shared `env` contract                      |

**Takeaway:** `src/lib/domain` is almost entirely portable. The browser coupling sits in `src/lib/infrastructure` (share-image, clipboard, files, `imageUtils`, `messagingUtils`, `attendanceDataSnapshot`) and in about 14 hooks. Both can be isolated behind adapters.

### 4.3 Layering violations to fix first

Seven `src/lib` files import from `src/hooks` or `src/pages`. That reverses the dependency direction and would stop `src/lib` from being extracted as a package:

| File                                                                        | Imports from                                       |
| :-------------------------------------------------------------------------- | :------------------------------------------------- |
| [`recruitment/csv.ts`](../../src/lib/domain/recruitment/csv.ts)             | `@/pages/recruitment/apply/utils` (`calculateAge`) |
| [`hub-calendar/api.ts`](../../src/lib/domain/hub-calendar/api.ts)           | `@/hooks/domain/members` (`TimeSlot`)              |
| [`hub-calendar/calendar.ts`](../../src/lib/domain/hub-calendar/calendar.ts) | `@/hooks/domain/members` (schedule types)          |
| [`hub-calendar/types.ts`](../../src/lib/domain/hub-calendar/types.ts)       | `@/hooks/domain/members` (schedule types)          |
| [`hub-calendar/standIn.ts`](../../src/lib/domain/hub-calendar/standIn.ts)   | `@/hooks/domain/members` (schedule types)          |
| [`hub-calendar/export.ts`](../../src/lib/domain/hub-calendar/export.ts)     | `@/hooks/domain/members` (schedule types)          |
| [`chat/user-tokenizer.ts`](../../src/lib/domain/chat/user-tokenizer.ts)     | `@/hooks/domain/chat/...` (`ResolvedToken`)        |

**Fix:** move these types into `src/lib/domain/members/types.ts` and `src/lib/domain/chat/types.ts`, and move `calculateAge` into `src/lib/domain/recruitment/`. Then add an ESLint `import-x/no-restricted-paths` rule so `src/lib/**` can never import from `src/hooks|pages|components`.

### 4.4 Authentication surface

| Flow                         | Current Implementation                                                                                                                                                | Native Impact                                                             |
| :--------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------ |
| Google OAuth (members)       | `supabase.auth.signInWithOAuth` with `redirectTo = window.location.origin + path` ([`useGoogleLoginMutation`](../../src/hooks/domain/auth/useGoogleLoginMutation.ts)) | Switch to native Google Sign-In, then `signInWithIdToken`                 |
| Yahoo OAuth (`custom:yahoo`) | `signInWithOAuth` redirect ([`useYahooLoginMutation`](../../src/hooks/domain/auth/useYahooLoginMutation.ts))                                                          | In-app browser (`expo-web-browser`) + PKCE + custom-scheme redirect       |
| Admin email/password         | `signInWithPassword`                                                                                                                                                  | Works as is                                                               |
| Session persistence          | supabase-js default (`localStorage`)                                                                                                                                  | Inject secure storage adapter (§5.3)                                      |
| Sign in with Apple           | Not implemented                                                                                                                                                       | **Required** by App Store Guideline 4.8 when third-party login is offered |

### 4.5 Real-time, files & sharing

- **Realtime (4 hooks):** `useNotificationsQuery`, `useServiceAttendanceRealtime`, `useAttendanceSlotRecordRealtime`, `useAttendanceCheckInRealtime`. supabase-js Realtime works in React Native. Channels need to pause and resume on `AppState` changes.
- **Streaming Edge calls:** `createEdgeFunctionStreamCaller` / `createEdgeFunctionNdjsonStreamCaller` (AI chat) depend on `ReadableStream`. RN's `fetch` needs `expo/fetch` (streaming support) or a polyfill. Verify this early (spike in Phase 2).
- **Share as image:** `ImageCanvas` has 13 consumers and wraps `html-to-image`. Native needs a parallel `ImageCanvas` built on `react-native-view-shot`, keeping the same compound API (`Provider`, `Actions`, `CancelButton`).
- **Outreach links** (Viber/SMS/Email in [`messagingUtils.ts`](../../src/lib/infrastructure/messagingUtils.ts)): map to `Linking.openURL`. iOS needs the schemes declared in `LSApplicationQueriesSchemes`.

---

## 5. Target Architecture

### 5.1 Monorepo layout

Move to **npm workspaces** (the repo already pins `npm@10.9.2`). Keep the web app's behavior identical while doing it.

```text
wc-event-registration/
├── apps/
│   ├── web/                    # current Vite app (moved from repo root src/, index.html, vite.config.ts)
│   └── mobile/                 # Expo app (Expo Router, NativeWind, EAS config)
├── packages/
│   ├── core/                   # @welcomehub/core – pure TS: domain types, Zod schemas, calculators,
│   │                           #   constants (legal, timing, validation, pagination, queryKeys)
│   ├── api/                    # @welcomehub/api – Supabase client factory, createEdgeFunctionCaller*,
│   │                           #   domain api.ts functions (from src/lib/domain/*/api.ts)
│   ├── query/                  # @welcomehub/query – platform-neutral React Query hooks (from src/hooks/domain)
│   ├── platform/               # @welcomehub/platform – adapter interfaces (storage, share, files, push, links)
│   ├── design-tokens/          # @welcomehub/design-tokens – DESIGN.md tokens → Tailwind (web) + NativeWind (native)
│   └── config/                 # shared tsconfig, eslint, prettier presets
├── supabase/                   # unchanged (migrations, Edge Functions, tests)
├── api/                        # unchanged (Vercel OG function)
└── docs/
```

> [!NOTE]
> Vercel must point at `apps/web` (Root Directory setting). `vercel.json`, `api/og`, and the CSP move with it or stay at the root, depending on the Vercel project configuration. Validate this in a preview deployment before merging the move.

### 5.2 Dependency graph

```mermaid
flowchart TD
    Web["apps/web (Vite, React DOM, Tailwind)"]
    Mobile["apps/mobile (Expo, React Native, NativeWind)"]
    Query["@welcomehub/query (React Query hooks)"]
    Api["@welcomehub/api (domain api.ts, edge callers)"]
    Core["@welcomehub/core (types, Zod, calculators)"]
    Platform["@welcomehub/platform (adapter interfaces)"]
    Tokens["@welcomehub/design-tokens"]
    Supabase["Supabase (Postgres + RLS, Auth, Realtime, Storage, Edge Functions)"]

    Web --> Query
    Mobile --> Query
    Web --> Tokens
    Mobile --> Tokens
    Query --> Api
    Query --> Platform
    Api --> Core
    Api --> Platform
    Api --> Supabase
    Web -. "implements" .-> Platform
    Mobile -. "implements" .-> Platform
```

**Rules:**

- `core` has no runtime dependencies beyond `zod`. No React, no DOM, no Supabase.
- `api` depends on `core` and `@supabase/supabase-js` only. The client is built by a factory that takes injected storage and env.
- `query` depends on `api`, `core`, `platform`, and `@tanstack/react-query`. No DOM and no RN imports.
- Apps implement `platform` adapters and supply them through a `PlatformProvider`.

### 5.3 Platform adapter contract

Introduce this before any mobile code exists (Phase 0), so web hooks migrate to it first:

```ts
// packages/platform/src/types.ts (illustrative)
export interface KeyValueStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export interface PlatformServices {
  platform: 'web' | 'ios' | 'android';
  storage: KeyValueStorage; // non-sensitive cache (attendance snapshot, UI prefs)
  secureStorage: KeyValueStorage; // Supabase session, kiosk credentials
  openUrl(url: string): Promise<void>; // mailto:, sms:, viber://, external links
  shareFiles(files: SharedFile[], text?: string): Promise<ShareResult>;
  saveTextFile(filename: string, contents: string, mimeType: string): Promise<void>; // CSV exports
  copyText(text: string): Promise<void>;
  push: PushRegistrar; // web: VAPID subscription; native: Expo/FCM/APNs token
  appVersion: string;
}
```

| Adapter         | Web Implementation                     | Native Implementation                                   |
| :-------------- | :------------------------------------- | :------------------------------------------------------ |
| `storage`       | `localStorage` wrapper                 | `react-native-mmkv` (or AsyncStorage)                   |
| `secureStorage` | `localStorage` (status quo)            | `expo-secure-store` + encrypted MMKV for large sessions |
| `openUrl`       | `window.open` / `location.href`        | `Linking.openURL`                                       |
| `shareFiles`    | Existing `share-image/share.ts`        | `expo-sharing`                                          |
| `saveTextFile`  | Blob + `createObjectURL` download      | `expo-file-system` write + share sheet                  |
| `push`          | Existing `usePushSubscription` (VAPID) | `expo-notifications` `getDevicePushTokenAsync`          |

> [!IMPORTANT]
> Supabase sessions can be larger than the ~2KB per-item limit of `expo-secure-store` on some platforms. Use the documented "large secure store" pattern: encrypt the session with an AES key held in SecureStore, and keep the ciphertext in MMKV/AsyncStorage.

### 5.4 UI strategy: shared tokens, separate components

The 63 primitives in `src/components/ui` are DOM + Tailwind. They can't run in React Native as is, and `react-native-web` would mean rewriting the web UI. So the plan is:

1. **Share design tokens, not components.** Export the Light & Cool Slate Dark palette, radii, typography scale, and shadows from [`DESIGN.md`](../../DESIGN.md) / `tailwind.config.js` into `@welcomehub/design-tokens`. Generate the web Tailwind theme and the NativeWind theme from that one source.
2. **Build a native primitive kit with the same names and props** (`Button`, `Badge`, `Avatar`, `Dialog` → bottom sheet, `Tabs`, `ButtonGroup`, `FormInputField`, `FormSelectField`, `SearchInputField`, `MobileCard*`, `AlertBanner`, `FormErrorSummary`). Use NativeWind so semantic class names (`bg-surface`, `text-muted`, `border-border`) carry over to native.
3. **Mirror existing domain terminology exactly** (AGENTS.md rule "Never Invent UI Text or Labels"). Move option lists and labels (audience options, registration modes, tier names) into `@welcomehub/core` so both apps render identical copy.
4. **Native-first patterns** where they serve users better: bottom sheets instead of centered dialogs, a native tab bar, pull-to-refresh, swipe actions on notification rows, and haptics on check-in success.
5. Native admin lists use `FlashList` in place of `ListTable`/`MobileCard`. The mobile app is a mobile viewport by definition, so the `MobileCard` design language is the baseline.

### 5.5 Mobile tech stack

| Concern           | Choice                                                                                                                     |
| :---------------- | :------------------------------------------------------------------------------------------------------------------------- |
| Framework         | Expo (current SDK), React Native New Architecture, **development builds** + Continuous Native Generation (`expo prebuild`) |
| Navigation        | Expo Router (typed, file-based; maps cleanly onto `ROUTE_PATHS`)                                                           |
| Styling           | NativeWind + `@welcomehub/design-tokens`; `useColorScheme` for `light` / `dark` / `system`                                 |
| Forms             | React Hook Form + Zod (shared schemas from `core`)                                                                         |
| Data              | React Query (shared hooks from `query`) + `focusManager`/`onlineManager` bound to `AppState`/NetInfo                       |
| Backend client    | `@supabase/supabase-js` with injected secure storage, `detectSessionInUrl: false`                                          |
| Auth              | `@react-native-google-signin/google-signin`, `expo-apple-authentication`, `expo-web-browser` (Yahoo PKCE)                  |
| Push              | `expo-notifications` (APNs + FCM), badge sync via `setBadgeCountAsync`                                                     |
| Camera / scanning | `expo-camera` (QR/barcode)                                                                                                 |
| NFC               | `react-native-nfc-manager` (only if tags are 13.56 MHz NFC; see §8.3)                                                      |
| Biometrics        | `expo-local-authentication` (unlock gate over a persisted session)                                                         |
| Lists             | `@shopify/flash-list`                                                                                                      |
| Charts            | `victory-native` (Skia) or `react-native-gifted-charts`                                                                    |
| Animation         | `react-native-reanimated` (+ `moti` for declarative transitions)                                                           |
| Share as image    | `react-native-view-shot` + `expo-sharing`                                                                                  |
| Files / CSV       | `expo-file-system` + `expo-sharing`                                                                                        |
| Build / release   | EAS Build, EAS Submit, EAS Update (OTA for JS-only fixes)                                                                  |
| Observability     | Sentry (`@sentry/react-native`) + release health; product analytics TBD (Vercel Analytics is web-only)                     |
| Testing           | Vitest for shared packages; Jest + React Native Testing Library for the app; Maestro for E2E flows                         |

---

## 6. Feature Scope & Parity Matrix

Legend: **M** = Member MVP (Phase 3), **S** = Staff Mobile (Phase 4), **K** = Kiosk Tablet (Phase 5), **W** = stays web-only (linked out with "Open on web" where useful).

| Domain / Feature                                                  | Audience     | Phase | Native-specific notes                                                                                                            |
| :---------------------------------------------------------------- | :----------- | :---: | :------------------------------------------------------------------------------------------------------------------------------- |
| Hub (open events, published forms, past events)                   | Member       |   M   | `HubSection`, `PastEventList` reimplemented; icons via `lucide-react-native`                                                     |
| Event registration (auto-lookup, Step 1–3, dynamic fields)        | Member       |   M   | Keep the auto-lookup + explicit confirmation rules from AGENTS.md §5                                                             |
| Public forms & submissions (audience + duplicate policies)        | Member       |   M   | Shared dynamic-field schemas; native field renderers                                                                             |
| Profile (details, event history, service attendance, commitments) | Member       |   M   | `resolveMetadataForDate` shared from `core`                                                                                      |
| Long leave / excuse requests                                      | Member       |   M   | Sunday-only date picker; ≥ 4-week rule validated by shared Zod                                                                   |
| Notifications center (realtime, unread badge, mark read)          | All          |   M   | Native push + in-app list; icon badge sync                                                                                       |
| Recruitment progress portal (`/recruitment`)                      | Applicant    |   M   | Google sign-in with Step 1 email                                                                                                 |
| Share as image (`ImageCanvas`)                                    | All          |  M/S  | Native `ImageCanvas` on view-shot                                                                                                |
| Account deletion & data export request                            | All          |   M   | **Store-mandated** (§9)                                                                                                          |
| Unified approvals (`/admin/approvals`, My Approvals)              | Admin / SLOD |   S   | Push deep link → approval detail; approve/decline with biometrics                                                                |
| Event-day check-in (QR, search, realtime)                         | Staff        |   S   | `expo-camera` scanning, haptics, realtime channel                                                                                |
| Hub Calendar & staffing forecast (read)                           | Admin        |   S   | Rating rings, tiers, recommendations; outreach via `Linking`                                                                     |
| Walk-in volunteer recommendations + outreach                      | Admin        |   S   | Viber/SMS/Email deep links; multi-select bulk outreach                                                                           |
| Admin broadcasting (`/admin/notifications`)                       | Admin        |   S   | Keep the mandatory `BroadcastConfirmDialog` gate                                                                                 |
| Recruitment pipeline review (steps, scheduling, notes)            | Reviewer     |   S   | Read and act; heavy editing may stay web                                                                                         |
| Members directory (read, search, avatar)                          | Admin        |   S   | Infinite scroll via `useInfiniteQuery` + FlashList `onEndReached`                                                                |
| Kiosk walk-in recruitment application (`/recruitment/apply`)      | Kiosk        |   K   | Locked-down tablet, inactivity reset                                                                                             |
| Service attendance via RFID (`service_attendance`)                | Kiosk        |   K   | Hardware scanner capture; offline queue + `sync-kiosk-attendance`                                                                |
| Kiosk event registration / check-in                               | Kiosk        |   K   | Kiosk inactivity timeout behavior preserved                                                                                      |
| `/hello` carousel display                                         | Kiosk        |   K   | Landscape tablet, keep-awake (`expo-keep-awake`)                                                                                 |
| Event/form builders, field config, visibility rules               | Admin        |   W   | Complex authoring; desktop-first                                                                                                 |
| Bulk CSV imports, attendance migration, member import             | Admin        |   W   | File-heavy, desktop-first                                                                                                        |
| Email templates, app settings, role management                    | Super admin  |   W   | Low frequency, high risk                                                                                                         |
| AI chat & blueprint generation                                    | Admin        | W → S | Needs streaming `fetch` support verified first                                                                                   |
| CSV exports (attendance, registrations, schedules)                | Admin        |   S   | Write file + share sheet; keep naming conventions (`event-{eventId}-{type}-{timestamp}.csv`, `service-schedules-YYYY-MM-DD.csv`) |

---

## 7. Backend & Platform Changes

Every backend change must be **additive and backward compatible**. The web app and older native builds will run at the same time for months.

### 7.1 Push notifications: multi-provider device tokens

Today `public.user_push_subscriptions` stores Web Push only (`endpoint`, `auth_key`, `p256dh_key`), and [`_shared/push.ts`](../../supabase/functions/_shared/push.ts) sends via `web-push`.

**Proposed schema evolution** (new migration):

| Column                               | Type                                                                          | Notes                                                    |
| :----------------------------------- | :---------------------------------------------------------------------------- | :------------------------------------------------------- |
| `provider`                           | `text not null default 'webpush'` check in (`webpush`, `expo`, `fcm`, `apns`) | Delivery channel                                         |
| `platform`                           | `text not null default 'web'` check in (`web`, `ios`, `android`)              | Targeting, analytics                                     |
| `device_token`                       | `text null`                                                                   | Native token (unique per provider)                       |
| `device_id`                          | `text null`                                                                   | Stable install ID, so a reinstall replaces the old token |
| `app_version`                        | `text null`                                                                   | Supports minimum-version targeting                       |
| `last_seen_at`                       | `timestamptz`                                                                 | Prune stale devices                                      |
| `endpoint`, `auth_key`, `p256dh_key` | made nullable; check constraint requires them when `provider = 'webpush'`     | Preserves existing rows                                  |

**Delivery:**

- Add a provider dispatcher in `send-app-notification/services/pushService.ts` and `cron-process-push-reminders`, with `webpush` as the existing path and `expo` as the new one.
- **Start with the Expo Push Service** (one HTTP API for APNs + FCM, receipts, simple credentials via EAS). Keep the provider abstraction so a later swap to direct **FCM HTTP v1 + APNs** needs no client change.
- Extend the stale-token garbage collection already in Phase 1.2 of the [push roadmap](./push-notification-scalability-roadmap.md) to handle `DeviceNotRegistered` receipts.
- Payload contract: `{ title, body, url, unreadCount, notificationId, category }`. `url` stays a **web path** (e.g. `/admin/approvals?id=…`), and the native app resolves it with the same route map (§7.2). One payload serves both clients.
- Run native fan-out on the planned **Phase 2 `pgmq` queue** from the push roadmap rather than synchronous loops.
- Extend `manage-push-subscription` to accept `{ provider, platform, device_token, device_id, app_version }` alongside the existing web payload.
- Extend `get_broadcast_audience_stats` so the broadcast confirmation can show web vs. iOS vs. Android push reach.

### 7.2 Deep links: Universal Links & App Links

- Serve `/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json` from `public/.well-known/` on Vercel. **Add an exclusion before the SPA catch-all rewrite** in `vercel.json` (`"source": "/(.*)"` currently rewrites everything to `/index.html`) and serve AASA with `Content-Type: application/json`.
- Register a custom scheme (e.g. `welcomehub://`) for OAuth callbacks and dev builds.
- Keep **URL parity**: Expo Router paths mirror `ROUTE_PATHS` (`/events/[slug]/register`, `/forms/[slug]/submit`, `/approvals/review/...`, `/profile?tab=commitments`). Shared links, email links (`email-templates/*.html`), and push `url` values then open the app when it's installed and fall back to the web when it isn't.
- Paths with no native screen (category **W** in §6) open in an in-app browser (`expo-web-browser`) carrying the user's session, or show "Open on web".

### 7.3 Authentication

1. **Google (members):** native Google Sign-In returns an ID token, then `supabase.auth.signInWithIdToken({ provider: 'google', token })`. Register iOS and Android OAuth client IDs in Google Cloud and add them to Supabase's Google provider "Authorized Client IDs".
2. **Sign in with Apple:** add it to the Supabase Apple provider and use `expo-apple-authentication` + `signInWithIdToken`. Required on iOS because Google/Yahoo login is offered (Guideline 4.8).
   - **Identity matching risk:** members are matched to `public.users` by `lower(email) = lower(auth.jwt() ->> 'email')`. Apple's "Hide My Email" relay addresses won't match. **Mitigation:** after Apple sign-in, if no member matches, run an email-linking step (OTP to the member's registered email, or link to an existing Google identity via Supabase identity linking) before granting member features.
3. **Yahoo (`custom:yahoo`):** `signInWithOAuth({ skipBrowserRedirect: true, redirectTo: 'welcomehub://auth/callback' })`, open the URL in `expo-web-browser`, then `exchangeCodeForSession` (PKCE).
4. **Admin email/password:** unchanged. Add an optional biometric unlock gate over the stored session for privileged roles.
5. Add the native redirect URLs (`welcomehub://**`) to the Supabase Auth redirect allowlist.
6. Configure supabase-js for native: `detectSessionInUrl: false`, call `startAutoRefresh()`/`stopAutoRefresh()` on `AppState` changes.

### 7.4 Captcha → app attestation

Turnstile protects public submission endpoints (`isCaptchaProtectedFunction` in [`captcha.ts`](../../src/lib/infrastructure/captcha.ts)). In a native app:

- **Preferred:** use **Firebase App Check** (App Attest on iOS, Play Integrity on Android). Send the token as `X-App-Check`, and have the Edge middleware (`useEdgeHook`) accept _either_ a valid Turnstile token _or_ a valid App Check token for captcha-protected functions.
- **Fallback:** render the Turnstile widget inside a `react-native-webview` on those few public screens.
- Signed-in member flows should not need either, because session auth already identifies the caller.

### 7.5 Client identification, versioning & compatibility

- `createEdgeFunctionCaller` (and siblings) send `X-Client-Platform` (`web|ios|android`) and `X-Client-Version` headers. `useEdgeHook` logs them for diagnostics.
- Add `min_supported_app_version` (per platform) to `app_settings`. The native app checks it on launch and blocks with an "Update required" screen when it's below the minimum.
- **Edge Function contract rule:** never remove or rename request/response fields that a shipped native version uses. Add fields instead, and deprecate across at least two app releases. Version breaking changes as new functions (e.g. `submit-registration-v3`), following the existing `-v2` convention.
- **EAS Update policy:** OTA updates for JS-only fixes, scoped by `runtimeVersion` (fingerprint policy) so native-incompatible bundles are never delivered.

### 7.6 Other backend considerations

| Area                      | Change                                                                                                                   |
| :------------------------ | :----------------------------------------------------------------------------------------------------------------------- |
| RLS / RBAC                | None needed. Native uses the same JWT, policies, and `has_admin_permission()`                                            |
| Storage (avatars, covers) | Native uploads via `supabase.storage` with `expo-image-picker` + `expo-image-manipulator` (replaces `fileToJpegDataUrl`) |
| Realtime                  | Unchanged. Clients pause channels when backgrounded; native push covers background alerts                                |
| Kiosk sync                | Extend `sync-kiosk-attendance` with idempotency keys (client-generated UUIDs) for offline replay                         |
| Account deletion          | New `delete-my-account` Edge Function + admin audit entry (§9)                                                           |
| Email templates           | Any new emails (e.g. account deletion confirmation) follow the 4-part template contract in AGENTS.md §9                  |

---

## 8. Kiosk Mode on Tablets

### 8.1 Device lockdown

| Platform | Mechanism                                                                                                                                                                         | Recommendation                                     |
| :------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------- |
| Android  | **Lock Task Mode** (dedicated device) via Android Enterprise / Android Management API or an MDM (e.g. Intune, Scalefusion, Hexnode, Esper); screen pinning as a low-tech fallback | Fully managed devices enrolled via QR provisioning |
| iPad     | **Single App Mode / Autonomous Single App Mode** via Apple Business Manager + MDM; **Guided Access** as a manual fallback                                                         | Supervised iPads with MDM                          |

### 8.2 App variant strategy

Use a single codebase with **build variants** in `app.config.ts`:

- `welcomehub` (store app): members, volunteers, staff/admin. Distributed publicly.
- `welcomehub-kiosk` (kiosk variant): kiosk role only, keep-awake, landscape, inactivity reset, no account settings. Distributed privately via **Managed Google Play (private app)** and **Apple Business Manager custom app** / MDM.

A separate kiosk variant keeps store review simple, avoids exposing kiosk-only UI to the public, and lets MDM policies target a distinct bundle ID.

### 8.3 RFID & scanning hardware

The current RFID flow treats the reader as a **USB HID keyboard wedge** ([`useScanBuffer`](../../src/hooks/utils/useScanBuffer.ts), [`useRfidAutoFocus`](../../src/hooks/utils/useRfidAutoFocus.ts)). RFID tags map to `users.member_id`.

- **Keyboard-wedge readers (recommended, no new hardware):** these work on Android (USB-C/OTG) and iPad (USB-C) as hardware keyboards. Port `useScanBuffer` to a native `useHardwareScanner` built on a focused, hidden `TextInput` that gathers keystrokes until Enter. On Android, optionally add a key-event module for capture without focus.
- **Phone-based NFC:** only possible if tags are **13.56 MHz (NFC/ISO 14443/15693)**. Many church/office RFID cards are **125 kHz**, which phones _cannot_ read. **Action:** confirm the tag frequency before committing to phone NFC scanning.
- **QR fallback:** add a QR code to the member profile in the app (generated from `member_id` or a signed short-lived token), scannable by staff phones with `expo-camera`.

### 8.4 Offline tolerance

- Queue attendance events locally (MMKV/SQLite) with client UUIDs and timestamps. Replay through `sync-kiosk-attendance` / `bulk-upsert-service-attendance` when back online. Show a visible "pending sync" counter.
- Reuse the `attendanceDataSnapshot` concept (TTL cache of the member roster) through the `storage` adapter so lookups work offline.
- Keep the existing kiosk rules: inactivity reset timeouts on, member auto-selection off for kiosk accounts.

---

## 9. App Store & Play Store Compliance Checklist

| Requirement                                       | Store     | Action                                                                                                                                                     |
| :------------------------------------------------ | :-------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Organization developer accounts                   | Both      | Apple Developer Program (organization enrollment needs a D-U-N-S number; check nonprofit fee-waiver eligibility); Google Play Console organization account |
| Sign in with Apple (or equivalent)                | App Store | Implement (§7.3)                                                                                                                                           |
| **In-app account deletion**                       | Both      | Profile → "Delete account": deletes or anonymizes the auth user and member linkage per retention policy; Google Play also needs a **web deletion URL**     |
| Privacy policy & terms URLs                       | Both      | Existing `/privacy` and `/terms`; keep `src/config/constants/legal.ts` as the source of truth                                                              |
| App Privacy "nutrition labels" / Data Safety form | Both      | Inventory collected data: name, email, phone, avatar, attendance, device tokens, crash data                                                                |
| iOS Privacy Manifest (`PrivacyInfo.xcprivacy`)    | App Store | Declare required-reason APIs; check that third-party SDKs ship manifests                                                                                   |
| Permission purpose strings                        | Both      | Camera (QR check-in), notifications, NFC (if used), photo library (avatar). Request in context, not at launch                                              |
| Minimum functionality (4.2)                       | App Store | Native UI plus push, camera, and offline features clears this                                                                                              |
| Demo/review accounts                              | Both      | Give reviewers a member test account and a staff test account on a review-safe dataset                                                                     |
| Target API level                                  | Play      | Keep current with Google Play's annual target SDK requirement (Expo SDK upgrades handle this)                                                              |
| Children/families content                         | Both      | Confirm the audience is 13+ (or adjust age ratings and policies)                                                                                           |
| Kiosk variant                                     | Both      | Private distribution (Managed Google Play / Apple Business Manager), outside public review                                                                 |

---

## 10. Phased Roadmap

Durations are **rough estimates for a single full-time developer assisted by AI agents**. Re-estimate after Phase 0.

```mermaid
flowchart LR
    P0["Phase 0: Web Readiness (2-3 wks)"] --> P1["Phase 1: Monorepo + Shared Packages (2-4 wks)"]
    P1 --> P2["Phase 2: Mobile Foundation (3-4 wks)"]
    P2 --> P3["Phase 3: Member MVP + Store Launch (4-6 wks)"]
    P3 --> P4["Phase 4: Staff and Admin Mobile (4-6 wks)"]
    P3 --> P5["Phase 5: Kiosk Tablet Variant (3-4 wks)"]
    P4 --> P6["Phase 6: Hardening and Parity Expansion (ongoing)"]
    P5 --> P6
```

### Phase 0: Web Readiness (no user-visible change)

| #    | Task                                                                                                  | Exit Criteria                                                                    |
| :--- | :---------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------- |
| 0.1  | Fix the 7 `src/lib` → `hooks/pages` layering violations (§4.3)                                        | `rg "from '@/(hooks\|pages\|components)" src/lib` is empty                       |
| 0.2  | Add ESLint `import-x/no-restricted-paths` boundary rules for `src/lib`                                | Lint fails on new violations                                                     |
| 0.3  | Introduce the `PlatformServices` interface + web implementation + `PlatformProvider`                  | Storage, share, file, link, and clipboard calls in hooks/lib go through adapters |
| 0.4  | Refactor `createClient` into a factory taking `{ url, key, storage }`                                 | Web passes `localStorage`; behavior unchanged                                    |
| 0.5  | Move env access behind a typed `env` contract (no `import.meta.env` outside `src/config/env.ts`)      | Already mostly true; enforce with lint                                           |
| 0.6  | Move domain option lists/labels used by UI into `src/lib/domain/*/constants.ts`                       | Single source for terminology                                                    |
| 0.7  | Add `X-Client-Platform` / `X-Client-Version` headers to edge callers                                  | Visible in Edge logs                                                             |
| 0.8  | Push schema migration (§7.1) + `manage-push-subscription` multi-provider payload (web path unchanged) | Existing web push tests pass; new provider tests added                           |
| 0.9  | Serve `.well-known` files + `vercel.json` rewrite exclusion                                           | AASA/assetlinks reachable with correct content type                              |
| 0.10 | Extract design tokens from `tailwind.config.js` / CSS variables into a single token module            | Web theme generated from tokens; no visual diff                                  |

### Phase 1: Monorepo & Shared Packages

- Convert to npm workspaces and move the web app to `apps/web`. Update Vercel Root Directory, `scripts/pre-commit-fast.mjs`, `scripts/ci-gate.mjs`, Husky hooks, Vitest configs, and tsconfig path aliases (`@/` stays inside each app; packages use `@welcomehub/*`).
- Extract `core`, then `api`, then `query`, in that order, each as its own PR with no behavior change.
- Shared packages keep 95%+ test coverage, matching the [frontend coverage strategy](./frontend-test-coverage-95-strategy.md).
- **Exit:** web build, precommit, and `ci:gate` green; preview deployment identical to production.

### Phase 2: Mobile Foundation

- Scaffold `apps/mobile` (Expo, Expo Router, NativeWind, TypeScript strict, ESLint/Prettier from `packages/config`).
- Native platform adapters; Supabase client with large secure storage; theme provider (`light` / `dark` / `system`).
- Auth: Google, Apple, Yahoo (PKCE), admin email/password; member identity linking for Apple relay emails.
- Push registration + deep link routing from notification `url`; badge sync.
- Spikes: streaming `fetch` for AI chat, `react-native-view-shot` image sharing, hardware-scanner capture on a real tablet.
- EAS Build profiles (`development`, `preview`, `production`), EAS Submit to **TestFlight** and **Play Internal Testing**, Sentry wired up.
- **Exit:** internal testers can sign in, receive a push, and tap it into a deep-linked screen on both platforms.

### Phase 3: Member MVP & Store Launch

- Native primitive kit (Button, Badge, Avatar, Tabs, ButtonGroup, bottom-sheet Dialog, form fields, MobileCard, AlertBanner, FormErrorSummary).
- Features marked **M** in §6, including account deletion.
- Store listings, screenshots, privacy labels, Data Safety, review accounts.
- Staged rollout (Play: 10% → 50% → 100%; App Store: phased release).
- **Exit:** live in both stores; crash-free sessions ≥ 99.5%; push delivery ≥ 95%.

### Phase 4: Staff & Admin Mobile

- Features marked **S** in §6. Permission-gated tabs driven by the shared `can(permission)` helper.
- Camera QR check-in with haptics; approvals with push deep links; hub calendar forecast and recommendations outreach; broadcasting with confirmation gate; CSV export via share sheet.
- **Exit:** staff can run a Sunday service and event-day check-in entirely from phones.

### Phase 5: Kiosk Tablet Variant

- `welcomehub-kiosk` build variant; MDM enrollment runbook for Android (Lock Task) and iPad (Single App Mode).
- Hardware RFID capture, offline attendance queue with idempotent sync, inactivity reset, keep-awake, landscape layouts, `/hello` carousel.
- **Exit:** one Sunday pilot on 2+ tablets with zero lost scans during a simulated network outage.

### Phase 6: Hardening & Parity Expansion (ongoing)

- Bring selected **W** features to native based on usage analytics.
- Move to direct FCM/APNs if Expo Push limits or costs require it.
- Performance budgets (cold start, JS bundle size), accessibility audits (VoiceOver/TalkBack, dynamic type), and localization if needed.

---

## 11. Engineering Governance

### 11.1 Proposed `AGENTS.md` additions (adopt at Phase 1)

- Shared logic lives in `packages/*`. `packages/core`, `packages/api`, and `packages/query` must never import React DOM, React Native, `window`, `document`, or `navigator`.
- Browser and device capabilities are reached only through `@welcomehub/platform` adapters.
- New Supabase operations go in `packages/api/src/domain/<feature>/api.ts`, keeping today's `api.ts` convention.
- Native UI must follow `DESIGN.md` tokens and reuse domain terminology from `@welcomehub/core`.
- Edge Function changes must stay backward compatible with the oldest supported native version (§7.5).
- `npm run precommit` must cover changed packages and both apps.

### 11.2 Testing strategy

| Layer             | Tooling                                                 | Target                                                       |
| :---------------- | :------------------------------------------------------ | :----------------------------------------------------------- |
| `core` / `api`    | Vitest                                                  | ≥ 95% coverage                                               |
| `query` hooks     | Vitest + `@testing-library/react` (renderHook)          | Platform-neutral; run once, trusted by both apps             |
| Mobile components | Jest (`jest-expo`) + React Native Testing Library       | Critical flows and primitives                                |
| Mobile E2E        | Maestro flows on EAS (Android emulator + iOS simulator) | Sign-in, registration, push deep link, check-in, approvals   |
| Backend           | Existing Deno tests + pgTAP (`supabase test db`)        | Push provider dispatcher, device-token RLS, account deletion |

### 11.3 Release management

- **Versioning:** SemVer per app. `version` is user-facing; `buildNumber`/`versionCode` are auto-incremented by EAS.
- **Channels:** `preview` (internal), `production`. EAS Update branches map to channels.
- **Cadence:** native store release every 2–4 weeks; OTA hotfixes for JS-only fixes within the same `runtimeVersion`.
- **Feature flags:** reuse `app_settings` for remote toggles so features ship dark and can be turned on without a store release.

---

## 12. Risks & Mitigations

| Risk                                                | Likelihood | Impact | Mitigation                                                                                      |
| :-------------------------------------------------- | :--------: | :----: | :---------------------------------------------------------------------------------------------- |
| Web and native UIs drift (labels, rules, flows)     |    High    | Medium | Shared terminology/constants in `core`; shared Zod schemas; parity matrix reviewed each release |
| Apple relay emails break member matching            |   Medium   |  High  | Post-sign-in email linking/verification step (§7.3)                                             |
| App Store rejection (4.2, 4.8, 5.1.1(v))            |   Medium   | Medium | Native UI, Sign in with Apple, in-app account deletion, complete review notes and demo accounts |
| Older native clients break on Edge Function changes |   Medium   |  High  | Additive-only contracts, `-vN` functions, `min_supported_app_version` gate                      |
| Monorepo move breaks Vercel/CI/precommit            |   Medium   |  High  | Dedicated PR, preview deployment check, no logic change in the same PR                          |
| Session storage limits / insecure token storage     |    Low     |  High  | Large secure store pattern (§5.3)                                                               |
| RFID tags are 125 kHz (not phone-readable)          |   Medium   | Medium | Keyboard-wedge readers on tablets; QR fallback on phones                                        |
| Kiosk offline scans lost or duplicated              |    Low     |  High  | Client UUID idempotency keys; persistent queue; pending-sync UI                                 |
| Push provider coupling (Expo Push)                  |    Low     | Medium | Provider column + dispatcher abstraction; direct FCM/APNs path documented                       |
| Streaming AI chat unsupported in RN `fetch`         |   Medium   |  Low   | `expo/fetch` streaming spike in Phase 2; keep chat web-only until proven                        |
| Effort underestimated (single developer)            |    High    | Medium | Phase gates with re-estimation; Member MVP scope kept tight                                     |
| Ongoing cost (developer accounts, EAS, MDM)         |   Medium   |  Low   | Budget up front (§13); start on EAS free/low tiers; MDM only for kiosk tablets                  |

---

## 13. Cost & Account Prerequisites

| Item                            | Indicative Cost                                                       | Notes                                               |
| :------------------------------ | :-------------------------------------------------------------------- | :-------------------------------------------------- |
| Apple Developer Program         | USD 99 / year                                                         | Organization enrollment; check nonprofit fee waiver |
| Google Play Console             | USD 25 one-time                                                       | Organization account verification required          |
| Expo Application Services (EAS) | Free tier → paid tiers by build/update volume                         | Can start free; upgrade for build concurrency       |
| MDM for kiosk tablets           | Per-device monthly fee (varies by vendor)                             | Android Management API can reduce cost on Android   |
| Test devices                    | One mid-range Android phone, one iPhone, one Android tablet, one iPad | Real-device testing for push, NFC, kiosk            |
| macOS                           | Not strictly required (EAS cloud builds)                              | Helpful for the iOS simulator and debugging         |

---

## 14. Open Decisions

These need answers before or during Phase 0:

1. **Bundle identifiers and app names:** e.g. `org.<domain>.welcomehub` and `org.<domain>.welcomehub.kiosk`. Are "Welcome Hub" / "WC Hub" the final store names?
2. **Developer account ownership:** which legal entity enrolls (needed for D-U-N-S and store listings)?
3. **RFID tag frequency:** 125 kHz vs. 13.56 MHz decides whether phone NFC scanning is possible.
4. **Kiosk device fleet:** Android tablets, iPads, or both? Which MDM?
5. **Offline scope:** kiosk attendance only, or also member features (e.g. viewing schedule/profile offline)?
6. **Admin scope on mobile:** confirm the **S** vs. **W** split in §6.
7. **Account deletion policy:** hard delete vs. anonymize, given attendance history and audit requirements.
8. **Push provider:** confirm starting with Expo Push Service vs. direct FCM/APNs from day one.
9. **Analytics:** which product analytics tool replaces Vercel Analytics on native (or none)?

---

## 15. Immediate Next Steps

1. Review this strategy and settle the decisions in §14.
2. Open a Phase 0 epic with tasks 0.1–0.10 as individual PRs, starting with the layering violations (0.1–0.2) and the platform adapter (0.3–0.4). These pay off for the web app even if native work is delayed.
3. Start Apple Developer and Google Play organization enrollment early. D-U-N-S verification can take weeks.
4. Add a reference to this document in `AGENTS.md` §3 alongside the tech-debt roadmap once the strategy is approved.
