import type { SupabaseClient } from '@supabase/supabase-js';

import {
  DEFAULT_FORECAST_CONFIDENCE_THRESHOLDS,
  DEFAULT_SERVICE_STAFFING_TARGETS,
  DEFAULT_SERVICE_TIME_SLOTS,
  DEFAULT_VOLUNTEER_ROLES,
  forecastConfidenceThresholdsSchema,
  getAppSettingValue,
  serviceStaffingTargetsSchema,
  serviceTimeSlotsSchema,
  volunteerRolesSchema,
} from '@/shared/appSettings.ts';
import type { Database } from '@/shared/database.types.ts';
import type {
  UpcomingSundayConfidenceTier,
  UpcomingSundayRoleDeficit,
  UpcomingSundaySlotSummary,
  UpcomingSundayVolunteerEntry,
} from '@/shared/emailTemplates/upcomingSundayForecast.ts';

import type { ComputedUpcomingSundayForecast, SundayKey, TimeSlot } from './types.ts';

const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const TIME_SLOTS: readonly TimeSlot[] = ['9AM', '12NN', '3PM'] as const;

const SUNDAY_KEYS: readonly SundayKey[] = [
  'first_sunday',
  'second_sunday',
  'third_sunday',
  'fourth_sunday',
  'fifth_sunday',
] as const;

const SUNDAY_ORDINALS = [
  '1st Sunday',
  '2nd Sunday',
  '3rd Sunday',
  '4th Sunday',
  '5th Sunday',
] as const;

interface ActiveUserRow {
  id: string;
  first_name: string | null;
  last_name: string | null;
  nickname: string | null;
  role: string | null;
  metadata: Record<string, unknown> | null;
}

function formatVolunteerDisplayName(user: ActiveUserRow): string {
  const full = [user.first_name?.trim(), user.last_name?.trim()].filter(Boolean).join(' ').trim();
  if (full) return full;
  if (user.nickname?.trim()) return user.nickname.trim();
  return 'Unnamed Volunteer';
}

interface ServiceExcuseSundayRow {
  user_id: string;
  services: string[] | string | null;
  services_str: string | null;
}

interface CommitmentStatsRow {
  user_id: string;
  committed?: number | null;
  attended?: number | null;
  excused?: number | null;
  total_count?: number | null;
}

