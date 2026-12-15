import { assertEquals, assertMatch, assertNotEquals } from '@std/assert';

import {
  CONNECTED_APP_CONTRACT_VERSION,
  CONNECTED_APP_KEY_PREFIX,
  buildDeniedAccessResponse,
  buildWebhookSignatureHeader,
  generateConnectedAppKey,
  generateOneTimeAuthCode,
  isValidRedirectUri,
  parseResolveAppAccessPayload,
  sha256Hex,
} from '../connectedApps.ts';

Deno.test('sha256Hex produces deterministic lowercase SHA-256 hex digest', async () => {
  const hash = await sha256Hex('wh_app_local_dev_miner_companion_key_do_not_use_in_prod');
  assertEquals(hash, 'cea4800078940ab4faf27238a82d24df089e89b2c1231c5b58b7db4fd9e85f55');
});

Deno.test('generateConnectedAppKey returns prefixed high-entropy key and short prefix', () => {
  const a = generateConnectedAppKey();
  const b = generateConnectedAppKey();
  assertEquals(a.plaintext.startsWith(CONNECTED_APP_KEY_PREFIX), true);
  assertEquals(a.prefix, a.plaintext.slice(0, 15));
  assertNotEquals(a.plaintext, b.plaintext);
});

Deno.test('generateOneTimeAuthCode returns unique URL-safe tokens', () => {
  const codeA = generateOneTimeAuthCode();
  const codeB = generateOneTimeAuthCode();
  assertEquals(codeA.length >= 40, true);
  assertMatch(codeA, /^[A-Za-z0-9_-]+$/);
  assertNotEquals(codeA, codeB);
});

Deno.test('isValidRedirectUri requires exact match against registered URLs', () => {
  const allowed = [
    'https://ccfminercompanion.upskillsolution.app/auth/welcome-hub/callback',
    'http://localhost:4318/auth/welcome-hub/callback',
  ];
  assertEquals(
    isValidRedirectUri(
      'https://ccfminercompanion.upskillsolution.app/auth/welcome-hub/callback',
      allowed,
    ),
    true,
  );
  assertEquals(
    isValidRedirectUri(
      'https://ccfminercompanion.upskillsolution.app/auth/welcome-hub/callback?extra=1',
      allowed,
    ),
    false,
  );
  assertEquals(isValidRedirectUri('https://evil.example/callback', allowed), false);
  assertEquals(isValidRedirectUri('', allowed), false);
});

Deno.test('buildWebhookSignatureHeader formats t=<ts>,v1=<hmac>', async () => {
  const header = await buildWebhookSignatureHeader('test-secret', 1700000000, '{"event":"test"}');
  assertMatch(header, /^t=1700000000,v1=[0-9a-f]{64}$/);
});

Deno.test('parseResolveAppAccessPayload strips _user_id and zeros cache_ttl on denial', () => {
  const authUserId = crypto.randomUUID();
  const memberUuid = crypto.randomUUID();

  const allowed = parseResolveAppAccessPayload(
    {
      app: 'miner-companion',
      auth_user_id: authUserId,
      email: 'miner@example.test',
      email_verified: true,
      member_id: 'MEM-1',
      full_name: 'Maya Enabled',
      member_active: true,
      access: { enabled: true, roles: ['miner'], expires_at: null },
      reason: null,
      cache_ttl_seconds: 300,
      _user_id: memberUuid,
      _avatar_object_key: 'avatars/maya.jpg',
    },
    'https://example.supabase.co',
  );

  assertEquals(allowed?.userId, memberUuid);
  assertEquals(allowed?.response.version, CONNECTED_APP_CONTRACT_VERSION);
  assertEquals(allowed?.response.full_name, 'Maya Enabled');
  assertEquals(
    allowed?.response.avatar_url,
    'https://example.supabase.co/storage/v1/object/public/member_avatars/avatars/maya.jpg',
  );
  assertEquals(allowed?.response.cache_ttl_seconds, 300);
  assertEquals('_user_id' in (allowed?.response ?? {}), false);
  assertEquals('_avatar_object_key' in (allowed?.response ?? {}), false);

  const denied = parseResolveAppAccessPayload({
    app: 'miner-companion',
    auth_user_id: authUserId,
    email: 'miner@example.test',
    email_verified: true,
    member_id: 'MEM-1',
    member_active: true,
    access: { enabled: false, roles: [], expires_at: null },
    reason: 'not_granted',
    cache_ttl_seconds: 300,
    _user_id: memberUuid,
  });

  assertEquals(denied?.response.cache_ttl_seconds, 0);
  assertEquals(denied?.response.reason, 'not_granted');
  assertEquals(parseResolveAppAccessPayload({ bad: true }), null);
});

Deno.test('buildDeniedAccessResponse produces fail-closed v1 payload', () => {
  const authUserId = crypto.randomUUID();
  const res = buildDeniedAccessResponse('miner-companion', authUserId, 'not_granted');
  assertEquals(res, {
    version: 'v1',
    app: 'miner-companion',
    auth_user_id: authUserId,
    email: null,
    email_verified: false,
    member_id: null,
    full_name: null,
    avatar_url: null,
    member_active: false,
    access: { enabled: false, roles: [], expires_at: null },
    reason: 'not_granted',
    cache_ttl_seconds: 0,
  });
});
