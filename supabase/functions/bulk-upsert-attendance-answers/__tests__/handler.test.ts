import { assertEquals } from '@std/assert';

import { handleBulkUpsertAttendanceAnswers } from '../handler.ts';

const TEST_ORIGIN = 'https://app.example.com';
const EVENT_ID = '11111111-1111-4111-8111-111111111111';
const REG_ID = '22222222-2222-4222-8222-222222222222';
const FIELD_ID = '33333333-3333-4333-8333-333333333333';

async function withFunctionEnv(run: () => Promise<void>) {
  const names = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'ALLOWED_ORIGINS'];
  const previous = new Map(names.map((name) => [name, Deno.env.get(name)]));
  Deno.env.set('SUPABASE_URL', 'https://example.supabase.co');
  Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'test-service-role-key');
  Deno.env.set('ALLOWED_ORIGINS', TEST_ORIGIN);
  try {
    await run();
  } finally {
    for (const [name, value] of previous) {
      if (value === undefined) Deno.env.delete(name);
      else Deno.env.set(name, value);
    }
  }
}

function buildRequest(body: unknown, authenticated = true) {
  const headers = new Headers({ origin: TEST_ORIGIN, 'content-type': 'application/json' });
  if (authenticated) headers.set('authorization', 'Bearer admin-access-token');
  return new Request('https://example.functions/bulk-upsert-attendance-answers', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
}

type FetchScenario = {
  adminUserId?: string;
  settings?: unknown;
  settingsStatus?: number;
  fields?: unknown[];
  fieldsStatus?: number;
  registrations?: unknown[];
  publicRegistrations?: unknown[];
  rpcBody?: unknown;
  rpcStatus?: number;
};

function installAuthorizedFetch(scenario: FetchScenario): () => void {
  const originalFetch = globalThis.fetch;

  globalThis.fetch = (input) => {
    const url = new URL(input instanceof Request ? input.url : input.toString());
    if (url.pathname === '/auth/v1/user') {
      return Promise.resolve(Response.json({ id: scenario.adminUserId ?? 'admin-user-1' }));
    }
    if (url.pathname === '/rest/v1/admins') {
      return Promise.resolve(Response.json({ id: 'admin-row-1', role: 'admin' }));
    }
    if (url.pathname === '/rest/v1/admin_role_permissions') {
      return Promise.resolve(Response.json([{ permission: 'canWriteAdminData' }]));
    }
    if (url.pathname === '/rest/v1/attendance_settings') {
      return Promise.resolve(
        Response.json(scenario.settings ?? { attendance_enabled: true }, {
          status: scenario.settingsStatus ?? 200,
        }),
      );
    }
    if (url.pathname === '/rest/v1/attendance_fields') {
      return Promise.resolve(
        Response.json(scenario.fields ?? [], {
          status: scenario.fieldsStatus ?? 200,
        }),
      );
    }
    if (url.pathname === '/rest/v1/registrations') {
      return Promise.resolve(Response.json(scenario.registrations ?? []));
    }
    if (url.pathname === '/rest/v1/public_registrations') {
      return Promise.resolve(Response.json(scenario.publicRegistrations ?? []));
    }
    if (url.pathname === '/rest/v1/rpc/apply_bulk_attendance_answer_upsert') {
      return Promise.resolve(
        Response.json(scenario.rpcBody ?? null, {
          status: scenario.rpcStatus ?? 200,
        }),
      );
    }
    if (url.pathname === '/rest/v1/admin_audit_logs') {
      return Promise.resolve(new Response(null, { status: 201 }));
    }
    return Promise.resolve(new Response('Unexpected request', { status: 500 }));
  };

  return () => {
    globalThis.fetch = originalFetch;
  };
}

Deno.test(
  'bulk-upsert-attendance-answers validates payload, executes upsert RPC, and logs audit entry',
  async () => {
    await withFunctionEnv(async () => {
      const unauthRes = await handleBulkUpsertAttendanceAnswers(
        buildRequest(
          {
            event_id: EVENT_ID,
            rows: [
              {
                attendee_kind: 'registered',
                registration_id: REG_ID,
                answers: { seat_table: 'Table 5' },
              },
            ],
          },
          false,
        ),
      );
      assertEquals(unauthRes.status, 401);

      const originalFetch = globalThis.fetch;
      const auditRows: Array<Record<string, unknown>> = [];
      let rpcCalled = false;

      globalThis.fetch = (input, init) => {
        const url = new URL(input instanceof Request ? input.url : input.toString());
        if (url.pathname === '/auth/v1/user') {
          return Promise.resolve(Response.json({ id: 'admin-user-1' }));
        }
        if (url.pathname === '/rest/v1/admins') {
          return Promise.resolve(Response.json({ id: 'admin-row-1', role: 'admin' }));
        }
        if (url.pathname === '/rest/v1/admin_role_permissions') {
          return Promise.resolve(Response.json([{ permission: 'canWriteAdminData' }]));
        }
        if (url.pathname === '/rest/v1/attendance_settings') {
          return Promise.resolve(Response.json({ attendance_enabled: true }));
        }
        if (url.pathname === '/rest/v1/attendance_fields') {
          return Promise.resolve(
            Response.json([
              {
                id: FIELD_ID,
                field_key: 'seat_table',
                label: 'Seat Table',
                field_type: 'text',
                is_required: false,
                options: [],
                validation_rules: {},
              },
            ]),
          );
        }
        if (url.pathname === '/rest/v1/registrations') {
          return Promise.resolve(Response.json([{ id: REG_ID }]));
        }
        if (url.pathname === '/rest/v1/public_registrations') {
          return Promise.resolve(Response.json([]));
        }
        if (url.pathname === '/rest/v1/rpc/apply_bulk_attendance_answer_upsert') {
          rpcCalled = true;
          return Promise.resolve(Response.json(null));
        }
        if (url.pathname === '/rest/v1/admin_audit_logs') {
          auditRows.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
          return Promise.resolve(new Response(null, { status: 201 }));
        }
        return Promise.resolve(new Response('Unexpected request', { status: 500 }));
      };

      try {
        const res = await handleBulkUpsertAttendanceAnswers(
          buildRequest({
            event_id: EVENT_ID,
            uploaded_field_keys: ['seat_table'],
            rows: [
              {
                attendee_kind: 'registered',
                registration_id: REG_ID,
                answers: { seat_table: 'Table 5' },
              },
            ],
          }),
        );

        assertEquals(res.status, 200);
        assertEquals(rpcCalled, true);
        assertEquals(auditRows.length, 1);
        assertEquals(auditRows[0].action, 'bulk_upsert_attendance_answers');
        assertEquals(auditRows[0].resource_type, 'attendance');
        assertEquals(auditRows[0].resource_id, EVENT_ID);
        assertEquals((auditRows[0].metadata as Record<string, unknown>).imported_count, 1);
      } finally {
        globalThis.fetch = originalFetch;
      }
    });
  },
);

Deno.test('bulk-upsert-attendance-answers rejects settings and field query failures', async () => {
  await withFunctionEnv(async () => {
    const restoreSettings = installAuthorizedFetch({
      adminUserId: 'settings-admin',
      settingsStatus: 500,
      settings: { message: 'settings unavailable' },
    });
    try {
      const response = await handleBulkUpsertAttendanceAnswers(
        buildRequest({
          event_id: EVENT_ID,
          rows: [
            {
              attendee_kind: 'registered',
              registration_id: REG_ID,
              answers: { seat_table: 'Table 5' },
            },
          ],
        }),
      );
      assertEquals(response.status, 500);
    } finally {
      restoreSettings();
    }

    const restoreFields = installAuthorizedFetch({
      adminUserId: 'settings-admin',
      settings: { attendance_enabled: true },
      fieldsStatus: 500,
      fields: [],
    });
    try {
      const response = await handleBulkUpsertAttendanceAnswers(
        buildRequest({
          event_id: EVENT_ID,
          rows: [
            {
              attendee_kind: 'registered',
              registration_id: REG_ID,
              answers: { seat_table: 'Table 5' },
            },
          ],
        }),
      );
      assertEquals(response.status, 500);
    } finally {
      restoreFields();
    }
  });
});

Deno.test(
  'bulk-upsert-attendance-answers rejects disabled tracking and missing fields',
  async () => {
    await withFunctionEnv(async () => {
      const restoreDisabled = installAuthorizedFetch({
        adminUserId: 'disabled-admin',
        settings: { attendance_enabled: false },
      });
      try {
        const response = await handleBulkUpsertAttendanceAnswers(
          buildRequest({
            event_id: EVENT_ID,
            rows: [
              {
                attendee_kind: 'registered',
                registration_id: REG_ID,
                answers: { seat_table: 'Table 5' },
              },
            ],
          }),
        );
        assertEquals(response.status, 400);
      } finally {
        restoreDisabled();
      }

      const restoreEmptyFields = installAuthorizedFetch({
        adminUserId: 'disabled-admin',
        settings: { attendance_enabled: true },
        fields: [],
      });
      try {
        const response = await handleBulkUpsertAttendanceAnswers(
          buildRequest({
            event_id: EVENT_ID,
            rows: [
              {
                attendee_kind: 'registered',
                registration_id: REG_ID,
                answers: { seat_table: 'Table 5' },
              },
            ],
          }),
        );
        assertEquals(response.status, 400);
      } finally {
        restoreEmptyFields();
      }
    });
  },
);

Deno.test(
  'bulk-upsert-attendance-answers rejects invalid registrations and unsupported fields',
  async () => {
    await withFunctionEnv(async () => {
      await new Promise((resolve) => setTimeout(resolve, 1100));
      const fields = [
        {
          id: FIELD_ID,
          field_key: 'seat_table',
          label: 'Seat Table',
          field_type: 'text',
          is_required: false,
          options: [],
          validation_rules: {},
        },
      ];
      const restoreInvalidRegistration = installAuthorizedFetch({
        adminUserId: 'validation-admin',
        settings: { attendance_enabled: true },
        fields,
        registrations: [],
      });
      try {
        const response = await handleBulkUpsertAttendanceAnswers(
          buildRequest({
            event_id: EVENT_ID,
            rows: [
              {
                attendee_kind: 'registered',
                registration_id: REG_ID,
                answers: { seat_table: 'Table 5' },
              },
            ],
          }),
        );
        assertEquals(response.status, 400);
      } finally {
        restoreInvalidRegistration();
      }

      await new Promise((resolve) => setTimeout(resolve, 1100));
      const restoreUnsupportedField = installAuthorizedFetch({
        adminUserId: 'validation-admin',
        settings: { attendance_enabled: true },
        fields,
        registrations: [{ id: REG_ID }],
      });
      try {
        const response = await handleBulkUpsertAttendanceAnswers(
          buildRequest({
            event_id: EVENT_ID,
            rows: [
              {
                attendee_kind: 'registered',
                registration_id: REG_ID,
                answers: { unknown_field: 'value' },
              },
            ],
          }),
        );
        assertEquals(response.status, 400);
      } finally {
        restoreUnsupportedField();
      }
    });
  },
);

Deno.test('bulk-upsert-attendance-answers reports RPC failures', async () => {
  await withFunctionEnv(async () => {
    await new Promise((resolve) => setTimeout(resolve, 1100));
    const restore = installAuthorizedFetch({
      adminUserId: 'rpc-admin',
      settings: { attendance_enabled: true },
      fields: [
        {
          id: FIELD_ID,
          field_key: 'seat_table',
          label: 'Seat Table',
          field_type: 'text',
          is_required: false,
          options: [],
          validation_rules: {},
        },
      ],
      registrations: [{ id: REG_ID }],
      rpcStatus: 500,
      rpcBody: { message: 'attendance upsert unavailable' },
    });
    try {
      const response = await handleBulkUpsertAttendanceAnswers(
        buildRequest({
          event_id: EVENT_ID,
          uploaded_field_keys: ['seat_table'],
          rows: [
            {
              attendee_kind: 'registered',
              registration_id: REG_ID,
              answers: { seat_table: 'Table 5' },
            },
          ],
        }),
      );
      assertEquals(response.status, 500);
    } finally {
      restore();
    }
  });
});
