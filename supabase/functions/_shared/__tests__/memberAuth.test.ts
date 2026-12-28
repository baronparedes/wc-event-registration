import { assertEquals } from '@std/assert';
import { createClient } from '@supabase/supabase-js';

import type { Database } from '../database.types.ts';
import {
  isSignedInMembersOnlyEvent,
  isSignedInMembersOnlyForm,
  resolveVerifiedMember,
} from '../memberAuth.ts';

function createTestClient() {
  return createClient<Database>('https://example.supabase.co', 'test-service-role-key', {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

function buildReq(token?: string) {
  const headers = new Headers();
  if (token) {
    headers.set('authorization', `Bearer ${token}`);
  }
  return new Request('https://example.functions/test', { method: 'POST', headers });
}

Deno.test(
  'isSignedInMembersOnlyForm and isSignedInMembersOnlyEvent detect signed_in_members',
  () => {
    assertEquals(isSignedInMembersOnlyForm({ audience: 'signed_in_members' }), true);
    assertEquals(isSignedInMembersOnlyForm({ audience: 'members' }), false);
    assertEquals(isSignedInMembersOnlyForm(null), false);

    assertEquals(
      isSignedInMembersOnlyEvent({ metadata: { public_registration_access: 'signed_in_members' } }),
      true,
    );
    assertEquals(
      isSignedInMembersOnlyEvent({ metadata: { public_registration_access: 'members' } }),
      false,
    );
    assertEquals(isSignedInMembersOnlyEvent({ metadata: null }), false);
  },
);

Deno.test(
  'resolveVerifiedMember returns unauthenticated when no bearer token is present',
  async () => {
    const result = await resolveVerifiedMember(buildReq(), createTestClient());
    assertEquals(result, { isVerifiedMember: false, authReason: 'unauthenticated' });
  },
);

Deno.test('resolveVerifiedMember returns unauthenticated when auth token is invalid', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = () =>
    Promise.resolve(Response.json({ message: 'Invalid JWT' }, { status: 401 }));
  try {
    const result = await resolveVerifiedMember(buildReq('bad-token'), createTestClient());
    assertEquals(result, { isVerifiedMember: false, authReason: 'unauthenticated' });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

Deno.test('resolveVerifiedMember rejects kiosk sessions', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (input) => {
    const url = new URL(input instanceof Request ? input.url : input.toString());
    if (url.pathname === '/auth/v1/user') {
      return Promise.resolve(Response.json({ id: 'auth-kiosk', email: 'kiosk@example.com' }));
    }
    if (url.pathname === '/rest/v1/admins') {
      return Promise.resolve(Response.json({ role: 'kiosk' }));
    }
    return Promise.resolve(new Response('Unexpected', { status: 500 }));
  };
  try {
    const result = await resolveVerifiedMember(buildReq('kiosk-jwt'), createTestClient());
    assertEquals(result, { isVerifiedMember: false, authReason: 'kiosk' });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

Deno.test(
  'resolveVerifiedMember returns not_a_member when signed-in user has no linked member profile',
  async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (input) => {
      const url = new URL(input instanceof Request ? input.url : input.toString());
      if (url.pathname === '/auth/v1/user') {
        return Promise.resolve(Response.json({ id: 'auth-1', email: 'guest@example.com' }));
      }
      if (url.pathname === '/rest/v1/admins') {
        return Promise.resolve(Response.json(null));
      }
      if (url.pathname === '/rest/v1/users') {
        return Promise.resolve(Response.json(null));
      }
      return Promise.resolve(new Response('Unexpected', { status: 500 }));
    };
    try {
      const result = await resolveVerifiedMember(buildReq('guest-jwt'), createTestClient());
      assertEquals(result, { isVerifiedMember: false, authReason: 'not_a_member' });
    } finally {
      globalThis.fetch = originalFetch;
    }
  },
);

Deno.test(
  'resolveVerifiedMember returns verified member details for signed-in non-kiosk member',
  async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (input) => {
      const url = new URL(input instanceof Request ? input.url : input.toString());
      if (url.pathname === '/auth/v1/user') {
        return Promise.resolve(Response.json({ id: 'auth-member', email: 'Member@Example.com' }));
      }
      if (url.pathname === '/rest/v1/admins') {
        return Promise.resolve(Response.json(null));
      }
      if (url.pathname === '/rest/v1/users') {
        return Promise.resolve(
          Response.json({ id: 'user-1', member_id: 'MEM-100', email: 'member@example.com' }),
        );
      }
      return Promise.resolve(new Response('Unexpected', { status: 500 }));
    };
    try {
      const result = await resolveVerifiedMember(buildReq('member-jwt'), createTestClient());
      assertEquals(result, {
        isVerifiedMember: true,
        authUserId: 'auth-member',
        userId: 'user-1',
        memberId: 'MEM-100',
        email: 'member@example.com',
      });
    } finally {
      globalThis.fetch = originalFetch;
    }
  },
);
