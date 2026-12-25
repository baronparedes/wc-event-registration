import { assertEquals } from '@std/assert';
import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database } from '../database.types.ts';
import { hasMatchingRoleToken, resolveRoleEmails } from '../roleEmails.ts';

Deno.test(
  'hasMatchingRoleToken matches exact single and delimited tokens without substring false positives',
  () => {
    assertEquals(hasMatchingRoleToken('Usher', ['usher']), true);
    assertEquals(hasMatchingRoleToken('Prayer Coach, OIC', ['oic']), true);
    assertEquals(hasMatchingRoleToken('Prayer Coach; Backroom Support', ['prayer coach']), true);
    assertEquals(hasMatchingRoleToken('Head Usher', ['usher']), false);
    assertEquals(hasMatchingRoleToken('super_admin', ['admin']), false);
    assertEquals(hasMatchingRoleToken(null, ['admin']), false);
    assertEquals(hasMatchingRoleToken('Usher', []), false);
  },
);

Deno.test(
  'resolveRoleEmails short-circuits empty roles and resolves member + admin emails concurrently',
  async () => {
    let capturedOrClause = '';
    let capturedIsActive: unknown = null;
    const requestedAuthIds: string[] = [];

    const mockClient = {
      from: (table: string) => {
        if (table === 'users') {
          const chain = {
            select: () => chain,
            eq: (_col: string, val: unknown) => {
              capturedIsActive = val;
              return chain;
            },
            not: () => chain,
            or: (clause: string) => {
              capturedOrClause = clause;
              return Promise.resolve({
                data: [
                  { email: 'Coach@Example.com ', role: 'Prayer Coach, OIC' },
                  { email: 'head.usher@example.com', role: 'Head Usher' },
                  { email: 'exact.usher@example.com', role: 'Usher' },
                ],
                error: null,
              });
            },
          };
          return chain;
        }
        if (table === 'admins') {
          return {
            select: () => ({
              in: () =>
                Promise.resolve({
                  data: [
                    { auth_user_id: 'auth-1' },
                    { auth_user_id: 'auth-2' },
                    { auth_user_id: 'auth-1' },
                  ],
                  error: null,
                }),
            }),
          };
        }
        throw new Error(`Unexpected table ${table}`);
      },
      auth: {
        admin: {
          getUserById: (id: string) => {
            requestedAuthIds.push(id);
            if (id === 'auth-2') {
              return Promise.reject(new Error('transient auth failure'));
            }
            return Promise.resolve({
              data: { user: { email: 'CustomLead@Example.com' } },
              error: null,
            });
          },
        },
      },
    } as unknown as SupabaseClient<Database>;

    assertEquals(await resolveRoleEmails(mockClient, ['   ']), []);

    const resolved = await resolveRoleEmails(mockClient, ['usher', 'Prayer Coach', 'ops_lead']);
    assertEquals(capturedIsActive, true);
    assertEquals(
      capturedOrClause,
      'role.ilike.%usher%,role.ilike.%Prayer Coach%,role.ilike.%opslead%',
    );
    // Deduplicated auth IDs
    assertEquals(requestedAuthIds, ['auth-1', 'auth-2']);
    // Excludes 'Head Usher' substring mismatch while including exact 'Usher', 'Prayer Coach, OIC', and 'auth-1'
    assertEquals(resolved.sort(), [
      'coach@example.com',
      'customlead@example.com',
      'exact.usher@example.com',
    ]);
  },
);
