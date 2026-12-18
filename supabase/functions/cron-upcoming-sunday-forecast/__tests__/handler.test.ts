import { assertEquals } from '@std/assert';

import { normalizeStaffingRole, parseSlotTokens, resolveUpcomingSundayDate } from '../forecast.ts';
import {
  buildDeterministicFallbackBrief,
  getForecastSystemPrompt,
  getForecastUserPrompt,
  parseForecastBriefResponse,
} from '../prompt.ts';
import type { ComputedUpcomingSundayForecast } from '../types.ts';

const ORIGIN = 'https://app.example.com';

async function withEnv(
  options: {
    cronKey?: string;
    apiKey?: string;
    onFetch?: (url: URL, init?: RequestInit) => void;
  } = {},
  run: (handle: (req: Request) => Promise<Response>) => Promise<void>,
) {
  const names = [
    'SUPABASE_URL',
    'SUPABASE_SERVICE_ROLE_KEY',
    'ALLOWED_ORIGINS',
    'GOOGLE_API_KEY',
    'GOOGLE_GENERATIVE_AI_API_KEY',
    'CRON_ROLE_KEY',
  ];
  const previous = new Map(names.map((name) => [name, Deno.env.get(name)]));

  Deno.env.set('SUPABASE_URL', 'https://example.supabase.co');
  Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'test-service-role-key');
  Deno.env.set('ALLOWED_ORIGINS', ORIGIN);
  Deno.env.set('CRON_ROLE_KEY', options.cronKey ?? 'valid-cron-key');

  if (options.apiKey !== undefined) {
    Deno.env.set('GOOGLE_API_KEY', options.apiKey);
  } else {
    Deno.env.delete('GOOGLE_API_KEY');
    Deno.env.delete('GOOGLE_GENERATIVE_AI_API_KEY');
  }

  const originalFetch = globalThis.fetch;
  globalThis.fetch = (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input.toString());
    options.onFetch?.(url, init);

    if (url.pathname === '/rest/v1/app_settings') {
      const keyFilter = url.searchParams.get('key') ?? '';
      if (keyFilter.includes('upcoming_sunday_forecast_config')) {
        return Promise.resolve(Response.json({ value: { recipient_roles: ['OIC'] } }));
      }
      return Promise.resolve(Response.json(null));
    }

    if (url.pathname === '/rest/v1/users') {
      const select = url.searchParams.get('select') ?? '';
      if (select.includes('email')) {
        return Promise.resolve(
          Response.json([
            { email: 'oic1@example.com', role: 'OIC' },
            { email: 'usher1@example.com', role: 'Usher' },
          ]),
        );
      }
      return Promise.resolve(
        Response.json([
          {
            id: 'u-1',
            first_name: 'Maria',
            last_name: 'Santos',
            nickname: null,
            role: 'Usher',
            metadata: { third_sunday: '9AM, 12NN' },
          },
          {
            id: 'u-2',
            first_name: 'Pedro',
            last_name: 'Reyes',
            nickname: null,
            role: 'Prayer Coach',
            metadata: { third_sunday: '9AM' },
          },
          {
            id: 'u-3',
            first_name: 'Juan',
            last_name: 'Dela Cruz',
            nickname: null,
            role: 'Usher',
            metadata: { third_sunday: '9AM' },
          },
        ]),
      );
    }

    if (url.pathname === '/rest/v1/service_excuse_sundays') {
      return Promise.resolve(
        Response.json([
          {
            user_id: 'u-3',
            services: ['9AM'],
            services_str: '9AM',
          },
        ]),
      );
    }

    if (url.pathname === '/rest/v1/rpc/get_commitment_dashboard_stats') {
      return Promise.resolve(
        Response.json([
          { user_id: 'u-1', committed: 10, attended: 9, excused: 0, total_count: 2 },
          { user_id: 'u-2', committed: 10, attended: 3, excused: 0, total_count: 2 },
        ]),
      );
    }

    if (url.pathname === '/rest/v1/rpc/broadcast_app_notification') {
      return Promise.resolve(Response.json('notif-123'));
    }

    if (url.pathname === '/rest/v1/app_notification_recipients') {
      return Promise.resolve(Response.json([]));
    }

    if (url.pathname === '/rest/v1/admins') {
      return Promise.resolve(Response.json([]));
    }

    if (url.pathname === '/rest/v1/rpc/enqueue_email_notification') {
      return Promise.resolve(Response.json(1));
    }

    if (url.pathname === '/rest/v1/rpc/trigger_email_queue_processor') {
      return Promise.resolve(Response.json(null));
    }

    if (url.pathname === '/rest/v1/rpc/check_rate_limit') {
      return Promise.resolve(
        Response.json({ allowed: true, remaining: 9, retry_after_seconds: 0 }),
      );
    }

    return Promise.resolve(Response.json({}));
  };

  try {
    const mod = await import(`../handler.ts?test=${Date.now()}-${Math.random()}`);
    await run(mod.handleCronUpcomingSundayForecast);
  } finally {
    globalThis.fetch = originalFetch;
    for (const [name, value] of previous.entries()) {
      if (value === undefined) {
        Deno.env.delete(name);
      } else {
        Deno.env.set(name, value);
      }
    }
  }
}

