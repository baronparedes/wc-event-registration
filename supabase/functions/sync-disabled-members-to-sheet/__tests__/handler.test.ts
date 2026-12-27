import { assertEquals } from '@std/assert';

import { handleSyncDisabledMembersToSheet } from '../handler.ts';

const SERVICE_ROLE_KEY = 'test-service-role-key';
const CRON_ROLE_KEY = 'test-cron-role-key';
const TEST_ORIGIN = 'https://app.example.com';

async function generateTestPrivateKeyPem(): Promise<string> {
  const keyPair = await crypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['sign', 'verify'],
  );

  const pkcs8 = await crypto.subtle.exportKey('pkcs8', keyPair.privateKey);
  const bytes = new Uint8Array(pkcs8);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  const base64 = btoa(binary);
  return `-----BEGIN PRIVATE KEY-----\\n${base64}\\n-----END PRIVATE KEY-----`;
}

let cachedPrivateKeyPem: string | null = null;
async function getTestPrivateKeyPem(): Promise<string> {
  if (!cachedPrivateKeyPem) {
    cachedPrivateKeyPem = await generateTestPrivateKeyPem();
  }
  return cachedPrivateKeyPem;
}

const ENV_KEYS = [
  'SUPABASE_URL',
  'SUPABASE_SERVICE_ROLE_KEY',
  'CRON_ROLE_KEY',
  'ALLOWED_ORIGINS',
  'GOOGLE_SERVICE_ACCOUNT_EMAIL',
  'GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY',
  'GOOGLE_SHEETS_SPREADSHEET_ID',
  'GOOGLE_SHEETS_GID',
] as const;

async function withFunctionEnv(
  overrides: Partial<Record<(typeof ENV_KEYS)[number], string | undefined>>,
  run: () => Promise<void>,
) {
  const previous = new Map<string, string | undefined>(
    ENV_KEYS.map((key) => [key, Deno.env.get(key)]),
  );

  const privateKeyPem = await getTestPrivateKeyPem();
  const defaults: Partial<Record<(typeof ENV_KEYS)[number], string>> = {
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY: SERVICE_ROLE_KEY,
    CRON_ROLE_KEY: CRON_ROLE_KEY,
    ALLOWED_ORIGINS: TEST_ORIGIN,
    GOOGLE_SERVICE_ACCOUNT_EMAIL: 'sync-bot@project.iam.gserviceaccount.com',
    GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY: privateKeyPem,
    GOOGLE_SHEETS_SPREADSHEET_ID: 'sheet-id-123',
    GOOGLE_SHEETS_GID: undefined,
  };

  for (const key of ENV_KEYS) {
    const value = key in overrides ? overrides[key] : defaults[key];
    if (value === undefined) Deno.env.delete(key);
    else Deno.env.set(key, value);
  }

  try {
    await run();
  } finally {
    for (const [key, value] of previous) {
      if (value === undefined) Deno.env.delete(key);
      else Deno.env.set(key, value);
    }
  }
}

let requestCounter = 0;

function buildRequest(
  options: { dryRun?: boolean; authToken?: string; cronKey?: string; omitOrigin?: boolean } = {},
) {
  const headers = new Headers({
    'content-type': 'application/json',
    'x-forwarded-for': `198.51.100.${++requestCounter}`,
  });

  if (!options.omitOrigin) {
    headers.set('origin', TEST_ORIGIN);
  }

  if (options.cronKey) {
    headers.set('x-cron-key', options.cronKey);
  } else if (options.authToken) {
    headers.set('authorization', `Bearer ${options.authToken}`);
  }

  return new Request('https://example.functions/sync-disabled-members-to-sheet', {
    method: 'POST',
    headers,
    body: JSON.stringify({ dry_run: options.dryRun === true }),
  });
}

