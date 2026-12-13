import { createClient } from '@supabase/supabase-js';

/**
 * Create a Supabase client for VMT data sync.
 *
 * Prefers dedicated bot-user authentication (`SUPABASE_ANON_KEY` +
 * `SUPABASE_SYNC_EMAIL` + `SUPABASE_SYNC_PASSWORD`) so CI never needs a
 * `SUPABASE_SERVICE_ROLE_KEY`. Falls back to `SUPABASE_SERVICE_ROLE_KEY` for
 * local developer runs when bot credentials are not configured.
 */
export async function createAuthenticatedSupabaseClient({
  supabaseUrl,
  supabaseAnonKey,
  supabaseSyncEmail,
  supabaseSyncPassword,
  supabaseServiceRoleKey,
  createClientFn = createClient,
  logger = console,
}) {
  const usesBotAuth = Boolean(supabaseSyncEmail && supabaseSyncPassword && supabaseAnonKey);

  if (usesBotAuth) {
    const client = createClientFn(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    logger.info('[vmt-data-sync] Signing in to Supabase with sync bot account...');
    const { data, error } = await client.auth.signInWithPassword({
      email: supabaseSyncEmail,
      password: supabaseSyncPassword,
    });

    if (error || !data?.session) {
      throw new Error(
        `Supabase bot sign-in failed: ${error?.message ?? 'no session returned'}. Check SUPABASE_SYNC_EMAIL and SUPABASE_SYNC_PASSWORD.`,
      );
    }

    return {
      client,
      authMode: 'bot_user',
      async cleanup() {
        await client.auth.signOut().catch(() => {});
      },
    };
  }

  if (!supabaseServiceRoleKey) {
    throw new Error(
      'Missing Supabase credentials: provide SUPABASE_ANON_KEY + SUPABASE_SYNC_EMAIL + SUPABASE_SYNC_PASSWORD (recommended) or SUPABASE_SERVICE_ROLE_KEY.',
    );
  }

  const client = createClientFn(supabaseUrl, supabaseServiceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  return {
    client,
    authMode: 'service_role',
    async cleanup() {},
  };
}