Deno.test('resolveUpcomingSundayDate resolves upcoming Sunday in Asia/Manila', () => {
  // Friday 2026-12-18 09:00 Asia/Manila == 2026-12-18 01:00 UTC -> Sunday 2026-12-20
  const fridayMs = Date.UTC(2026, 11, 18, 1, 0, 0);
  assertEquals(resolveUpcomingSundayDate(undefined, fridayMs), '2026-12-20');

  // Sunday 2026-12-20 09:00 Asia/Manila -> same Sunday 2026-12-20
  const sundayMs = Date.UTC(2026, 11, 20, 1, 0, 0);
  assertEquals(resolveUpcomingSundayDate(undefined, sundayMs), '2026-12-20');

  // Explicit override
  assertEquals(resolveUpcomingSundayDate('2026-12-27', fridayMs), '2026-12-27');
});

Deno.test('parseSlotTokens and normalizeStaffingRole normalize inputs accurately', () => {
  assertEquals(Array.from(parseSlotTokens('9AM, 12:00 NN; 3pm')), ['9AM', '12NN', '3PM']);
  assertEquals(Array.from(parseSlotTokens('ALL', true)), ['9AM', '12NN', '3PM']);
  assertEquals(normalizeStaffingRole('PC / Volunteer'), 'Prayer Coach');
  assertEquals(normalizeStaffingRole('BKRM Support'), 'Backroom Support');
  assertEquals(normalizeStaffingRole('OIC'), 'OIC');
});

Deno.test(
  'parseForecastBriefResponse parses valid JSON and falls back cleanly on invalid text',
  () => {
    const sampleForecast: ComputedUpcomingSundayForecast = {
      sundayDate: '2026-12-20',
      ordinalLabel: '3rd Sunday',
      overallTurnupRate: 75,
      totalScheduled: 40,
      totalExcused: 4,
      totalActivePool: 36,
      totalExpected: 27,
      slots: [
        {
          slot: '9AM',
          slotLabel: '9:00 AM',
          scheduled: 40,
          excused: 4,
          activePool: 36,
          expectedTurnup: 27,
          expectedTurnupPct: 75,
          solidCount: 25,
          moderateCount: 7,
          atRiskCount: 4,
        },
      ],
      roleDeficits: [
        {
          slot: '9AM',
          slotLabel: '9:00 AM',
          role: 'Usher',
          target: 17,
          expectedTurnup: 14,
          deficit: 3,
        },
        {
          slot: '3PM',
          slotLabel: '3:00 PM',
          role: 'Prayer Coach',
          target: 60,
          expectedTurnup: 52,
          deficit: 8,
        },
      ],
    };

    const parsed = parseForecastBriefResponse(
      '```json\n{"summary":"Ready for Sunday.","keyHighlights":["Top gap: Prayer Coach"]}\n```',
      sampleForecast,
    );
    assertEquals(parsed.usedAi, true);
    assertEquals(parsed.summary, 'Ready for Sunday.');
    assertEquals(parsed.keyHighlights, ['Top gap: Prayer Coach']);

    const fallback = buildDeterministicFallbackBrief(sampleForecast);
    assertEquals(fallback.usedAi, false);
    assertEquals(fallback.summary.includes('3:00 PM Prayer Coach (needs 8 more)'), true);
    assertEquals(
      fallback.keyHighlights.some((h) => h.includes('Infrequent')),
      true,
    );
    assertEquals(
      fallback.keyHighlights.some((h) => h.includes('At-Risk') || h.includes('At Risk')),
      false,
    );

    const systemPrompt = getForecastSystemPrompt();
    assertEquals(systemPrompt.includes('"Regular", "Occasional", and "Infrequent"'), true);
    assertEquals(systemPrompt.includes('NEVER use "Solid", "Moderate", or "At Risk"'), true);

    const userPrompt = getForecastUserPrompt(sampleForecast);
    assertEquals(userPrompt.includes('Regular=25, Occasional=7, Infrequent=4'), true);
    assertEquals(userPrompt.includes('Solid='), false);
    assertEquals(userPrompt.includes('AtRisk='), false);
  },
);

Deno.test('handleCronUpcomingSundayForecast rejects unauthorized requests', async () => {
  await withEnv({}, async (handle) => {
    const req = new Request(
      'https://example.supabase.co/functions/v1/cron-upcoming-sunday-forecast',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sunday_date: '2026-12-20' }),
      },
    );
    const res = await handle(req);
    assertEquals(res.status, 401);
  });
});

