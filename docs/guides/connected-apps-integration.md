# Connected Apps Integration Guide (v1)

Welcome Hub acts as the identity and access broker for connected partner apps (starting with **Miner Companion**). Welcome Hub answers two questions: **who is this volunteer?** and **is access enabled for this app right now?** Each connected app keeps its own domain rules, rosters, and session management.

Connected apps **never** receive Welcome Hub's Supabase URL, anon key, service-role key, or any user JWT.

---

## 1. What Welcome Hub gives each connected app

1. **Connect URL:** `https://<welcome-hub-host>/connect/<app-slug>`
2. **Hosted Sign-in Button SDK:** `https://<welcome-hub-host>/sdk/v1/signin-button.js` (`<welcome-hub-signin>` Web Component)
3. **Two server-to-server endpoints** (v1 contract):
   - `POST <api-base>/functions/v1/app-auth-exchange`
   - `POST <api-base>/functions/v1/app-access-check`
4. **A server-side API key (`x-app-key`)** prefixed with `wh_app_`. Store it only in server environment variables — never expose it to the browser.
5. _(Optional)_ **A webhook signing secret** for verifying `access.revoked` callbacks.

---

## 2. Broker login flow

```text
Volunteer -> Partner App: Click "Sign in with Welcome Hub"
Partner App -> Welcome Hub: Redirect to /connect/<app-slug>?redirect_uri=<registered>&state=<csrf-token>
Welcome Hub: Validates app_slug + exact redirect_uri; signs volunteer in with Google if needed;
             shows one-time consent screen on first link; issues a 60s single-use code.
Welcome Hub -> Partner App: Redirect to <redirect_uri>?code=<code>&state=<csrf-token>
Partner App Server -> Welcome Hub: POST /functions/v1/app-auth-exchange (x-app-key + code + redirect_uri)
Welcome Hub -> Partner App Server: v1 Access Response
Partner App Server: Verifies state, links on auth_user_id, applies own rules, creates own session cookie.
```

### First-time linking & returning sign-ins

- **First sign-in:** Match `email` (only when `email_verified: true`) against your existing records. If exactly one record matches, store `auth_user_id` permanently (e.g., `welcomeHubUserId`). If zero or multiple match, deny access and send the case to your admin review queue.
- **Returning sign-ins:** Match **only** on `auth_user_id`, never on `email`. An email change on either side will never hijack or break an existing link.
- **Silent pass-through & IdP-initiated launch (`?sso=welcome-hub`):** When a volunteer launches your app from Welcome Hub's App Drawer or `/profile`, Welcome Hub appends `?sso=welcome-hub` to your `launch_url`. If the user has no active session in your app and arrives with `?sso=welcome-hub`, immediately redirect them to `/connect/<app-slug>` (with your normal `redirect_uri` and CSRF `state`). Already-linked volunteers will silently pass through `/connect/<app-slug>` with zero clicks. _(To force the consent / account-picker screen, append `&prompt=consent` to `/connect/<app-slug>`.)_
- **Silent pass-through & IdP-initiated launch (`?sso=welcome-hub`):** When a volunteer launches your app from Welcome Hub's App Drawer or `/profile`, Welcome Hub appends `?sso=welcome-hub` to your `launch_url`. If the user has no active session in your app and arrives with `?sso=welcome-hub`, immediately redirect them to `/connect/<app-slug>` (with your normal `redirect_uri` and CSRF `state`). Already-linked volunteers will silently pass through `/connect/<app-slug>` with zero clicks. _(To force the consent / account-picker screen, append `&prompt=consent` to `/connect/<app-slug>`.)_

---

## 3. API contract (v1)

All responses include `Cache-Control: no-store`.

### A. Exchange one-time code (`POST /functions/v1/app-auth-exchange`)

**Headers:**

- `Content-Type: application/json`
- `x-app-key: <app server key>`

**Request body:**

```json
{
  "code": "<one-time code from redirect>",
  "redirect_uri": "https://ccfminercompanion.upskillsolution.app/auth/welcome-hub/callback"
}
```

**Success response (`200 OK`):**

```json
{
  "version": "v1",
  "app": "miner-companion",
  "auth_user_id": "6f1c0000-0000-4000-8000-000000000000",
  "email": "volunteer@example.com",
  "email_verified": true,
  "member_id": "MEM-1042",
  "full_name": "Jane Volunteer",
  "avatar_url": "https://<project>.supabase.co/storage/v1/object/public/member_avatars/...",
  "member_active": true,
  "access": {
    "enabled": true,
    "roles": ["miner"],
    "expires_at": null
  },
  "reason": null,
  "cache_ttl_seconds": 300
}
```