function createAdminAndSheetsFetchMock(options: {
  disabledMembers?: Array<Record<string, unknown>>;
  sheetValues?: string[][];
  batchUpdateStatus?: number;
  onBatchUpdate?: (payload: Record<string, unknown>) => void;
  onAuditLog?: (payload: Record<string, unknown>) => void;
}) {
  return (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    let url: string;
    if (typeof input === 'string') {
      url = input;
    } else if (input instanceof URL) {
      url = input.href;
    } else {
      url = input.url;
    }

    // Supabase Auth getUser
    if (url.includes('/auth/v1/user')) {
      return Promise.resolve(
        new Response(JSON.stringify({ id: 'admin-user-1', email: 'admin@example.com' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      );
    }

    // Supabase RBAC admins + admin_role_permissions
    if (url.includes('/rest/v1/admins')) {
      return Promise.resolve(
        new Response(JSON.stringify({ id: 'admin-row-1', role: 'admin' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      );
    }

    if (url.includes('/rest/v1/admin_role_permissions')) {
      return Promise.resolve(
        new Response(JSON.stringify([{ permission: 'canWriteAdminData' }]), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      );
    }

    // Supabase users query for disabled members
    if (url.includes('/rest/v1/users')) {
      return Promise.resolve(
        new Response(JSON.stringify(options.disabledMembers ?? []), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      );
    }

    if (new URL(url).pathname === '/rest/v1/admin_audit_logs') {
      if (init?.body && typeof init.body === 'string') {
        options.onAuditLog?.(JSON.parse(init.body) as Record<string, unknown>);
      }
      return Promise.resolve(new Response(null, { status: 201 }));
    }

    // Google OAuth token exchange
    if (url.startsWith('https://oauth2.googleapis.com/token')) {
      return Promise.resolve(
        new Response(JSON.stringify({ access_token: 'google-access-token' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      );
    }

    // Google Sheets batchUpdate
    if (url.includes('/values:batchUpdate')) {
      if (init?.body && typeof init.body === 'string') {
        options.onBatchUpdate?.(JSON.parse(init.body) as Record<string, unknown>);
      }
      const status = options.batchUpdateStatus ?? 200;
      if (status !== 200) {
        return Promise.resolve(
          new Response(
            JSON.stringify({ error: { message: 'The caller does not have permission' } }),
            {
              status,
              headers: { 'content-type': 'application/json' },
            },
          ),
        );
      }
      return Promise.resolve(
        new Response(JSON.stringify({ totalUpdatedCells: 1 }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      );
    }

    // Google Sheets values GET
    if (url.includes('/values/')) {
      return Promise.resolve(
        new Response(JSON.stringify({ values: options.sheetValues ?? [] }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      );
    }

    // Google Sheets metadata GET
    if (url.startsWith('https://sheets.googleapis.com/v4/spreadsheets/')) {
      return Promise.resolve(
        new Response(
          JSON.stringify({
            sheets: [{ properties: { sheetId: 0, title: 'Masterlist' } }],
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          },
        ),
      );
    }

    return Promise.resolve(new Response('Not mocked: ' + url, { status: 404 }));
  };
}

Deno.test('handleSyncDisabledMembersToSheet rejects unauthenticated requests', async () => {
  await withFunctionEnv({}, async () => {
    const response = await handleSyncDisabledMembersToSheet(buildRequest({ dryRun: true }));
    assertEquals(response.status, 401);
  });
});

Deno.test(
  'handleSyncDisabledMembersToSheet returns preview payload in dry_run mode without writing',
  async () => {
    await withFunctionEnv({}, async () => {
      let batchUpdateCalled = false;
      const originalFetch = globalThis.fetch;
      globalThis.fetch = createAdminAndSheetsFetchMock({
        disabledMembers: [
          {
            id: 'u-1',
            member_id: 'RFID-100',
            first_name: 'Juan',
            last_name: 'Dela Cruz',
            nickname: 'Johnny',
            email: 'juan@example.com',
          },
          {
            id: 'u-2',
            member_id: 'RFID-200',
            first_name: 'Maria',
            last_name: 'Santos',
            nickname: 'Mia',
            email: null,
          },
        ],
        sheetValues: [
          ['RFID', 'Firstname', 'Surname'],
          ['RFID-100', 'Juan', 'Dela Cruz'],
          ['RFID-200_deleted', 'Maria', 'Santos'],
        ],
        onBatchUpdate: () => {
          batchUpdateCalled = true;
        },
      });

      try {
        const response = await handleSyncDisabledMembersToSheet(
          buildRequest({ dryRun: true, authToken: 'valid-admin-jwt' }),
        );
        assertEquals(response.status, 200);
        assertEquals(batchUpdateCalled, false);

        const body = await response.json();
        assertEquals(body.dry_run, true);
        assertEquals(body.sheet_title, 'Masterlist');
        assertEquals(body.summary.to_update_count, 1);
        assertEquals(body.summary.already_marked_count, 1);
        assertEquals(body.summary.not_found_count, 0);
        assertEquals(body.rows[0].next_rfid, 'RFID-100_deleted');
      } finally {
        globalThis.fetch = originalFetch;
      }
    });
  },
);

Deno.test(
  'handleSyncDisabledMembersToSheet batch updates matching RFID cells on execution',
  async () => {
    await withFunctionEnv({}, async () => {
      let capturedPayload: Record<string, unknown> | null = null;
      let capturedAudit: Record<string, unknown> | null = null;
      const originalFetch = globalThis.fetch;
      globalThis.fetch = createAdminAndSheetsFetchMock({
        disabledMembers: [
          {
            id: 'u-1',
            member_id: 'RFID-100',
            first_name: 'Juan',
            last_name: 'Dela Cruz',
            nickname: 'Johnny',
            email: 'juan@example.com',
          },
        ],
        sheetValues: [
          ['RFID', 'Firstname', 'Surname'],
          ['RFID-100', 'Juan', 'Dela Cruz'],
        ],
        onBatchUpdate: (payload) => {
          capturedPayload = payload;
        },
        onAuditLog: (payload) => {
          capturedAudit = payload;
        },
      });

      try {
        const response = await handleSyncDisabledMembersToSheet(
          buildRequest({ dryRun: false, authToken: 'valid-admin-jwt' }),
        );
        assertEquals(response.status, 200);

        const body = await response.json();
        assertEquals(body.dry_run, false);
        assertEquals(body.updated_count, 1);
        assertEquals(body.updated_rows.length, 1);
        assertEquals(capturedPayload, {
          valueInputOption: 'RAW',
          data: [
            {
              range: "'Masterlist'!A2",
              majorDimension: 'ROWS',
              values: [['RFID-100_deleted']],
            },
          ],
        });
        assertEquals(
          (capturedAudit as Record<string, unknown> | null)?.action,
          'sync_disabled_members_to_sheet',
        );
        assertEquals((capturedAudit as Record<string, unknown> | null)?.source, 'edge_function');
      } finally {
        globalThis.fetch = originalFetch;
      }
    });
  },
);

Deno.test(
  'handleSyncDisabledMembersToSheet returns clear error when service account lacks Editor permission (403)',
  async () => {
    await withFunctionEnv({}, async () => {
      const originalFetch = globalThis.fetch;
      globalThis.fetch = createAdminAndSheetsFetchMock({
        disabledMembers: [
          {
            id: 'u-1',
            member_id: 'RFID-100',
            first_name: 'Juan',
            last_name: 'Dela Cruz',
            nickname: 'Johnny',
            email: null,
          },
        ],
        sheetValues: [
          ['RFID', 'Firstname', 'Surname'],
          ['RFID-100', 'Juan', 'Dela Cruz'],
        ],
        batchUpdateStatus: 403,
      });

      try {
        const response = await handleSyncDisabledMembersToSheet(
          buildRequest({ dryRun: false, authToken: 'valid-admin-jwt' }),
        );
        assertEquals(response.status, 500);
        const body = await response.json();
        assertEquals(
          body.error.includes('Editor access'),
          true,
          `Expected Editor access hint, got: ${body.error}`,
        );
      } finally {
        globalThis.fetch = originalFetch;
      }
    });
  },
);

Deno.test(
  'handleSyncDisabledMembersToSheet accepts valid X-Cron-Key without Origin header',
  async () => {
    await withFunctionEnv({}, async () => {
      let capturedPayload: Record<string, unknown> | null = null;
      const originalFetch = globalThis.fetch;
      globalThis.fetch = createAdminAndSheetsFetchMock({
        disabledMembers: [
          {
            id: 'u-1',
            member_id: 'RFID-100',
            first_name: 'Juan',
            last_name: 'Dela Cruz',
            nickname: 'Johnny',
            email: null,
          },
        ],
        sheetValues: [
          ['RFID', 'Firstname', 'Surname'],
          ['RFID-100', 'Juan', 'Dela Cruz'],
        ],
        onBatchUpdate: (payload) => {
          capturedPayload = payload;
        },
      });

      try {
        const response = await handleSyncDisabledMembersToSheet(
          buildRequest({ dryRun: false, cronKey: CRON_ROLE_KEY, omitOrigin: true }),
        );
        assertEquals(response.status, 200);
        const body = await response.json();
        assertEquals(body.updated_count, 1);
        assertEquals(capturedPayload !== null, true);
      } finally {
        globalThis.fetch = originalFetch;
      }
    });
  },
);

Deno.test('handleSyncDisabledMembersToSheet rejects invalid X-Cron-Key', async () => {
  await withFunctionEnv({}, async () => {
    const response = await handleSyncDisabledMembersToSheet(
      buildRequest({ dryRun: false, cronKey: 'wrong-cron-key', omitOrigin: true }),
    );
    assertEquals(response.status, 401);
  });
});
