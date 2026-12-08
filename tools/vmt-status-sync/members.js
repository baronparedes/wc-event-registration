import { createClient } from '@supabase/supabase-js';

export const VMT_ID_METADATA_KEYS = ['ccf_vmt_id', 'ccf-vmt-id', 'CCF VMT ID'];

export function extractCcfVmtId(extraMetadata) {
  if (!extraMetadata || typeof extraMetadata !== 'object' || Array.isArray(extraMetadata)) {
    return null;
  }

  const lowerKeyMap = new Map();
  for (const [key, value] of Object.entries(extraMetadata)) {
    lowerKeyMap.set(key.trim().toLowerCase(), value);
  }

  for (const candidateKey of VMT_ID_METADATA_KEYS) {
    const rawValue = lowerKeyMap.get(candidateKey.toLowerCase());
    if (rawValue === undefined || rawValue === null) continue;
    const trimmed = String(rawValue).trim();
    if (trimmed.length > 0) {
      return trimmed;
    }
  }

  return null;
}

export function normalizeMemberRecord(row) {
  const isActive = Boolean(row.is_active);
  const email = typeof row.email === 'string' && row.email.trim() ? row.email.trim() : null;
  const ccfVmtId = extractCcfVmtId(row.metadata ?? row.extra_metadata);
  const fullName =
    typeof row.full_name === 'string' && row.full_name.trim()
      ? row.full_name.trim()
      : [row.first_name, row.last_name].filter(Boolean).join(' ').trim();

  return {
    id: row.id,
    memberId: row.member_id ?? null,
    fullName,
    firstName: typeof row.first_name === 'string' ? row.first_name.trim() : '',
    lastName: typeof row.last_name === 'string' ? row.last_name.trim() : '',
    email,
    isActive,
    targetStatus: isActive ? 'Active' : 'Inactive',
    ccfVmtId,
  };
}

export function filterMembers(members, options = {}) {
  const { member: memberFilter, onlyActive, onlyInactive, limit } = options;

  let filtered = members;

  if (memberFilter) {
    const needle = memberFilter.trim().toLowerCase();
    filtered = filtered.filter((m) => {
      const vmtMatch = m.ccfVmtId && m.ccfVmtId.toLowerCase() === needle;
      const emailMatch = m.email && m.email.toLowerCase() === needle;
      const memberIdMatch = m.memberId && String(m.memberId).toLowerCase() === needle;
      return Boolean(vmtMatch || emailMatch || memberIdMatch);
    });
  }

  if (onlyActive) {
    filtered = filtered.filter((m) => m.isActive);
  } else if (onlyInactive) {
    filtered = filtered.filter((m) => !m.isActive);
  }

  const processable = [];
  const skippedNoIdentifier = [];

  for (const member of filtered) {
    if (!member.ccfVmtId && !member.email) {
      skippedNoIdentifier.push(member);
    } else {
      processable.push(member);
    }
  }

  const limited =
    typeof limit === 'number' && limit > 0 ? processable.slice(0, limit) : processable;

  return {
    processable: limited,
    skippedNoIdentifier,
  };
}

export async function fetchMembersFromSupabase({
  supabaseUrl,
  supabaseServiceRoleKey,
  pageSize = 1000,
}) {
  const supabase = createClient(supabaseUrl, supabaseServiceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const rows = [];
  let from = 0;

  while (true) {
    const to = from + pageSize - 1;
    const { data, error } = await supabase
      .from('users')
      .select('id, member_id, full_name, first_name, last_name, email, is_active, metadata')
      .order('id', { ascending: true })
      .range(from, to);

    if (error) {
      throw new Error(`Failed to fetch users from Supabase: ${error.message}`);
    }

    if (!data || data.length === 0) {
      break;
    }

    rows.push(...data);
    if (data.length < pageSize) {
      break;
    }
    from += pageSize;
  }

  return rows.map(normalizeMemberRecord);
}