**Error responses:**

- `401 Unauthorized`: missing/invalid/revoked `x-app-key`, or code is invalid, expired (> 60s), already consumed (replayed), or bound to a different `redirect_uri` / app.
- `429 Too Many Requests`: rate limit exceeded (`Retry-After` header included).

### B. Server-to-server access check (`POST /functions/v1/app-access-check`)

Use this before sensitive actions (e.g. before each Mine request) when your positive cache window has expired.

**Headers:**

- `Content-Type: application/json`
- `x-app-key: <app server key>`

**Request body:**

```json
{
  "auth_user_id": "6f1c0000-0000-4000-8000-000000000000"
}
```

**Response (`200 OK`):** Same v1 schema as `app-auth-exchange`.

> **Privacy protection:** `app-access-check` only resolves users who have previously completed a code exchange for your app. Unlinked `auth_user_id` values always return `access.enabled: false`, `reason: "not_granted"`, with `email: null` and `member_id: null`.

### C. Decision rules & `reason` values

| `reason`           | `access.enabled` | Meaning                                                      |
| ------------------ | ---------------- | ------------------------------------------------------------ |
| `null`             | `true`           | Active member with an active, non-expired grant for this app |
| `not_granted`      | `false`          | Access is switched off, never granted, or user is unlinked   |
| `expired`          | `false`          | Grant `expires_at` timestamp has passed                      |
| `inactive_member`  | `false`          | Volunteer profile is soft-deleted (`is_active = false`)      |
| `no_member`        | `false`          | Google account has no matching Welcome Hub member profile    |
| `ambiguous_member` | `false`          | More than one member record matches the email                |
| `app_disabled`     | `false`          | The connected app is disabled in Welcome Hub                 |

### D. Caching & fail-closed rules

- **Fail closed:** Any non-200 status, timeout, malformed JSON, `member_active !== true`, or `access.enabled !== true` MUST deny access and terminate the user's session.
- **Positive caching:** You may cache a **positive** (`access.enabled === true`) response for up to `cache_ttl_seconds` (currently `300` seconds = 5 minutes).
- **Never cache negative responses:** `cache_ttl_seconds` is always `0` when `access.enabled` is `false`.
- **Versioning policy:** Breaking changes to response fields or semantics will be published under a new contract version (`v2`); additive optional fields may be added within `v1`.

---

## 4. Revocation webhooks (`access.revoked`)

Welcome Hub immediately queues and dispatches a signed webhook whenever:

- An admin disables or deletes a member's grant (`reason: "not_granted"`).
- A grant passes its `expires_at` time (swept every 5 minutes, `reason: "expired"`).
- A member is soft-deleted — including via `cron-sync-members-sheet` — or hard-deleted (`reason: "inactive_member"`).
- The connected app itself is deactivated (`reason: "app_disabled"`).

### Payload & headers

```http
POST <your-webhook-url>
Content-Type: application/json
x-welcome-hub-event-id: <uuid>
x-welcome-hub-signature: t=<unix-seconds>,v1=<hex-hmac-sha256>
```

```json
{
  "event": "access.revoked",
  "app": "miner-companion",
  "auth_user_id": "6f1c0000-0000-4000-8000-000000000000",
  "reason": "not_granted",
  "occurred_at": "2026-12-14T08:00:00Z"
}
```

### Verification checklist

1. Parse `t` and `v1` from `x-welcome-hub-signature`.
2. **Replay protection:** Reject if `|now - t| > 300` seconds (±5 minutes).
3. **Deduplication:** Track processed `x-welcome-hub-event-id` values for at least 10 minutes; return `200 OK` on duplicates without repeating side effects.
4. Compute `HMAC-SHA256(secret, "${t}.${rawRequestBody}")` and compare with `v1` using a constant-time comparison.
5. Immediately invalidate the user's active session and clear any cached positive access entry for `auth_user_id`.
6. Return `2xx` within 10 seconds. Failed deliveries are retried automatically (up to 5 attempts via `pg_cron` sweeper) before moving to the dead-letter queue.

---

## 5. Key rotation (zero downtime)

Welcome Hub allows up to **2 active API keys** per connected app:

1. Admin creates a second key in Welcome Hub (plaintext is shown once).
2. Partner app deploys the new key to its server environment.
3. Partner app verifies traffic succeeds with the new key.
4. Admin revokes the old key in Welcome Hub.

---

## 6. What volunteers see (suggested UX messages)

