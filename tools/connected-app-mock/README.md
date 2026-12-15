# Connected App Local Mock

Zero-dependency local Node.js server (`http://localhost:4318`) that simulates an external portfolio app integrating with Welcome Hub's broker login flow, live access check, and signed revocation webhooks.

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
3. Run the mock app with your app slug and generated key:
   ```bash
   WELCOME_HUB_APP_SLUG=test-app \
   WELCOME_HUB_APP_KEY=wh_app_... \
   npm run mock:connected-app
   ```
4. Open **`http://localhost:4318`** and click **Sign in with Welcome Hub**.

## Environment Variables (all optional)

| Variable                     | Default                                                   |
| ---------------------------- | --------------------------------------------------------- |
| `MOCK_APP_PORT`              | `4318`                                                    |
| `WELCOME_HUB_URL`            | `http://localhost:5173`                                   |
| `WELCOME_HUB_API_BASE`       | `http://127.0.0.1:54321/functions/v1`                     |
| `WELCOME_HUB_APP_SLUG`       | `miner-companion`                                         |
| `WELCOME_HUB_APP_KEY`        | `wh_app_local_dev_miner_companion_key_do_not_use_in_prod` |
| `WELCOME_HUB_WEBHOOK_SECRET` | `local-webhook-secret`                                    |
