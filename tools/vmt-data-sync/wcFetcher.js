import { createAuthenticatedSupabaseClient } from './supabaseClient.js';

export const WC_SUPABASE_HEADERS = [
  'member_id',
  'first_name',
  'last_name',
  'nickname',
  'email',
  'phone',
  'role',
  'is_active',
];

export function formatRoleValue(role) {
  if (role === null || role === undefined) {
    return '';
  }

  if (Array.isArray(role)) {
    return role
      .map((item) => (item === null || item === undefined ? '' : String(item).trim()))
      .filter(Boolean)
      .join(', ');
  }

  return String(role).trim();
}

export function mapUserRowToWcRecord(row) {
  return {
    member_id: row.member_id === null || row.member_id === undefined ? '' : String(row.member_id),
    first_name: typeof row.first_name === 'string' ? row.first_name.trim() : '',
    last_name: typeof row.last_name === 'string' ? row.last_name.trim() : '',
    nickname: typeof row.nickname === 'string' ? row.nickname.trim() : '',
    email: typeof row.email === 'string' ? row.email.trim() : '',
    phone: typeof row.phone === 'string' ? row.phone.trim() : '',
    role: formatRoleValue(row.role),
    is_active: row.is_active ? 'true' : 'false',
  };
}

export async function fetchWcMembersFromSupabase({
  supabaseUrl,
  supabaseAnonKey,
  supabaseSyncEmail,
  supabaseSyncPassword,
  supabaseServiceRoleKey,
  supabaseClient = null,
  pageSize = 1000,
  logger = console,
}) {
  const ownedSession = supabaseClient
    ? null
    : await createAuthenticatedSupabaseClient({
        supabaseUrl,
        supabaseAnonKey,
        supabaseSyncEmail,
        supabaseSyncPassword,
        supabaseServiceRoleKey,
        logger,
      });
  const supabase = supabaseClient ?? ownedSession.client;

  logger.info('[vmt-data-sync] Fetching WC members from Supabase (public.users)...');

  try {
    const rawRows = [];
    let from = 0;

    while (true) {
      const to = from + pageSize - 1;
      const { data, error } = await supabase
        .from('users')
        .select('id, member_id, first_name, last_name, nickname, email, phone, role, is_active')
        .order('id', { ascending: true })
        .range(from, to);

      if (error) {
        throw new Error(`Failed to fetch WC members from Supabase: ${error.message}`);
      }

      if (!data || data.length === 0) {
        break;
      }

      rawRows.push(...data);
      if (data.length < pageSize) {
        break;
      }
      from += pageSize;
    }

    logger.info(`[vmt-data-sync] Fetched ${rawRows.length} WC member records from Supabase.`);

    return {
      headers: [...WC_SUPABASE_HEADERS],
      rows: rawRows.map(mapUserRowToWcRecord),
    };
  } finally {
    await ownedSession?.cleanup();
  }
}
