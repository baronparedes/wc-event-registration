import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const localEnvPath = path.join(__dirname, '.env');

function loadLocalEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (key && process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

loadLocalEnvFile(localEnvPath);

const port = Number(process.env.MOCK_APP_PORT ?? 4318);

export const config = {
  port,
  welcomeHubUrl: (process.env.WELCOME_HUB_URL ?? 'http://localhost:5173').replace(/\/$/, ''),
  welcomeHubApiBase: (
    process.env.WELCOME_HUB_API_BASE ?? 'http://127.0.0.1:54321/functions/v1'
  ).replace(/\/$/, ''),
  appSlug: process.env.WELCOME_HUB_APP_SLUG ?? 'miner-companion',
  appKey:
    process.env.WELCOME_HUB_APP_KEY ?? 'wh_app_local_dev_miner_companion_key_do_not_use_in_prod',
  webhookSecret: process.env.WELCOME_HUB_WEBHOOK_SECRET ?? 'local-webhook-secret',
  redirectUri: `http://localhost:${port}/auth/welcome-hub/callback`,
};