| Situation            | `reason`           | Suggested partner screen copy                                                                                                |
| -------------------- | ------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| Not granted          | `not_granted`      | "Access isn't turned on for your account yet. Please contact VMT."                                                           |
| Expired              | `expired`          | "Your access has expired. Please contact VMT."                                                                               |
| Inactive member      | `inactive_member`  | "Your volunteer profile is inactive. Please contact VMT."                                                                    |
| Wrong Google account | `no_member`        | "We couldn't find a volunteer profile for _email_. Try a different Google account." (include **Use another account** button) |
| Duplicate member     | `ambiguous_member` | "We need to verify your account. An admin has been notified."                                                                |
| App disabled         | `app_disabled`     | "Sign-in is temporarily unavailable for this app."                                                                           |
| Revoked mid-session  | Webhook / check    | "Your access has been turned off. Please contact VMT."                                                                       |

---

## 7. Welcome Hub Admin Configuration

### Production setup (one-time per connected app)

1. **Register the connected app** (via `manage-connected-app` or `/admin/settings/connected-apps`):
   - `slug`: lowercase identifier (`^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$`, e.g. `miner-companion`).
   - `redirect_urls`: exact callback URLs allowed (no wildcards; exact match is enforced).
   - `allowed_roles`: app-specific roles (e.g. `["miner"]`).
   - `webhook_url`: partner server's revocation endpoint (e.g. `https://ccfminercompanion.upskillsolution.app/api/webhooks/welcome-hub`).
   - `webhook_secret_vault_name`: name of the Supabase Vault secret storing the HMAC signing key (e.g. `connected_app_webhook_secret_miner_companion`).
2. **Generate an API key:**
   - Call `manage-connected-app` with `{ "action": "create_key", "app_slug": "miner-companion", "label": "Production Primary" }`.
   - Copy the returned `plaintext_key` (`wh_app_...`) — it is shown **once** and only its SHA-256 hash is stored in `connected_app_keys`.
   - Up to **2 active keys** can exist at once for zero-downtime key rotation.
3. **Configure Supabase Vault secrets** (Supabase Studio → Vault, when webhooks are enabled):
   - `project_url`: Supabase project URL (shared with existing cron jobs).
   - `cron_role_key`: matches `CRON_ROLE_KEY` Edge Function secret (shared with existing cron jobs).
   - `<webhook_secret_vault_name>` (e.g. `connected_app_webhook_secret_miner_companion`): HMAC signing secret shared with the partner app server.
4. **Edge Function secrets:** uses existing Welcome Hub secrets (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `ALLOWED_ORIGINS`, `CRON_ROLE_KEY`). No new global secrets are required.

---

## 8. Partner App Configuration

Partner apps store these values **server-side only** (never in client bundles):

```bash
WELCOME_HUB_CONNECT_URL=https://<welcome-hub-domain>/connect/miner-companion
WELCOME_HUB_API_BASE=https://<api-host>/functions/v1
WELCOME_HUB_APP_KEY=wh_app_...
WELCOME_HUB_REDIRECT_URI=https://ccfminercompanion.upskillsolution.app/auth/welcome-hub/callback
WELCOME_HUB_WEBHOOK_SECRET=<shared-hmac-secret>
```

Partner apps do **not** configure or receive Welcome Hub's Supabase URL, anon key, service-role key, or user JWTs.

---

## 9. Local Development & Step-by-Step Testing

### Step 1: Load local seed fixtures

Copy `supabase/seeds/connected_apps_local_fixtures.sql.example` to `supabase/seeds/connected_apps_local_fixtures.sql` (gitignored) and reset your local database:

```bash
cp supabase/seeds/connected_apps_local_fixtures.sql.example supabase/seeds/connected_apps_local_fixtures.sql
npx supabase start
npx supabase db reset
```

This seeds:

- Connected app `miner-companion` with `http://localhost:4318/auth/welcome-hub/callback`.
- Local-only dev API key: `wh_app_local_dev_miner_companion_key_do_not_use_in_prod` (**never use in production**).
- Fictional members:
  - `miner.enabled@example.test` (active, enabled, role `["miner"]`)
  - `miner.noflag@example.test` (active, no grant)
  - `miner.expired@example.test` (active, expired grant)
  - `miner.inactive@example.test` (`is_active = false`, enabled grant)

### Step 2: Serve Edge Functions locally

In a separate terminal:

```bash
npm run supabase:fn
```

### Step 3: Create a fictional local Auth user and obtain a user JWT

Use `ANON_KEY` and `SERVICE_ROLE_KEY` from `npx supabase status`:

