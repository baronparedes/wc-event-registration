import { isBlank } from './normalize.js';
import { createAuthenticatedSupabaseClient } from './supabaseClient.js';

export const CCF_METADATA_UPLOAD_KEYS = [
  'ccf_vmt_id',
  'ccf_vmt_date',
  'dgroup_status',
  'dgroup_leader',
  'dgroup_leader_contact',
  'dgroup_leader_email',
  'dgroup_since',
  'civil_status',
  'occupation',
  'languages_spoken',
  'city',
];

export function formatIsoDateOnly(value) {
  if (value === null || value === undefined || value === '') {
    return '';
  }

  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      return '';
    }
    return value.toISOString().slice(0, 10);
  }

  const text = String(value).trim();
  if (!text) {
    return '';
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    return text;
  }

  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) {
    return text;
  }

  return parsed.toISOString().slice(0, 10);
}

function normalizeMetadataValue(key, value) {
  if (key === 'ccf_vmt_date') {
    return formatIsoDateOnly(value);
  }

  if (isBlank(value)) {
    return '';
  }

  return String(value).trim();
}

function extractMemberId(uploadRow) {
  const raw = uploadRow.member_id ?? uploadRow.volunteerid ?? '';
  return isBlank(raw) ? '' : String(raw).trim();
}

function normalizeDbText(value) {
  if (value === null || value === undefined) {
    return '';
  }
  return String(value).trim();
}

/**
 * Compute the exact `apply_bulk_member_upsert` update payload and per-member diff
 * from reconciled `matchedUploadRows` and existing `public.users` records.
 */
export function buildUploadPlan(matchedUploadRows, existingUsers) {
  const usersByMemberId = new Map();
  for (const user of existingUsers) {
    const key = normalizeDbText(user.member_id);
    if (key) {
      usersByMemberId.set(key, user);
    }
  }

  const rpcRows = [];
  const diffs = [];
  const unchanged = [];
  const notFoundInDb = [];
  const skippedIncomplete = [];
  const skippedDuplicates = [];
  const seenMemberIds = new Set();

  for (const uploadRow of matchedUploadRows) {
    const memberId = extractMemberId(uploadRow);
    if (!memberId) {
      continue;
    }

    if (seenMemberIds.has(memberId)) {
      skippedDuplicates.push(memberId);
      continue;
    }
    seenMemberIds.add(memberId);

    const existing = usersByMemberId.get(memberId);
    if (!existing) {
      notFoundInDb.push(memberId);
      continue;
    }

    const firstName = normalizeDbText(existing.first_name);
    const lastName = normalizeDbText(existing.last_name);
    const nickname = normalizeDbText(existing.nickname);
    const role = normalizeDbText(existing.role);
    const category = normalizeDbText(existing.category);

    const missingRequired = [];
    if (!firstName) missingRequired.push('first_name');
    if (!lastName) missingRequired.push('last_name');
    if (!nickname) missingRequired.push('nickname');
    if (!role) missingRequired.push('role');
    if (!category) missingRequired.push('category');

    if (missingRequired.length > 0) {
      skippedIncomplete.push({ memberId, missingRequired });
      continue;
    }

    const existingMetadata =
      existing.metadata &&
      typeof existing.metadata === 'object' &&
      !Array.isArray(existing.metadata)
        ? existing.metadata
        : {};

    const metadataPatch = {};
    const changedFields = {};

    for (const key of CCF_METADATA_UPLOAD_KEYS) {
      const nextVal = normalizeMetadataValue(key, uploadRow[key]);
      if (!nextVal) {
        // Ignore blank CCF fields so existing WelcomeHub metadata is never erased
        continue;
      }

      const prevRaw = existingMetadata[key];
      const prevVal = normalizeMetadataValue(key, prevRaw);

      if (prevVal !== nextVal) {
        metadataPatch[key] = nextVal;
        changedFields[key] = { from: prevVal || null, to: nextVal };
      }
    }

    if (Object.keys(metadataPatch).length === 0) {
      unchanged.push(memberId);
      continue;
    }

    rpcRows.push({
      operation: 'update',
      target_id: existing.id,
      member_id: memberId,
      first_name: firstName,
      last_name: lastName,
      nickname,
      email: existing.email ?? null,
      phone: existing.phone ?? null,
      date_of_birth: existing.date_of_birth ?? null,
      role,
      category,
      metadata: metadataPatch,
    });

    diffs.push({
      memberId,
      name: `${firstName} ${lastName}`,
      changes: changedFields,
    });
  }

  return {
    rpcRows,
    diffs,
    unchanged,
    notFoundInDb,
    skippedIncomplete,
    skippedDuplicates,
  };
}

