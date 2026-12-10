import { assertEquals } from '@std/assert';

import { ERROR_CODES, HTTP_STATUS } from '../constants.ts';
import { enforceCaptchaGuard, shouldEnforceCaptcha, verifyTurnstileToken } from '../security.ts';

const CORS_HEADERS = { 'Access-Control-Allow-Origin': 'https://app.example.com' };

async function withEnv(
  values: Record<string, string | undefined>,
  run: () => Promise<void> | void,
) {
  const previous = new Map(Object.keys(values).map((k) => [k, Deno.env.get(k)] as const));
  for (const [k, v] of Object.entries(values)) {
    if (v === undefined) Deno.env.delete(k);
    else Deno.env.set(k, v);
  }
  try {
    await run();
  } finally {
    for (const [k, v] of previous) {
      if (v === undefined) Deno.env.delete(k);
      else Deno.env.set(k, v);
    }
  }
}

async function withMockFetch(
  mock: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>,
  run: () => Promise<void>,
) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = mock;
  try {
    await run();
  } finally {
    globalThis.fetch = originalFetch;
  }
}

Deno.test('shouldEnforceCaptcha respects secret, mock host, and local runtime env', async () => {
  await withEnv(
    {
      TURNSTILE_SECRET_KEY: undefined,
      RUNTIME_ENV: 'production',
      ENFORCE_CAPTCHA_IN_LOCAL: undefined,
    },
    () => {
      assertEquals(shouldEnforceCaptcha('https://myproject.supabase.co'), false);
    },
  );

  await withEnv(
    {
      TURNSTILE_SECRET_KEY: 'secret-123',
      RUNTIME_ENV: 'production',
      ENFORCE_CAPTCHA_IN_LOCAL: undefined,
    },
    () => {
      assertEquals(shouldEnforceCaptcha('https://example.supabase.co'), false);
      assertEquals(shouldEnforceCaptcha('https://myproject.supabase.co'), true);
    },
  );

  await withEnv(
    {
      TURNSTILE_SECRET_KEY: 'secret-123',
      RUNTIME_ENV: 'local',
      ENFORCE_CAPTCHA_IN_LOCAL: undefined,
    },
    () => {
      assertEquals(shouldEnforceCaptcha('http://127.0.0.1:54321'), false);
    },
  );

  await withEnv(
    { TURNSTILE_SECRET_KEY: 'secret-123', RUNTIME_ENV: 'local', ENFORCE_CAPTCHA_IN_LOCAL: 'true' },
    () => {
      assertEquals(shouldEnforceCaptcha('http://127.0.0.1:54321'), true);
    },
  );
});

Deno.test(
  'verifyTurnstileToken handles valid, invalid, missing, and network error cases',
  async () => {
    assertEquals(await verifyTurnstileToken({ token: '  ', secretKey: 'secret' }), {
      ok: false,
      errorCodes: ['missing-input-response'],
    });

    await withMockFetch(
      () => Promise.resolve(Response.json({ success: true })),
      async () => {
        assertEquals(
          await verifyTurnstileToken({
            token: 'valid-token',
            secretKey: 'secret',
            remoteIp: '203.0.113.10',
          }),
          { ok: true },
        );
      },
    );

    await withMockFetch(
      () =>
        Promise.resolve(Response.json({ success: false, 'error-codes': ['timeout-or-duplicate'] })),
      async () => {
        assertEquals(await verifyTurnstileToken({ token: 'expired-token', secretKey: 'secret' }), {
          ok: false,
          errorCodes: ['timeout-or-duplicate'],
        });
      },
    );

    await withMockFetch(
      () => Promise.reject(new Error('offline')),
      async () => {
        assertEquals(await verifyTurnstileToken({ token: 'tok', secretKey: 'secret' }), {
          ok: false,
          errorCodes: ['verification-network-error'],
        });
      },
    );
  },
);

Deno.test(
  'enforceCaptchaGuard rejects missing/invalid tokens and allows valid tokens',
  async () => {
    await withEnv({ TURNSTILE_SECRET_KEY: 'secret-123', RUNTIME_ENV: 'production' }, async () => {
      // Missing token
      const missingRes = await enforceCaptchaGuard({
        req: new Request('https://myproject.supabase.co/functions/v1/member-lookup', {
          method: 'POST',
        }),
        origin: 'https://app.example.com',
        corsHeaders: CORS_HEADERS,
        supabaseUrl: 'https://myproject.supabase.co',
        supabaseServiceKey: 'service-key',
      });
      assertEquals(missingRes?.status, HTTP_STATUS.badRequest);
      const missingBody = await missingRes?.json();
      assertEquals(missingBody?.error_code, ERROR_CODES.captchaFailed);

      // Valid token
      await withMockFetch(
        () => Promise.resolve(Response.json({ success: true })),
        async () => {
          const okRes = await enforceCaptchaGuard({
            req: new Request('https://myproject.supabase.co/functions/v1/member-lookup', {
              method: 'POST',
              headers: { 'x-captcha-token': 'good-token' },
            }),
            origin: 'https://app.example.com',
            corsHeaders: CORS_HEADERS,
            supabaseUrl: 'https://myproject.supabase.co',
            supabaseServiceKey: 'service-key',
          });
          assertEquals(okRes, null);
        },
      );

      // Authenticated session bypass
      await withMockFetch(
        (input) => {
          const url = String(input);
          if (url.includes('/auth/v1/user')) {
            return Promise.resolve(Response.json({ id: 'user-123', email: 'member@example.com' }));
          }
          return Promise.resolve(new Response('unexpected', { status: 500 }));
        },
        async () => {
          const authBypassRes = await enforceCaptchaGuard({
            req: new Request('https://myproject.supabase.co/functions/v1/member-lookup', {
              method: 'POST',
              headers: { Authorization: 'Bearer valid-jwt' },
            }),
            origin: 'https://app.example.com',
            corsHeaders: CORS_HEADERS,
            supabaseUrl: 'https://myproject.supabase.co',
            supabaseServiceKey: 'service-key',
          });
          assertEquals(authBypassRes, null);
        },
      );
    });
  },
);