```bash
ANON_KEY="<ANON_KEY from supabase status>"
SERVICE_KEY="<SERVICE_ROLE_KEY from supabase status>"

# 1. Create a confirmed fictional auth user via local GoTrue Admin API
curl -s -X POST "http://127.0.0.1:54321/auth/v1/admin/users" \
  -H "apikey: $SERVICE_KEY" \
  -H "Authorization: Bearer $SERVICE_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "email": "miner.enabled@example.test",
    "password": "TestPassword123!",
    "email_confirm": true
  }'

# 2. Sign in to obtain a user JWT (simulates a Welcome Hub Google session)
USER_JWT=$(curl -s -X POST "http://127.0.0.1:54321/auth/v1/token?grant_type=password" \
  -H "apikey: $ANON_KEY" \
  -H "Content-Type: application/json" \
  -d '{"email":"miner.enabled@example.test","password":"TestPassword123!"}' | jq -r '.access_token')
```

### Step 4: Exercise the broker flow (`issue` → `exchange` → `check`)

```bash
APP_KEY="wh_app_local_dev_miner_companion_key_do_not_use_in_prod"
REDIRECT="http://localhost:4318/auth/welcome-hub/callback"

# 1. Inspect (validates app + redirect_uri and returns first-time link status)
curl -s -X POST "http://127.0.0.1:54321/functions/v1/issue-app-auth-code" \
  -H "Origin: http://localhost:5173" \
  -H "Authorization: Bearer $USER_JWT" \
  -H "Content-Type: application/json" \
  -d "{\"app_slug\":\"miner-companion\",\"redirect_uri\":\"$REDIRECT\",\"action\":\"inspect\"}" | jq

# 2. Issue one-time 60s authorization code
CODE=$(curl -s -X POST "http://127.0.0.1:54321/functions/v1/issue-app-auth-code" \
  -H "Origin: http://localhost:5173" \
  -H "Authorization: Bearer $USER_JWT" \
  -H "Content-Type: application/json" \
  -d "{\"app_slug\":\"miner-companion\",\"redirect_uri\":\"$REDIRECT\",\"action\":\"issue\"}" | jq -r '.code')

# 3. Exchange code server-to-server (no Origin header, authenticates with x-app-key)
EXCHANGE=$(curl -s -X POST "http://127.0.0.1:54321/functions/v1/app-auth-exchange" \
  -H "x-app-key: $APP_KEY" \
  -H "Content-Type: application/json" \
  -d "{\"code\":\"$CODE\",\"redirect_uri\":\"$REDIRECT\"}")
echo "$EXCHANGE" | jq

# 4. Replay the same code -> MUST return HTTP 401
curl -i -s -X POST "http://127.0.0.1:54321/functions/v1/app-auth-exchange" \
  -H "x-app-key: $APP_KEY" \
  -H "Content-Type: application/json" \
  -d "{\"code\":\"$CODE\",\"redirect_uri\":\"$REDIRECT\"}"

# 5. Live server-to-server access check for linked user
AUTH_USER_ID=$(echo "$EXCHANGE" | jq -r '.auth_user_id')
curl -s -X POST "http://127.0.0.1:54321/functions/v1/app-access-check" \
  -H "x-app-key: $APP_KEY" \
  -H "Content-Type: application/json" \
  -d "{\"auth_user_id\":\"$AUTH_USER_ID\"}" | jq

# 6. Check an unlinked random UUID -> MUST return reason: "not_granted" with null email/member_id
curl -s -X POST "http://127.0.0.1:54321/functions/v1/app-access-check" \
  -H "x-app-key: $APP_KEY" \
  -H "Content-Type: application/json" \
  -d '{"auth_user_id":"00000000-0000-4000-8000-000000000099"}' | jq
```

### Step 5: Test revocation webhooks locally

1. Update `connected_apps.webhook_url` for `miner-companion` to point to a local receiver (e.g. `http://host.docker.internal:4318/api/webhooks/welcome-hub`) and set `CONNECTED_APP_WEBHOOK_SECRET_MINER_COMPANION=local-webhook-secret` in `.env`.
2. Disable the member's grant in local Postgres (`UPDATE public.app_access_grants SET enabled = false WHERE ...`).
3. Manually invoke the webhook dispatcher:

```bash
curl -s -X POST "http://127.0.0.1:54321/functions/v1/dispatch-app-access-webhooks" \
  -H "X-Cron-Key: <CRON_ROLE_KEY from .env>" \
  -H "Content-Type: application/json" \
  -d '{}' | jq
```

4. Confirm your receiver receives `x-welcome-hub-event-id` and `x-welcome-hub-signature: t=...,v1=...`, and that `app-access-check` immediately returns `access.enabled: false`, `reason: "not_granted"`.

### Step 6: Run automated tests