function formatDateUtc(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Resolves the upcoming Sunday date (YYYY-MM-DD) in Asia/Manila (UTC+8).
 * If called on Sunday, returns that Sunday; on Monday–Saturday, returns the next Sunday.
 */
export function resolveUpcomingSundayDate(
  explicitDate?: string,
  referenceEpochMs = Date.now(),
): string {
  if (explicitDate && /^\d{4}-\d{2}-\d{2}$/.test(explicitDate)) {
    return explicitDate;
  }

  const manilaDate = new Date(referenceEpochMs + MANILA_OFFSET_MS);
  const dayOfWeek = manilaDate.getUTCDay(); // 0 = Sunday
  const daysUntilSunday = (7 - dayOfWeek) % 7;
  const target = new Date(referenceEpochMs + MANILA_OFFSET_MS + daysUntilSunday * DAY_MS);
  return formatDateUtc(target);
}

export function normalizeStaffingRole(rawRole?: string | null): string {
  if (!rawRole || !rawRole.trim()) {
    return 'General Volunteer';
  }
  const trimmed = rawRole.trim();
  const firstPart = trimmed.split(/\s*[/,]\s*/)[0].trim();

  if (/^usher/i.test(firstPart)) return 'Usher';
  if (/^(?:backroom|bkrm)/i.test(firstPart)) return 'Backroom Support';
  if (/^prayer\s*coach|^pc\b/i.test(firstPart)) return 'Prayer Coach';
  if (/^imt/i.test(firstPart)) return 'IMT Support';
  if (/^vmt/i.test(firstPart)) return 'VMT Support';
  if (/^oic/i.test(firstPart)) return 'OIC';

  return firstPart || 'General Volunteer';
}

export function parseSlotTokens(raw?: string | null, emptyMeansAll = false): Set<TimeSlot> {
  const slots = new Set<TimeSlot>();
  if (!raw || !raw.trim()) {
    if (emptyMeansAll) {
      slots.add('9AM');
      slots.add('12NN');
      slots.add('3PM');
    }
    return slots;
  }

  const normalized = raw.toUpperCase();
  if (emptyMeansAll && normalized.includes('ALL')) {
    slots.add('9AM');
    slots.add('12NN');
    slots.add('3PM');
    return slots;
  }

  const tokens = normalized.split(/[,;/]+/).map((t) => t.trim().replace(/\s+/g, ''));
  for (const token of tokens) {
    if (token === '9AM' || token === '9:00AM' || token.startsWith('9AM')) {
      slots.add('9AM');
    }
    if (
      token === '12NN' ||
      token === '12:00NN' ||
      token === '12PM' ||
      token === '12:00PM' ||
      token.startsWith('12NN')
    ) {
      slots.add('12NN');
    }
    if (token === '3PM' || token === '3:00PM' || token.startsWith('3PM')) {
      slots.add('3PM');
    }
  }

  return slots;
}

function getEvaluationWindow(
  year: number,
  monthIndex: number,
): {
  startDate: string;
  endDate: string;
} {
  const monthStart = new Date(Date.UTC(year, monthIndex, 1));
  const endDateObj = new Date(monthStart);
  endDateObj.setUTCDate(endDateObj.getUTCDate() - 1);

  const startDateObj = new Date(Date.UTC(year, monthIndex - 3, 1));
  return {
    startDate: formatDateUtc(startDateObj),
    endDate: formatDateUtc(endDateObj),
  };
}

export async function computeUpcomingSundayForecast(
  supabase: SupabaseClient<Database>,
  sundayDate: string,
): Promise<ComputedUpcomingSundayForecast> {
  const [year, month, day] = sundayDate.split('-').map(Number);
  const monthIndex = month - 1;
  const sundayIndex = Math.min(4, Math.floor((day - 1) / 7));
  const sundayKey = SUNDAY_KEYS[sundayIndex] ?? 'fifth_sunday';
  const ordinalLabel = SUNDAY_ORDINALS[sundayIndex] ?? `${sundayIndex + 1}th Sunday`;
  const { startDate, endDate } = getEvaluationWindow(year, monthIndex);

  const [
    staffingTargets,
    confidenceThresholds,
    timeSlotsSetting,
    volunteerRolesSetting,
    usersResult,
    excusesResult,
    firstStatsResult,
  ] = await Promise.all([
    getAppSettingValue(
      supabase,
      'service_staffing_targets',
      serviceStaffingTargetsSchema,
      DEFAULT_SERVICE_STAFFING_TARGETS,
    ),
    getAppSettingValue(
      supabase,
      'forecast_confidence_thresholds',
      forecastConfidenceThresholdsSchema,
      DEFAULT_FORECAST_CONFIDENCE_THRESHOLDS,
    ),
    getAppSettingValue(
      supabase,
      'service_time_slots',
      serviceTimeSlotsSchema,
      DEFAULT_SERVICE_TIME_SLOTS,
    ),
    getAppSettingValue(supabase, 'volunteer_roles', volunteerRolesSchema, DEFAULT_VOLUNTEER_ROLES),
    supabase
      .from('users')
      .select('id, first_name, last_name, nickname, role, metadata')
      .eq('is_active', true),
    supabase
      .from('service_excuse_sundays')
      .select('user_id, services, services_str')
      .eq('sunday_date', sundayDate),
    supabase.rpc('get_commitment_dashboard_stats', {
      p_start_date: startDate,
      p_end_date: endDate,
      p_page: 1,
      p_page_size: 500,
    }),
  ]);

  if (usersResult.error) {
    throw new Error(`Failed to load volunteer schedules: ${usersResult.error.message}`);
  }
  if (excusesResult.error) {
    throw new Error(`Failed to load Sunday excuses: ${excusesResult.error.message}`);
  }

  const solidThreshold = confidenceThresholds.solid ?? DEFAULT_FORECAST_CONFIDENCE_THRESHOLDS.solid;
  const moderateThreshold =
    confidenceThresholds.moderate ?? DEFAULT_FORECAST_CONFIDENCE_THRESHOLDS.moderate;
  const defaultTurnupRate =
    confidenceThresholds.default_turnup_rate ??
    DEFAULT_FORECAST_CONFIDENCE_THRESHOLDS.default_turnup_rate;

  // Paginate commitment stats if > 500 rows
  const turnupRateByUser = new Map<string, number>();
  if (!firstStatsResult.error) {
    const allStatsRows: CommitmentStatsRow[] = [
      ...((firstStatsResult.data ?? []) as CommitmentStatsRow[]),
    ];
    const totalCount = allStatsRows[0]?.total_count ?? allStatsRows.length;
    if (totalCount > 500) {
      const totalPages = Math.ceil(totalCount / 500);
      const remaining = await Promise.all(
        Array.from({ length: totalPages - 1 }, (_, i) =>
          supabase.rpc('get_commitment_dashboard_stats', {
            p_start_date: startDate,
            p_end_date: endDate,
            p_page: i + 2,
            p_page_size: 500,
          }),
        ),
      );
      for (const pageResult of remaining) {
        if (!pageResult.error && Array.isArray(pageResult.data)) {
          allStatsRows.push(...(pageResult.data as CommitmentStatsRow[]));
        }
      }
    }

    for (const row of allStatsRows) {
      const committed = Number(row.committed ?? 0);
      const attended = Number(row.attended ?? 0);
      const excused = Number(row.excused ?? 0);
      const denominator = Math.max(0, committed - excused);
      const rate =
        denominator > 0 ? Math.min(1, Math.max(0, attended / denominator)) : defaultTurnupRate;
      turnupRateByUser.set(row.user_id, rate);
    }
  }

  // Map excuses per user -> Set<TimeSlot>
  const excusedSlotsByUser = new Map<string, Set<TimeSlot>>();
  for (const row of (excusesResult.data ?? []) as ServiceExcuseSundayRow[]) {
    const rawText = Array.isArray(row.services)
      ? row.services.join(', ')
      : (row.services ?? row.services_str ?? '');
    const parsed = parseSlotTokens(rawText, true);
    const existing = excusedSlotsByUser.get(row.user_id) ?? new Set<TimeSlot>();
    for (const slot of parsed) {
      existing.add(slot);
    }
    excusedSlotsByUser.set(row.user_id, existing);
  }

  const slotLabelMap = new Map<string, string>(
    timeSlotsSetting.map((item) => [item.key, item.label]),
  );
  const staffingRoleKeys = volunteerRolesSetting
    .filter((r) => r.is_active && !r.deleted_at && r.is_staffing_target)
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((r) => r.key);

  const roleOrderMap = new Map<string, number>();
  roleOrderMap.set('OIC', 0);
  volunteerRolesSetting
    .slice()
    .sort((a, b) => a.sort_order - b.sort_order)
    .forEach((r, idx) => {
      if (!roleOrderMap.has(r.key)) {
        roleOrderMap.set(r.key, idx + 1);
      }
    });

  const activeUsers = (usersResult.data ?? []) as ActiveUserRow[];
  const slots: UpcomingSundaySlotSummary[] = [];
  const roleDeficits: UpcomingSundayRoleDeficit[] = [];

  let totalScheduled = 0;
  let totalExcused = 0;
  let totalActivePool = 0;
  let totalExpected = 0;

  for (const slot of TIME_SLOTS) {
    const slotLabel = slotLabelMap.get(slot) ?? slot;
    let scheduled = 0;
    let excused = 0;
    let expectedTurnup = 0;
    let solidCount = 0;
    let moderateCount = 0;
    let atRiskCount = 0;
    const volunteers: UpcomingSundayVolunteerEntry[] = [];

    const expectedByRole = new Map<string, number>();

    for (const user of activeUsers) {
      const metadata = user.metadata as Record<string, unknown> | null;
      const scheduledSlots = parseSlotTokens(
        typeof metadata?.[sundayKey] === 'string' ? (metadata[sundayKey] as string) : null,
        false,
      );
      if (!scheduledSlots.has(slot)) continue;

      scheduled += 1;
      const normalizedRole = normalizeStaffingRole(user.role);
      const isExcused = excusedSlotsByUser.get(user.id)?.has(slot) ?? false;
      if (isExcused) {
        excused += 1;
        volunteers.push({
          fullName: formatVolunteerDisplayName(user),
          role: normalizedRole,
          confidenceTier: 'Excused',
          isExcused: true,
        });
        continue;
      }

      const rate = turnupRateByUser.get(user.id) ?? defaultTurnupRate;
      expectedTurnup += rate;

      let confidenceTier: UpcomingSundayConfidenceTier;
      if (rate >= solidThreshold) {
        solidCount += 1;
        confidenceTier = 'Regular';
      } else if (rate >= moderateThreshold) {
        moderateCount += 1;
        confidenceTier = 'Occasional';
      } else {
        atRiskCount += 1;
        confidenceTier = 'Infrequent';
      }

      volunteers.push({
        fullName: formatVolunteerDisplayName(user),
        role: normalizedRole,
        confidenceTier,
        isExcused: false,
      });

      expectedByRole.set(normalizedRole, (expectedByRole.get(normalizedRole) ?? 0) + rate);
    }

    volunteers.sort((a, b) => {
      const roleOrderA = roleOrderMap.get(a.role) ?? 999;
      const roleOrderB = roleOrderMap.get(b.role) ?? 999;
      if (roleOrderA !== roleOrderB) return roleOrderA - roleOrderB;
      if (a.role !== b.role) return a.role.localeCompare(b.role);
      if (a.isExcused !== b.isExcused) return a.isExcused ? 1 : -1;
      return a.fullName.localeCompare(b.fullName);
    });

    const activePool = Math.max(0, scheduled - excused);
    const expectedTurnupPct = activePool > 0 ? Math.round((expectedTurnup / activePool) * 100) : 0;

    slots.push({
      slot,
      slotLabel,
      scheduled,
      excused,
      activePool,
      expectedTurnup: Number(expectedTurnup.toFixed(1)),
      expectedTurnupPct,
      solidCount,
      moderateCount,
      atRiskCount,
      volunteers,
    });

    totalScheduled += scheduled;
    totalExcused += excused;
    totalActivePool += activePool;
    totalExpected += expectedTurnup;

    const slotTargets = staffingTargets[slot] ?? {};
    for (const roleKey of staffingRoleKeys) {
      const target = Number(slotTargets[roleKey] ?? 0);
      if (target <= 0) continue;
      const roleExpected = expectedByRole.get(roleKey) ?? 0;
      const deficit = Math.max(0, target - Math.round(roleExpected));
      if (deficit > 0) {
        roleDeficits.push({
          slot,
          slotLabel,
          role: roleKey,
          target,
          expectedTurnup: Number(roleExpected.toFixed(1)),
          deficit,
        });
      }
    }
  }

  // Preserve chronological slot order (9AM -> 12NN -> 3PM) and configured volunteer role sort_order.

  const overallTurnupRate =
    totalActivePool > 0 ? Math.round((totalExpected / totalActivePool) * 100) : 0;

  return {
    sundayDate,
    ordinalLabel,
    overallTurnupRate,
    totalScheduled,
    totalExcused,
    totalActivePool,
    totalExpected: Number(totalExpected.toFixed(1)),
    slots,
    roleDeficits,
  };
}

/**
 * Returns a copy of role deficits ordered by largest deficit descending (for top-gap highlights
 * and AI prompt prioritization), preserving chronological slot/role order on ties.
 */
export function sortRoleDeficitsBySeverity(
  deficits: readonly UpcomingSundayRoleDeficit[],
): UpcomingSundayRoleDeficit[] {
  return [...deficits].sort((a, b) => b.deficit - a.deficit);
}
