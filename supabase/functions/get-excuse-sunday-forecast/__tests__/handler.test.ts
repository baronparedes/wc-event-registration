import { assertEquals } from '@std/assert';

import { createMemberLookupToken } from '@/shared/memberLookupToken.ts';

import { type GetExcuseSundayForecastResponse, handleGetExcuseSundayForecast } from '../handler.ts';

const ORIGIN = 'https://app.example.com';
const USER_1 = '11111111-1111-4111-8111-111111111111';
const USER_2 = '22222222-2222-4222-8222-222222222222';
const USER_3 = '33333333-3333-4333-8333-333333333333';
const USER_4 = '44444444-4444-4444-8444-444444444444';
const TOKEN_SECRET = 'test-token-secret-must-be-long-enough-32-chars';
let requestNumber = 0;

async function withEnv(run: () => Promise<void>) {
  const names = [
    'SUPABASE_URL',
    'SUPABASE_SERVICE_ROLE_KEY',
    'ALLOWED_ORIGINS',
    'EDGE_TOKEN_ENCRYPTION_SECRET',
  ];
  const previous = new Map(names.map((name) => [name, Deno.env.get(name)]));
  Deno.env.set('SUPABASE_URL', 'https://example.supabase.co');
  Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'test-service-role-key');
  Deno.env.set('ALLOWED_ORIGINS', ORIGIN);
  Deno.env.set('EDGE_TOKEN_ENCRYPTION_SECRET', TOKEN_SECRET);
  try {
    await run();
  } finally {
    for (const [name, value] of previous) {
      if (value === undefined) Deno.env.delete(name);
      else Deno.env.set(name, value);
    }
  }
}

function request(body: unknown, authHeader?: string) {
  const headers: Record<string, string> = {
    origin: ORIGIN,
    'content-type': 'application/json',
    'x-forwarded-for': `203.0.113.${++requestNumber}`,
  };
  if (authHeader) {
    headers.authorization = authHeader;
  }
  return new Request('https://example.functions/get-excuse-sunday-forecast', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
}

function mockFetch(
  options: {
    resolvedUser?: unknown;
    authUser?: { id: string; email?: string } | null;
    activeUsers?: unknown[];
    excuses?: unknown[];
    stats?: unknown[];
    appSettings?: Record<string, unknown>;
  } = {},
) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (input) => {
    const url = new URL(input instanceof Request ? input.url : input.toString());

    if (url.pathname === '/auth/v1/user') {
      if (!options.authUser) {
        return Promise.resolve(Response.json({ message: 'Invalid JWT' }, { status: 401 }));
      }
      return Promise.resolve(Response.json(options.authUser));
    }

    if (url.pathname === '/rest/v1/app_settings') {
      const keyParam = url.searchParams.get('key') ?? '';
      const key = keyParam.replace(/^eq\./, '');
      const settingValue = options.appSettings?.[key];
      if (settingValue !== undefined) {
        return Promise.resolve(Response.json({ value: settingValue }));
      }
      return Promise.resolve(Response.json(null));
    }

    if (url.pathname === '/rest/v1/users') {
      const select = url.searchParams.get('select') ?? '';
      if (select.includes('is_active')) {
        return Promise.resolve(
          Response.json(
            options.resolvedUser === undefined
              ? {
                  id: USER_1,
                  role: 'Usher',
                  metadata: { first_sunday: '9AM, 12NN' },
                  is_active: true,
                }
              : options.resolvedUser,
          ),
        );
      }
      return Promise.resolve(Response.json(options.activeUsers ?? []));
    }

    if (url.pathname === '/rest/v1/service_excuse_sundays') {
      return Promise.resolve(Response.json(options.excuses ?? []));
    }

    if (url.pathname === '/rest/v1/rpc/get_commitment_dashboard_stats') {
      return Promise.resolve(Response.json(options.stats ?? []));
    }

    return Promise.resolve(new Response(`Unexpected request: ${url.pathname}`, { status: 500 }));
  };

  return {
    restore: () => {
      globalThis.fetch = originalFetch;
    },
  };
}

Deno.test(
  'get-excuse-sunday-forecast rejects unauthenticated requests and invalid dates',
  async () => {
    await withEnv(async () => {
      const fetchMock = mockFetch();
      try {
        // Missing token and auth header (even if raw member_id is passed)
        const res1 = await handleGetExcuseSundayForecast(
          request({ member_id: 'MEM-1001', request_date: '2026-12-06' }),
        );
        assertEquals(res1.status, 401);

        // Invalid member_token
        const res2 = await handleGetExcuseSundayForecast(
          request({ member_token: 'mlt2.invalid.token', request_date: '2026-12-06' }),
        );
        assertEquals(res2.status, 400);

        // Non-Sunday date (Monday Dec 7, 2026)
        const token = await createMemberLookupToken('MEM-1001', TOKEN_SECRET);
        const res3 = await handleGetExcuseSundayForecast(
          request({ member_token: token, request_date: '2026-12-07' }),
        );
        assertEquals(res3.status, 400);
      } finally {
        fetchMock.restore();
      }
    });
  },
);