```bash
# Focused Deno tests for Connected Apps
cd supabase/functions && deno test -A \
  _shared/__tests__/connectedApps.test.ts \
  issue-app-auth-code/__tests__/ \
  app-auth-exchange/__tests__/ \
  app-access-check/__tests__/ \
  manage-connected-app/__tests__/ \
  dispatch-app-access-webhooks/__tests__/

# Fast pre-commit checks
npm run precommit
```

### Joint local test checklist

- [ ] Enabled member signs in via broker flow and reaches partner home
- [ ] Member without grant receives `not_granted` and is refused
- [ ] Admin switches grant off; webhook ends session immediately and next `app-access-check` returns `not_granted`
- [ ] Soft-deleted member (`is_active = false`, including via sheet sync) is refused and triggers `inactive_member` webhook
- [ ] Expired grant returns `expired` and expiry sweeper dispatches `access.revoked` webhook
- [ ] Login with no member profile returns `no_member` and offers "Use another account"
- [ ] Replayed one-time code is rejected with `401`
- [ ] Code exchanged with a mismatched `redirect_uri` is rejected with `401`
- [ ] `app-access-check` for an unlinked `auth_user_id` returns `not_granted` without leaking profile fields
- [ ] Zero-downtime key rotation works with 2 active keys, and revoking the old key returns `401`
- [ ] Turning off `connected_apps.is_active` revokes all users with `app_disabled`
- [ ] Non-admin / volunteer cannot modify `app_access_grants` or `connected_apps`
- [ ] Privacy notice updated in `src/config/constants/legal.ts` (PR 2)

---

## 7. Shared "Sign in with Welcome Hub" Button SDK

Welcome Hub hosts a zero-dependency Shadow DOM Web Component at `https://<welcome-hub-host>/sdk/v1/signin-button.js` so partner apps can render an officially branded **"Sign in with Welcome Hub"** button that automatically stays in sync with Welcome Hub branding.

### Quick embed (HTML / React / Next.js / Vue / server-rendered pages)

```html
<script src="https://<welcome-hub-host>/sdk/v1/signin-button.js" async></script>

<welcome-hub-signin href="/auth/welcome-hub/start" theme="brand" size="md"></welcome-hub-signin>
```

> **Security note:** Point `href` to your partner app's server-side login start route (which generates the CSRF `state` cookie and redirects to `/connect/<app-slug>`). Never bypass your CSRF `state` check.

### Supported attributes

| Attribute    | Values                                 | Default                    | Description                                                         |
| ------------ | -------------------------------------- | -------------------------- | ------------------------------------------------------------------- |
| `href`       | Relative path or `http(s)://` URL      | _(none)_                   | Navigation target when clicked. Non-HTTP(S) schemes are ignored.    |
| `target`     | `_self`, `_blank`, etc.                | _(none)_                   | Optional link target (`_blank` automatically adds `noopener`).      |
| `theme`      | `brand` \| `light` \| `dark` \| `auto` | `brand`                    | Solid Welcome Hub teal, light surface, Cool Slate dark, or system.  |
| `size`       | `sm` \| `md` \| `lg`                   | `md`                       | Button height and typography scale (`36px` / `44px` / `52px`).      |
| `label`      | Any string                             | `Sign in with Welcome Hub` | Custom button copy.                                                 |
| `full-width` | Boolean attribute                      | `false`                    | Stretches the button to 100% of its parent container width.         |
| `loading`    | Boolean attribute                      | `false`                    | Shows an accessible spinner (`aria-busy="true"`) and blocks clicks. |
| `disabled`   | Boolean attribute                      | `false`                    | Disables interaction (`aria-disabled="true"`).                      |

### Handling clicks in JavaScript / SPAs

If you omit `href` (or want to intercept clicks in a SPA), listen for the bubbling `welcome-hub-signin` `CustomEvent`:

```js
document.querySelector('welcome-hub-signin').addEventListener('welcome-hub-signin', (event) => {
  // Optional: event.preventDefault() cancels href navigation
  window.location.assign('/auth/welcome-hub/start');
});
```

### Content Security Policy (CSP)

If your partner app enforces a strict CSP, allow the Welcome Hub origin in `script-src`:

```text
script-src 'self' https://<welcome-hub-host>;
```

The component uses inline Shadow DOM styles and an inline SVG brand mark, so no external image or stylesheet hosts are required.

### Using your own button (without the SDK)

The SDK is optional. If your app prefers its own button component or cannot load an external script, render any standard link/button pointing to your server-side login start route:

```html
<a href="/auth/welcome-hub/start">Sign in with Welcome Hub</a>
```
