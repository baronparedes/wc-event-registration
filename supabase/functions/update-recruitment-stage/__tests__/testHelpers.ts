export const ORIGIN = 'https://app.example.com';
export const USER_ID = '11111111-1111-4111-8111-111111111111';
export const OTHER_USER_ID = '22222222-2222-4222-8222-222222222222';
export const APPLICATION_ID = '33333333-3333-4333-8333-333333333333';
export const APPROVAL_ID = '44444444-4444-4444-8444-444444444444';

let requestNumber = 0;

export const applicationRecord = {
  id: APPLICATION_ID,
  auth_user_id: USER_ID,
  email: 'applicant@example.com',
  first_name: 'Jane',
  last_name: 'Doe',
  full_name: 'Jane Doe',
  desired_role: 'Usher',
  confirmed_role: null,
  current_step: 8,
  status: 'active',
  dgroup_approval_id: APPROVAL_ID,
  dgroup_info: { leader_email: 'leader@example.com' },
  service_commitments: {},
  vmt_registered: false,
  ccf_vmt_id: null,
  ccf_vmt_date: null,
  assigned_rfid_member_id: null,
  avatar_object_key: null,
  deployed_at: null,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
  applicant_attested_at: new Date().toISOString(),
  application_history: {},
  emergency_contact: {},
  personal_details: {},
  spiritual_background: {},
  survey_answers: {},
  survey_score: 1,
  survey_total: 1,
  middle_name: null,
  phone: '+639171234567',
  date_of_birth: '1995-05-10',
  gender: 'Female',
  life_stage: 'Single',
  promoted_user_id: null,
  vmt_registered_at: null,
  vmt_verified_by: null,
  access_token: 'valid-applicant-token',
};

export async function withEnv(run: () => Promise<void>) {
  const names = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'ALLOWED_ORIGINS'];
  const previous = new Map(names.map((name) => [name, Deno.env.get(name)]));
  Deno.env.set('SUPABASE_URL', 'https://example.supabase.co');
  Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'test-service-role-key');
  Deno.env.set('ALLOWED_ORIGINS', ORIGIN);
  try {
    await run();
  } finally {
    for (const [name, value] of previous) {
      if (value === undefined) Deno.env.delete(name);
      else Deno.env.set(name, value);
    }
  }
}

