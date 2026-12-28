import { assertEquals } from '@std/assert';

import { handleGetPublicEvent } from '../handler.ts';

const TEST_ORIGIN = 'https://app.example.com';

async function withFunctionEnv(run: () => Promise<void>) {
  const envNames = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'ALLOWED_ORIGINS'];
  const previousValues = new Map(envNames.map((name) => [name, Deno.env.get(name)]));
  Deno.env.set('SUPABASE_URL', 'https://example.supabase.co');
  Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'test-service-role-key');
  Deno.env.set('ALLOWED_ORIGINS', TEST_ORIGIN);

  try {
    await run();
  } finally {
    for (const [name, value] of previousValues) {
      if (value === undefined) Deno.env.delete(name);
      else Deno.env.set(name, value);
    }
  }
}

let requestNumber = 0;

function buildRequest(body: unknown) {
  return new Request('https://example.functions/get-public-event', {
    method: 'POST',
    headers: {
      origin: TEST_ORIGIN,
      'content-type': 'application/json',
      'x-forwarded-for': `203.0.113.${++requestNumber}`,
    },
    body: JSON.stringify(body),
  });
}

function mockFetch(options: {
  event?: Record<string, unknown> | null;
  eventError?: boolean;
  count?: unknown;
}) {
  const originalFetch = globalThis.fetch;
  const calls: string[] = [];

  globalThis.fetch = (input) => {
    const requestUrl = new URL(input instanceof Request ? input.url : input.toString());
    calls.push(requestUrl.pathname);
    if (requestUrl.pathname === '/rest/v1/events') {
      if (options.eventError) {
        return Promise.resolve(Response.json({ message: 'event query failed' }, { status: 500 }));
      }
      return Promise.resolve(Response.json(options.event ?? null));
    }
    if (requestUrl.pathname === '/rest/v1/rpc/get_total_event_registration_count') {
      return Promise.resolve(Response.json(options.count ?? 0));
    }
    return Promise.resolve(new Response('Unexpected request', { status: 500 }));
  };

  return {
    calls,
    restore: () => {
      globalThis.fetch = originalFetch;
    },
  };
}

Deno.test('get-public-event validates the slug', async () => {
  await withFunctionEnv(async () => {
    const response = await handleGetPublicEvent(buildRequest({ slug: '   ' }));
    assertEquals(response.status, 400);
  });
});

Deno.test('get-public-event returns null and zero for a missing published event', async () => {
  await withFunctionEnv(async () => {
    const fetchMock = mockFetch({ event: null });
    try {
      const response = await handleGetPublicEvent(buildRequest({ slug: 'not-published' }));
      assertEquals(response.status, 200);
      assertEquals(await response.json(), {
        success: true,
        event: null,
        registration_count: 0,
      });
      assertEquals(fetchMock.calls, ['/rest/v1/events']);
    } finally {
      fetchMock.restore();
    }
  });
});

Deno.test('get-public-event fetches the registration count for a published event', async () => {
  await withFunctionEnv(async () => {
    const event = { id: 'event-1', slug: 'community-day', title: 'Community Day' };
    const fetchMock = mockFetch({ event, count: 23 });
    try {
      const response = await handleGetPublicEvent(buildRequest({ slug: 'community-day' }));
      assertEquals(response.status, 200);
      assertEquals(await response.json(), {
        success: true,
        event,
        registration_count: 23,
      });
      assertEquals(fetchMock.calls, [
        '/rest/v1/events',
        '/rest/v1/rpc/get_total_event_registration_count',
      ]);
    } finally {
      fetchMock.restore();
    }
  });
});

Deno.test('get-public-event maps event query errors to a server error', async () => {
  await withFunctionEnv(async () => {
    const fetchMock = mockFetch({ eventError: true });
    try {
      const response = await handleGetPublicEvent(buildRequest({ slug: 'community-day' }));
      assertEquals(response.status, 500);
      assertEquals((await response.json()).error, 'Failed to fetch event');
    } finally {
      fetchMock.restore();
    }
  });
});

Deno.test(
  'get-public-event gates signed_in_members events behind verified member auth',
  async () => {
    await withFunctionEnv(async () => {
      const signedInEvent = {
        id: 'event-2',
        slug: 'members-retreat',
        title: 'Members Retreat',
        metadata: { public_registration_access: 'signed_in_members' },
      };
      const originalFetch = globalThis.fetch;
      globalThis.fetch = (input) => {
        const url = new URL(input instanceof Request ? input.url : input.toString());
        if (url.pathname === '/rest/v1/events') {
          return Promise.resolve(Response.json(signedInEvent));
        }
        if (url.pathname === '/rest/v1/rpc/get_total_event_registration_count') {
          return Promise.resolve(Response.json(12));
        }
        if (url.pathname === '/auth/v1/user') {
          return Promise.resolve(Response.json({ id: 'auth-1', email: 'member@example.com' }));
        }
        if (url.pathname === '/rest/v1/admins') {
          return Promise.resolve(Response.json(null));
        }
        if (url.pathname === '/rest/v1/users') {
          return Promise.resolve(
            Response.json({ id: 'u-1', member_id: 'MEM-1', email: 'member@example.com' }),
          );
        }
        return Promise.resolve(new Response('Unexpected', { status: 500 }));
      };

      try {
        const unauthRes = await handleGetPublicEvent(buildRequest({ slug: 'members-retreat' }));
        assertEquals(unauthRes.status, 200);
        assertEquals(await unauthRes.json(), {
          success: true,
          event: null,
          registration_count: 0,
          auth_required: true,
          auth_reason: 'unauthenticated',
        });

        const authReq = new Request('https://example.functions/get-public-event', {
          method: 'POST',
          headers: {
            origin: TEST_ORIGIN,
            'content-type': 'application/json',
            authorization: 'Bearer valid-member-jwt',
            'x-forwarded-for': `203.0.113.${++requestNumber}`,
          },
          body: JSON.stringify({ slug: 'members-retreat' }),
        });
        const authRes = await handleGetPublicEvent(authReq);
        assertEquals(authRes.status, 200);
        assertEquals(await authRes.json(), {
          success: true,
          event: signedInEvent,
          registration_count: 12,
        });
      } finally {
        globalThis.fetch = originalFetch;
      }
    });
  },
);