async function fetchAllExistingUsers(supabase, pageSize = 1000) {
  const rows = [];
  let from = 0;

  while (true) {
    const to = from + pageSize - 1;
    const { data, error } = await supabase
      .from('users')
      .select(
        'id, member_id, first_name, last_name, nickname, email, phone, date_of_birth, role, category, metadata',
      )
      .order('id', { ascending: true })
      .range(from, to);

    if (error) {
      throw new Error(`Failed to load existing users from Supabase: ${error.message}`);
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

  return rows;
}

/**
 * Upload reconciled `matchedUploadRows` to WelcomeHub via `public.apply_bulk_member_upsert`.
 */
export async function uploadMatchedRows({
  matchedUploadRows,
  supabaseUrl,
  supabaseAnonKey,
  supabaseSyncEmail,
  supabaseSyncPassword,
  supabaseServiceRoleKey,
  dryRun = false,
  batchSize = 200,
  supabaseClient = null,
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

  try {
    logger.info('[vmt-data-sync] Loading existing WelcomeHub members for upload diff...');
    const existingUsers = await fetchAllExistingUsers(supabase);
    const plan = buildUploadPlan(matchedUploadRows, existingUsers);

    if (dryRun) {
      logger.info(
        `[vmt-data-sync] DRY RUN: ${plan.rpcRows.length} member(s) would be updated, ${plan.unchanged.length} already up to date, ${plan.notFoundInDb.length} not found in DB, ${plan.skippedIncomplete.length} skipped (incomplete profile).`,
      );
      for (const diff of plan.diffs.slice(0, 25)) {
        const summary = Object.entries(diff.changes)
          .map(([k, v]) => `${k}: ${v.from ?? '(empty)'} -> ${v.to}`)
          .join('; ');
        logger.info(`  - ${diff.memberId} (${diff.name}): ${summary}`);
      }
      if (plan.diffs.length > 25) {
        logger.info(`  ... and ${plan.diffs.length - 25} more member(s).`);
      }

      return {
        dryRun: true,
        updatedCount: 0,
        wouldUpdateCount: plan.rpcRows.length,
        unchangedCount: plan.unchanged.length,
        notFoundInDbCount: plan.notFoundInDb.length,
        skippedIncompleteCount: plan.skippedIncomplete.length,
        skippedDuplicateCount: plan.skippedDuplicates.length,
        diffs: plan.diffs,
        notFoundInDb: plan.notFoundInDb,
        skippedIncomplete: plan.skippedIncomplete,
      };
    }

    let updatedCount = 0;
    for (let i = 0; i < plan.rpcRows.length; i += batchSize) {
      const batch = plan.rpcRows.slice(i, i + batchSize);
      const { data, error } = await supabase.rpc('apply_bulk_member_upsert', {
        p_rows: batch,
      });

      if (error) {
        throw new Error(`apply_bulk_member_upsert failed: ${error.message}`);
      }

      const summary = Array.isArray(data) ? data[0] : data;
      updatedCount += Number(summary?.updated_count ?? batch.length);
    }

    logger.info(
      `[vmt-data-sync] Uploaded to WelcomeHub: ${updatedCount} updated, ${plan.unchanged.length} unchanged, ${plan.notFoundInDb.length} not found in DB, ${plan.skippedIncomplete.length} skipped (incomplete profile).`,
    );

    return {
      dryRun: false,
      updatedCount,
      wouldUpdateCount: 0,
      unchangedCount: plan.unchanged.length,
      notFoundInDbCount: plan.notFoundInDb.length,
      skippedIncompleteCount: plan.skippedIncomplete.length,
      skippedDuplicateCount: plan.skippedDuplicates.length,
      diffs: plan.diffs,
      notFoundInDb: plan.notFoundInDb,
      skippedIncomplete: plan.skippedIncomplete,
    };
  } finally {
    await ownedSession?.cleanup();
  }
}