export function createRequest(
  body: unknown,
  userId = USER_ID,
  authHeader: string | null = 'Bearer valid-access-token',
) {
  const headers: Record<string, string> = {
    origin: ORIGIN,
    'content-type': 'application/json',
    'x-forwarded-for': `203.0.113.${++requestNumber}`,
    'x-test-user-id': userId,
  };
  if (authHeader) headers.authorization = authHeader;
  return new Request('https://example.functions/update-recruitment-stage', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
}

export function mockFetch(
  options: {
    application?: unknown;
    adminRole?: string | null;
    approvalStatus?: string;
    authUserEmail?: string | null;
    failVmtRpc?: boolean;
    transactions?: unknown;
    memberUserId?: string;
  } = {},
) {
  const originalFetch = globalThis.fetch;
  const calls: Array<{ path: string; method: string; body: unknown; search?: string }> = [];

  globalThis.fetch = (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input.toString());
    const method = init?.method ?? 'GET';
    let body: unknown = null;
    if (init?.body) {
      try {
        body = typeof init.body === 'string' ? JSON.parse(init.body) : init.body;
      } catch {
        body = init.body;
      }
    }
    calls.push({ path: url.pathname, method, body, search: url.search });

    if (url.pathname === '/auth/v1/user') {
      return Promise.resolve(Response.json({ id: USER_ID, email: 'applicant@example.com' }));
    }
    if (url.pathname === `/auth/v1/admin/users/${USER_ID}`) {
      return Promise.resolve(
        Response.json({
          user: {
            id: USER_ID,
            email:
              options.authUserEmail === undefined ? 'applicant@example.com' : options.authUserEmail,
          },
        }),
      );
    }
    if (url.pathname === '/rest/v1/admins') {
      return Promise.resolve(
        options.adminRole
          ? Response.json({ id: 'admin-row-1', role: options.adminRole })
          : Response.json(null),
      );
    }
    if (url.pathname === '/rest/v1/admin_role_permissions') {
      const role = options.adminRole;
      const perms: Array<{ permission: string }> = [];
      if (role === 'admin' || role === 'super_admin') {
        perms.push(
          { permission: 'canReviewRecruitment' },
          { permission: 'canManageRecruitment' },
          { permission: 'canWriteAdminData' },
        );
      } else if (role === 'vmt') {
        perms.push({ permission: 'canReviewRecruitment' }, { permission: 'canManageRecruitment' });
      } else if (role === 'slod') {
        perms.push({ permission: 'canReviewRecruitment' });
      }
      return Promise.resolve(Response.json(perms));
    }
    if (url.pathname === '/rest/v1/recruitment_applications') {
      return Promise.resolve(Response.json(options.application ?? applicationRecord));
    }
    if (url.pathname === '/rest/v1/rpc/complete_recruitment_vmt_registration') {
      if (options.failVmtRpc) {
        return Promise.resolve(Response.json({ message: 'RPC failed' }, { status: 500 }));
      }
      return Promise.resolve(
        Response.json({
          success: true,
          application_id: APPLICATION_ID,
          current_step: 8,
          vmt_registered: true,
          already_completed: false,
        }),
      );
    }
    if (url.pathname === '/rest/v1/recruitment_pipeline_transactions') {
      if (method === 'POST' || method === 'PATCH') {
        return Promise.resolve(Response.json({ id: 'tx-mock-1' }));
      }
      const stepQuery = url.searchParams.get('step_number');
      const stepNum = stepQuery ? Number(stepQuery.replace('eq.', '')) : null;
      const allTx = (options.transactions ?? [
        { id: 'tx-1', attempt_number: 1, status: 'scheduled', notes: null },
      ]) as Record<string, unknown>[];
      const matching =
        stepNum !== null
          ? allTx.filter((t) => t.step_number === undefined || t.step_number === stepNum)
          : allTx;
      const acceptHeader =
        (init?.headers as Record<string, string> | undefined)?.['accept'] ||
        (init?.headers as Record<string, string> | undefined)?.['Accept'];
      if (acceptHeader?.includes('application/vnd.pgrst.object+json')) {
        return Promise.resolve(Response.json(matching[0] ?? null));
      }
      return Promise.resolve(Response.json(matching));
    }
    if (url.pathname === '/rest/v1/app_notifications') {
      return Promise.resolve(Response.json({ id: 'mock-notif-1' }));
    }
    if (url.pathname === '/rest/v1/app_notification_recipients') {
      return Promise.resolve(Response.json({ id: 'mock-recip-1' }));
    }
    if (url.pathname === '/rest/v1/approval_requests') {
      if (method === 'PATCH') {
        return Promise.resolve(Response.json({ id: APPROVAL_ID, access_token: 'rotated-token' }));
      }
      if (method === 'POST') {
        return Promise.resolve(
          Response.json({ id: 'new-approval-123', access_token: 'new-access-token' }),
        );
      }
      const acceptHeader =
        (init?.headers as Record<string, string> | undefined)?.['accept'] ||
        (init?.headers as Record<string, string> | undefined)?.['Accept'];
      if (acceptHeader?.includes('application/vnd.pgrst.object+json')) {
        return Promise.resolve(
          Response.json({ id: APPROVAL_ID, status: options.approvalStatus ?? 'pending' }),
        );
      }
      return Promise.resolve(
        Response.json([{ id: APPROVAL_ID, status: options.approvalStatus ?? 'pending' }]),
      );
    }
    if (url.pathname.endsWith('/enqueue_email_notification')) {
      return Promise.resolve(Response.json(1));
    }
    if (url.pathname.endsWith('/trigger_email_processor')) {
      return Promise.resolve(Response.json(null));
    }
    if (url.pathname === '/functions/v1/cron-process-email-queue') {
      return Promise.resolve(Response.json({ success: true }));
    }
    if (url.pathname.startsWith('/storage/v1/object/member_avatars/')) {
      return Promise.resolve(
        Response.json({ Key: url.pathname.slice('/storage/v1/object/'.length) }),
      );
    }
    if (url.pathname === '/rest/v1/recruitment_step_notes') {
      return Promise.resolve(
        Response.json({ id: 'note-mock-1', created_at: new Date().toISOString() }),
      );
    }
    if (url.pathname === '/rest/v1/users') {
      const userObj = {
        id: options.memberUserId ?? USER_ID,
        full_name: 'Test Reviewer',
        nickname: 'Reviewer',
        avatar_object_key: null,
      };
      const acceptHeader =
        (init?.headers as Record<string, string> | undefined)?.['accept'] ||
        (init?.headers as Record<string, string> | undefined)?.['Accept'];
      if (acceptHeader?.includes('application/vnd.pgrst.object+json')) {
        return Promise.resolve(Response.json(userObj));
      }
      return Promise.resolve(Response.json([userObj]));
    }
    return Promise.resolve(Response.json([]));
  };

  return {
    calls,
    restore() {
      globalThis.fetch = originalFetch;
    },
  };
}