Deno.test('handleCronUpcomingSundayForecast rejects non-Sunday sunday_date', async () => {
  await withEnv({}, async (handle) => {
    const req = new Request(
      'https://example.supabase.co/functions/v1/cron-upcoming-sunday-forecast',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Cron-Key': 'valid-cron-key',
        },
        body: JSON.stringify({ sunday_date: '2026-12-18' }), // Friday, not Sunday
      },
    );
    const res = await handle(req);
    assertEquals(res.status, 400);
  });
});

Deno.test('handleCronUpcomingSundayForecast computes forecast and dispatches to OICs', async () => {
  const calledPaths: string[] = [];
  let broadcastPayload: Record<string, unknown> | null = null;
  let enqueuedEmailPayload: Record<string, unknown> | null = null;

  await withEnv(
    {
      onFetch: (url, init) => {
        calledPaths.push(url.pathname);
        if (typeof init?.body === 'string') {
          if (url.pathname === '/rest/v1/rpc/broadcast_app_notification') {
            broadcastPayload = JSON.parse(init.body) as Record<string, unknown>;
          } else if (url.pathname === '/rest/v1/rpc/enqueue_email_notification') {
            enqueuedEmailPayload = JSON.parse(init.body) as Record<string, unknown>;
          }
        }
      },
    },
    async (handle) => {
      const req = new Request(
        'https://example.supabase.co/functions/v1/cron-upcoming-sunday-forecast',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Cron-Key': 'valid-cron-key',
          },
          body: JSON.stringify({ sunday_date: '2026-12-20' }),
        },
      );

      const res = await handle(req);
      assertEquals(res.status, 200);
      const body = await res.json();

      assertEquals(body.success, true);
      assertEquals(body.forecast.sundayDate, '2026-12-20');
      assertEquals(body.forecast.ordinalLabel, '3rd Sunday');
      // 9AM: u-1 (0.9 solid), u-2 (0.3 at-risk), u-3 (excused) -> 3 scheduled, 1 excused, 2 active, 1.2 expected
      // 12NN: u-1 (0.9 solid) -> 1 scheduled, 0 excused, 1 active, 0.9 expected
      assertEquals(body.forecast.totalScheduled, 4);
      assertEquals(body.forecast.totalExcused, 1);
      assertEquals(body.forecast.totalActivePool, 3);
      assertEquals(body.forecast.slots[0].volunteers.length, 3);
      assertEquals(body.forecast.slots[0].volunteers[0].fullName, 'Maria Santos');
      assertEquals(body.forecast.slots[0].volunteers[0].confidenceTier, 'Regular');
      assertEquals(body.forecast.slots[0].volunteers[1].fullName, 'Juan Dela Cruz');
      assertEquals(body.forecast.slots[0].volunteers[1].confidenceTier, 'Excused');
      // Role deficits are ordered chronologically (9AM -> 12NN -> 3PM) and by configured volunteer role order
      const deficitSlots = body.forecast.roleDeficits.map((d: { slot: string }) => d.slot);
      const first12nn = deficitSlots.indexOf('12NN');
      const first3pm = deficitSlots.indexOf('3PM');
      assertEquals(deficitSlots[0], '9AM');
      assertEquals(first12nn > 0 && first3pm > first12nn, true);
      const nineAmRoles = body.forecast.roleDeficits
        .filter((d: { slot: string }) => d.slot === '9AM')
        .map((d: { role: string }) => d.role);
      assertEquals(nineAmRoles, [
        'Usher',
        'Backroom Support',
        'Prayer Coach',
        'IMT Support',
        'VMT Support',
      ]);
      // Push / in-app broadcast still surfaces the single largest shortage (3:00 PM Prayer Coach: -60)
      assertEquals(
        String(broadcastPayload?.p_message ?? '').includes('Top gap: 3:00 PM Prayer Coach (-60).'),
        true,
      );
      // Enqueued email metadata carries chronologically grouped Staffing Watchlist HTML without nested <ul>
      const queuedPayload = (enqueuedEmailPayload?.payload ?? {}) as Record<string, unknown>;
      const emailMetadata = (queuedPayload.metadata ?? {}) as Record<string, unknown>;
      const deficitHtml = String(emailMetadata.deficit_summary_html ?? '');
      const htmlIdx9am = deficitHtml.indexOf('9:00 AM');
      const htmlIdx12nn = deficitHtml.indexOf('12:00 NN');
      const htmlIdx3pm = deficitHtml.indexOf('3:00 PM');
      assertEquals(htmlIdx9am >= 0 && htmlIdx12nn > htmlIdx9am && htmlIdx3pm > htmlIdx12nn, true);
      assertEquals(/<ul\b[^>]*>\s*<ul\b/i.test(String(queuedPayload.html ?? '')), false);
      assertEquals(body.broadcastId, 'notif-123');
      assertEquals(body.emailDeliveries, 1);
      assertEquals(body.brief.usedAi, false);
      assertEquals(calledPaths.includes('/rest/v1/rpc/broadcast_app_notification'), true);
      assertEquals(calledPaths.includes('/rest/v1/rpc/enqueue_email_notification'), true);
    },
  );
});
