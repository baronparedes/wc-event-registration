export const ORIGIN = 'https://app.example.com';
export const APPROVAL_ID = '33333333-3333-4333-8333-333333333333';
export const VALID_TOKEN = 'test-approval-token-hex-string';
let requestNumber = 0;

export async function withEnv(run: () => Promise<void>) {
  const names = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'ALLOWED_ORIGINS', 'LOCAL_BROADCAST'];
  const previous = new Map(names.map((name) => [name, Deno.env.get(name)]));
  Deno.env.set('SUPABASE_URL', 'https://example.supabase.co');
  Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'test-service-role-key');
  Deno.env.set('ALLOWED_ORIGINS', ORIGIN);
  Deno.env.set('LOCAL_BROADCAST', 'true');
  try {
    await run();
  } finally {
    for (const [name, value] of previous) {
      if (value === undefined) Deno.env.delete(name);
      else Deno.env.set(name, value);
    }
  }
}

export function createRequest(body: unknown, authHeader?: string) {
  const headers: Record<string, string> = {
    origin: ORIGIN,
    'content-type': 'application/json',
    'x-forwarded-for': `203.0.113.${++requestNumber}`,
  };
  if (authHeader) {
    headers.authorization = authHeader;
  }
  return new Request('https://example.functions/process-approval-decision', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
}

export function mockFetch(
  options: {
    approvalRecord?: unknown;
    formSubmission?: unknown;
    serviceExcuse?: unknown;
    recruitmentApplication?: unknown;
    recruitmentSettings?: unknown;
    rpcResult?: unknown;
    failRpc?: boolean;
    failMetadataUpdate?: boolean;
    authUser?: { id: string; email?: string | null } | null;
    adminRecord?: { id: string; role: string } | null;
    adminPermissions?: Array<{ permission: string }>;
    publicUsers?: Array<{ id: string; email: string | null; role?: string | null }>;
  } = {},
) {
  const originalFetch = globalThis.fetch;
  const calls: Array<{ path: string; url: URL; body: unknown; method: string }> = [];

  globalThis.fetch = (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input.toString());
    const method = init?.method ?? 'GET';
    calls.push({
      path: url.pathname,
      url,
      method,
      body: init?.body ? (JSON.parse(String(init.body)) as unknown) : null,
    });

    if (url.pathname === '/auth/v1/user') {
      if (options.authUser) {
        return Promise.resolve(Response.json(options.authUser));
      }
      return Promise.resolve(Response.json({ message: 'Invalid JWT' }, { status: 401 }));
    }

    if (url.pathname === '/rest/v1/admins') {
      if (options.adminRecord === null) {
        return Promise.resolve(
          Response.json({ code: 'PGRST116', message: 'No rows found' }, { status: 406 }),
        );
      }
      return Promise.resolve(
        Response.json(options.adminRecord ?? { id: 'admin-row-1', role: 'admin' }),
      );
    }

    if (url.pathname === '/rest/v1/admin_role_permissions') {
      return Promise.resolve(
        Response.json(options.adminPermissions ?? [{ permission: 'canWriteAdminData' }]),
      );
    }

    if (url.pathname === '/rest/v1/users') {
      return Promise.resolve(Response.json(options.publicUsers ?? []));
    }

    if (url.pathname === '/rest/v1/approval_requests' && method === 'PATCH') {
      if (options.failMetadataUpdate) {
        return Promise.resolve(
          Response.json({ message: 'Metadata update failed' }, { status: 500 }),
        );
      }
      return Promise.resolve(Response.json({ id: APPROVAL_ID }));
    }

    if (url.pathname === '/rest/v1/approval_requests') {
      return Promise.resolve(
        Response.json(
          options.approvalRecord === undefined
            ? {
                id: APPROVAL_ID,
                entity_type: 'form_submission',
                entity_id: '44444444-4444-4444-8444-444444444444',
                status: 'pending',
                title: 'Volunteer Application',
                summary: 'New application from Jane Doe',
                requester_name: 'Jane Doe',
                requester_email: 'jane@example.com',
                assigned_to_email: 'lead@example.com',
                access_token: VALID_TOKEN,
                token_expires_at: new Date(Date.now() + 86400000 * 7).toISOString(),
                metadata: {},
                created_at: new Date().toISOString(),
              }
            : options.approvalRecord,
        ),
      );
    }

    if (url.pathname === '/rest/v1/form_submissions') {
      return Promise.resolve(
        Response.json(
          options.formSubmission ?? {
            id: '44444444-4444-4444-8444-444444444444',
            status: 'pending_approval',
            source: 'public',
            submitted_at: new Date().toISOString(),
            forms: { id: 'form-1', title: 'Volunteer Application' },
            form_submission_answers: [],
          },
        ),
      );
    }

    if (url.pathname === '/rest/v1/service_excuse_requests') {
      return Promise.resolve(
        Response.json(
          options.serviceExcuse ?? {
            id: '55555555-5555-4555-8555-555555555555',
            status: 'pending',
            start_date: '2026-11-01',
            end_date: '2026-11-29',
            is_long_leave: true,
            services: ['All Services'],
            reason: 'Extended family mission',
            users: { full_name: 'John Doe', email: 'john@example.com' },
          },
        ),
      );
    }

    if (url.pathname === '/rest/v1/recruitment_applications') {
      return Promise.resolve(
        Response.json(
          options.recruitmentApplication ?? {
            id: '44444444-4444-4444-8444-444444444444',
            full_name: 'Jane Doe',
            nickname: 'Janey',
            email: 'jane@example.com',
            phone: '+639171234567',
            desired_role: 'Usher',
            avatar_object_key: 'avatars/applicant.jpg',
            dgroup_info: { leader_name: 'Leader Name' },
          },
        ),
      );
    }

    if (url.pathname === '/rest/v1/app_settings') {
      return Promise.resolve(
        Response.json({
          value: options.recruitmentSettings ?? {
            endorsement_questions: [
              {
                id: 'eq_1',
                field_key: 'attendance',
                label: 'Attendance',
                field_type: 'radio',
                is_required: true,
                is_active: true,
                options: [
                  { label: 'Weekly', value: 'weekly' },
                  { label: 'Monthly', value: 'monthly' },
                ],
              },
              {
                id: 'eq_2',
                field_key: 'known_for',
                label: 'Known for service',
                field_type: 'boolean',
                is_required: false,
                is_active: true,
                options: [],
              },
              {
                id: 'eq_3',
                field_key: 'rating',
                label: 'Rating',
                field_type: 'rating',
                is_required: true,
                is_active: true,
                options: [],
                validation_rules: { min: 1, max: 3 },
              },
            ],
          },
        }),
      );
    }

    if (url.pathname === '/rest/v1/rpc/apply_approval_decision') {
      if (options.failRpc) {
        return Promise.resolve(Response.json({ message: 'Database RPC failure' }, { status: 500 }));
      }
      return Promise.resolve(
        Response.json(
          options.rpcResult ?? {
            success: true,
            approval_id: APPROVAL_ID,
            status: 'approved',
            final_decision: 'approved',
          },
        ),
      );
    }

    if (url.pathname === '/rest/v1/rpc/delegate_approval_request') {
      return Promise.resolve(
        Response.json({
          success: true,
          approval_id: APPROVAL_ID,
          assigned_to_email: 'slod.reviewer@example.com',
          access_token: VALID_TOKEN,
          title: 'Long Leave Request',
          requester_name: 'Jane Doe',
        }),
      );
    }

    return Promise.resolve(Response.json({}));
  };

  return {
    calls,
    restore() {
      globalThis.fetch = originalFetch;
    },
  };
}