Deno.test(
  'get-excuse-sunday-forecast returns commitments-only payload when request_date is omitted',
  async () => {
    await withEnv(async () => {
      const memberToken = await createMemberLookupToken('MEM-1001', TOKEN_SECRET);
      const fetchMock = mockFetch({
        resolvedUser: {
          id: USER_1,
          role: 'Usher',
          metadata: { first_sunday: '9AM, 12NN', third_sunday: '3PM' },
          is_active: true,
        },
      });
      try {
        const res = await handleGetExcuseSundayForecast(request({ member_token: memberToken }));
        assertEquals(res.status, 200);

        const body = (await res.json()) as GetExcuseSundayForecastResponse;
        assertEquals(body.success, true);
        assertEquals(body.hasAnyCommitments, true);
        assertEquals(body.memberCommitments, {
          first_sunday: ['9AM', '12NN'],
          second_sunday: [],
          third_sunday: ['3PM'],
          fourth_sunday: [],
          fifth_sunday: [],
        });
        assertEquals(body.slots, undefined);
      } finally {
        fetchMock.restore();
      }
    });
  },
);

Deno.test(
  'get-excuse-sunday-forecast computes role-scoped forecast and projected-if-excused impact',
  async () => {
    await withEnv(async () => {
      const memberToken = await createMemberLookupToken('MEM-1001', TOKEN_SECRET);
      const fetchMock = mockFetch({
        resolvedUser: {
          id: USER_1,
          role: 'Usher',
          metadata: { first_sunday: '9AM, 12NN' },
          is_active: true,
        },
        appSettings: {
          service_staffing_targets: {
            '9AM': { Usher: 3, 'Prayer Coach': 5 },
            '12NN': { Usher: 2, 'Prayer Coach': 5 },
            '3PM': { Usher: 2, 'Prayer Coach': 5 },
          },
          forecast_confidence_thresholds: {
            solid: 0.7,
            moderate: 0.4,
            default_turnup_rate: 0.8,
          },
        },
        activeUsers: [
          {
            id: USER_1,
            role: 'Usher',
            metadata: { first_sunday: '9AM, 12NN' },
          },
          {
            id: USER_2,
            role: 'Usher / OIC',
            metadata: { first_sunday: '9AM, 12NN' },
          },
          {
            id: USER_3,
            role: 'Usher',
            metadata: { first_sunday: '9AM' },
          },
          {
            id: USER_4,
            role: 'Prayer Coach',
            metadata: { first_sunday: '9AM, 12NN, 3PM' },
          },
        ],
        excuses: [
          {
            user_id: USER_3,
            services: ['9AM'],
            services_str: '9AM',
          },
          {
            user_id: USER_1,
            services: ['12NN'],
            services_str: '12NN',
          },
        ],
        stats: [
          { user_id: USER_1, committed: 4, attended: 4, excused: 0, total_count: 2 },
          { user_id: USER_2, committed: 4, attended: 4, excused: 0, total_count: 2 },
        ],
      });

      try {
        const res = await handleGetExcuseSundayForecast(
          request({ member_token: memberToken, request_date: '2026-12-06' }),
        );
        assertEquals(res.status, 200);

        const body = (await res.json()) as GetExcuseSundayForecastResponse;
        assertEquals(body.success, true);
        assertEquals(body.requestDate, '2026-12-06');
        assertEquals(body.ordinalLabel, '1st Sunday');
        assertEquals(body.roleLabel, 'Usher');
        assertEquals(body.isRoleFiltered, true);
        assertEquals(body.hasAnyCommitments, true);

        const slot9am = body.slots!.find((s) => s.slot === '9AM')!;
        assertEquals(slot9am.target, 3);
        assertEquals(slot9am.scheduled, 3);
        assertEquals(slot9am.excused, 1);
        assertEquals(slot9am.expectedTurnup, 2);
        assertEquals(slot9am.deficit, 1);
        assertEquals(slot9am.projectedExpectedTurnupIfExcused, 1);
        assertEquals(slot9am.projectedDeficitIfExcused, 2);

        const slot12nn = body.slots!.find((s) => s.slot === '12NN')!;
        assertEquals(slot12nn.isMemberAlreadyExcused, true);
        assertEquals(slot12nn.projectedExpectedTurnupIfExcused, 1);
      } finally {
        fetchMock.restore();
      }
    });
  },
);

Deno.test(
  'get-excuse-sunday-forecast supports verified Bearer JWT and falls back to All Roles for non-staffed role',
  async () => {
    await withEnv(async () => {
      const fetchMock = mockFetch({
        authUser: { id: USER_1, email: 'oic@example.com' },
        resolvedUser: {
          id: USER_1,
          role: 'OIC',
          metadata: { second_sunday: '9AM' },
          is_active: true,
        },
        appSettings: {
          service_staffing_targets: {
            '9AM': { Usher: 2, 'Prayer Coach': 3 },
            '12NN': { Usher: 2, 'Prayer Coach': 3 },
            '3PM': { Usher: 2, 'Prayer Coach': 3 },
          },
        },
        activeUsers: [
          { id: USER_1, role: 'OIC', metadata: { second_sunday: '9AM' } },
          { id: USER_2, role: 'Usher', metadata: { second_sunday: '9AM' } },
          { id: USER_3, role: 'Prayer Coach', metadata: { second_sunday: '9AM' } },
        ],
        stats: [
          { user_id: USER_2, committed: 2, attended: 2, excused: 0, total_count: 2 },
          { user_id: USER_3, committed: 2, attended: 2, excused: 0, total_count: 2 },
        ],
      });

      try {
        const res = await handleGetExcuseSundayForecast(
          request({ request_date: '2026-12-13' }, 'Bearer valid-jwt-token'),
        );
        assertEquals(res.status, 200);

        const body = (await res.json()) as GetExcuseSundayForecastResponse;
        assertEquals(body.ordinalLabel, '2nd Sunday');
        assertEquals(body.roleLabel, 'All Roles');
        assertEquals(body.isRoleFiltered, false);
        assertEquals(body.slots!.find((s) => s.slot === '9AM')!.target, 5);
      } finally {
        fetchMock.restore();
      }
    });
  },
);
