# Connected App Local Mock

Zero-dependency local Node.js reference app (`http://localhost:4318`) showing how a partner app integrates with Welcome Hub's broker login flow, live access check, signed revocation webhooks, and hosted `<welcome-hub-signin>` button SDK.

## Codebase Map (Start Here)

If you are integrating Welcome Hub into your own app, **only the first 3 files below matter** — the rest is just local dev scaffolding and HTML templates:

| File                                          | What it demonstrates                                                                                                                         |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `integration/welcomeHubClient.mjs`            | **Copy-paste core:** `/connect/<slug>` redirect + CSRF `state`, `app-auth-exchange`, `app-access-check`, and fail-closed `isAccessGranted()` |
| `integration/webhook.mjs`                     | **Copy-paste core:** `access.revoked` HMAC-SHA256 signature verification & 5-minute replay check                                             |
| `server.mjs`                                  | **Route wiring:** How `/login`, `/auth/welcome-hub/callback`, `/check`, `/api/webhooks/welcome-hub`, and `?sso=welcome-hub` connect together |
| `views/layout.mjs` & `views/home.mjs`         | **Sign-in button embed:** Loading `/sdk/v1/signin-button.js` and rendering `<welcome-hub-signin href="/login">`                              |
| `views/guide.mjs`                             | Interactive `/guide` Getting Started walkthrough with copy-paste code snippets                                                               |
| `views/showcase.mjs`                          | Optional `/showcase` page displaying all `<welcome-hub-signin>` variants & plain HTML fallback                                               |
| `config.mjs`, `lib/http.mjs`, `lib/store.mjs` | Local `.env` loader, cookie/HTTP helpers, and in-memory dev session store                                                                    |

Full API contract & checklist: [`docs/guides/connected-apps-integration.md`](../../docs/guides/connected-apps-integration.md).

## Quick Start

1. Start local Supabase, Edge Functions, and Welcome Hub UI:
   ```bash
   npx supabase start
   npm run dev:nt
   ```
2. Register your test app in Welcome Hub at `http://localhost:5173/admin/settings/connected-apps`:
   - **Slug:** e.g. `test-app` (or `miner-companion`)
   - **Allowed Redirect URLs:** `http://localhost:4318/auth/welcome-hub/callback`
   - _(Optional)_ **Revocation Webhook URL:** `http://host.docker.internal:4318/api/webhooks/welcome-hub`
   - Click **API Keys** → **Generate Key** and copy the `wh_app_...` key.
   - Enable access for your test volunteer on their Member Details → **Connected Apps** panel.
3. Copy `.env.example` to `tools/connected-app-mock/.env` and set your `WELCOME_HUB_APP_SLUG` and `WELCOME_HUB_APP_KEY`, then start the mock app:
   ```bash
   cp tools/connected-app-mock/.env.example tools/connected-app-mock/.env
   npm run mock:connected-app
   ```
   _(Shell environment variables still override values in `tools/connected-app-mock/.env`.)_
4. Open **`http://localhost:4318`** and click **Sign in with Welcome Hub** (visit **`/guide`** for the interactive Getting Started walkthrough, or **`/showcase`** for all button variants).

## Environment Variables (all optional)

| Variable                     | Default                                                   |
| ---------------------------- | --------------------------------------------------------- |
| `MOCK_APP_PORT`              | `4318`                                                    |
| `WELCOME_HUB_URL`            | `http://localhost:5173`                                   |
| `WELCOME_HUB_API_BASE`       | `http://127.0.0.1:54321/functions/v1`                     |
| `WELCOME_HUB_APP_SLUG`       | `miner-companion`                                         |
| `WELCOME_HUB_APP_KEY`        | `wh_app_local_dev_miner_companion_key_do_not_use_in_prod` |
| `WELCOME_HUB_WEBHOOK_SECRET` | `local-webhook-secret`                                    |
