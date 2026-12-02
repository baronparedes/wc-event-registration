import {
  DEFAULT_FORECAST_CONFIDENCE_THRESHOLDS,
  DEFAULT_SERVICE_STAFFING_TARGETS,
  forecastConfidenceThresholdsSchema,
  getAppSettingValue,
  serviceStaffingTargetsSchema,
} from '@/shared/appSettings.ts';
import { RATE_LIMIT_PRESETS } from '@/shared/constants.ts';
import { useEdgeHook } from '@/shared/edge.ts';
import { errorResponse, successResponse } from '@/shared/http.ts';
import { decodeMemberLookupToken } from '@/shared/memberLookupToken.ts';
import { z } from '@/shared/validation.ts';

export type TimeSlot = '9AM' | '12NN' | '3PM';

export type SundayKey =
  | 'first_sunday'
  | 'second_sunday'
  | 'third_sunday'
  | 'fourth_sunday'
  | 'fifth_sunday';

export type MemberSundayCommitments = Record<SundayKey, TimeSlot[]>;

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

function isSundayDateString(dateStr: string): boolean {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return false;
  const date = new Date(Date.UTC(y, m - 1, d));
  return (
    date.getUTCFullYear() === y &&
    date.getUTCMonth() === m - 1 &&
    date.getUTCDate() === d &&
    date.getUTCDay() === 0
  );
}

export const getExcuseSundayForecastRequestSchema = z.object({
  member_token: z.string().trim().min(1).optional(),
  request_date: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Request date must be in YYYY-MM-DD format')
    .refine(isSundayDateString, 'Request date must be a valid Sunday')
    .optional(),
});

export type GetExcuseSundayForecastRequest = z.infer<typeof getExcuseSundayForecastRequestSchema>;

export interface ExcuseSlotForecast {
  slot: TimeSlot;
  target: number;
  scheduled: number;
  excused: number;
  activePool: number;
  expectedTurnup: number;
  deficit: number;
  surplus: number;
  isMemberScheduled: boolean;
  isMemberAlreadyExcused: boolean;
  projectedExpectedTurnupIfExcused: number;
  projectedDeficitIfExcused: number;
  projectedSurplusIfExcused: number;
}

export interface GetExcuseSundayForecastResponse {
  success: true;
  memberCommitments: MemberSundayCommitments;
  hasAnyCommitments: boolean;
  requestDate?: string;
  ordinalLabel?: string;
  roleLabel?: string;
  isRoleFiltered?: boolean;
  slots?: ExcuseSlotForecast[];
}

interface ActiveUserRow {
  id: string;
  role: string | null;
  metadata: Record<string, unknown> | null;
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

export function parseServiceSlots(servicesText?: string | null): Set<TimeSlot> {
  const slots = new Set<TimeSlot>();
  if (!servicesText || !servicesText.trim()) {
    slots.add('9AM');
    slots.add('12NN');
    slots.add('3PM');
    return slots;
  }

  const normalized = servicesText.toUpperCase();
  if (normalized.includes('ALL')) {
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

function parseScheduledSlots(scheduleValue: unknown): Set<TimeSlot> {
  const slots = new Set<TimeSlot>();
  if (typeof scheduleValue !== 'string' || !scheduleValue.trim()) {
    return slots;
  }
  const normalized = scheduleValue.toUpperCase();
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

function extractMemberCommitments(metadata?: Record<string, unknown> | null): {
  memberCommitments: MemberSundayCommitments;
  hasAnyCommitments: boolean;
} {
  const memberCommitments: MemberSundayCommitments = {
    first_sunday: [],
    second_sunday: [],
    third_sunday: [],
    fourth_sunday: [],
    fifth_sunday: [],
  };
  let hasAnyCommitments = false;

  for (const key of SUNDAY_KEYS) {
    const parsed = parseScheduledSlots(metadata?.[key]);
    const ordered = TIME_SLOTS.filter((slot) => parsed.has(slot));
    memberCommitments[key] = ordered;
    if (ordered.length > 0) {
      hasAnyCommitments = true;
    }
  }

  return { memberCommitments, hasAnyCommitments };
}

function formatUtcDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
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
    startDate: formatUtcDate(startDateObj),
    endDate: formatUtcDate(endDateObj),
  };
}

export async function handleGetExcuseSundayForecast(req: Request): Promise<Response> {
  const guard = await useEdgeHook({
    req,
    functionName: 'get-excuse-sunday-forecast',
    method: 'POST',
    schema: getExcuseSundayForecastRequestSchema,
    publicRateLimit: {
      scope: 'get-excuse-sunday-forecast',
      windowMs: RATE_LIMIT_PRESETS.getExcusedMembers.windowMs,
      maxHits: RATE_LIMIT_PRESETS.getExcusedMembers.maxHits,
    },
  });

  if (!guard.valid) {
    return guard.response;
  }

  const { member_token, request_date } = guard.data;
  const supabase = guard.client;
  const corsHeaders = guard.corsHeaders;

  // 1. Resolve requesting member strictly via encrypted member_token OR verified Bearer JWT
  let requestingUserRow: ActiveUserRow;

  if (member_token) {
    const decoded = await decodeMemberLookupToken(member_token);
    if (!decoded?.memberId) {
      return errorResponse(
        corsHeaders,
        400,
        'Invalid or expired member token. Please look up your member ID again.',
      );
    }

    const { data: user, error: userError } = await supabase
      .from('users')
      .select('id, role, metadata, is_active')
      .eq('member_id', decoded.memberId)
      .maybeSingle();

    if (userError || !user || !user.is_active) {
      return errorResponse(corsHeaders, 404, 'Member account not found or inactive');
    }

    requestingUserRow = {
      id: user.id,
      role: user.role,
      metadata: (user.metadata as Record<string, unknown> | null) ?? null,
    };
  } else {
    const authHeader = req.headers.get('authorization')?.trim() ?? '';
    const bearerToken = authHeader.toLowerCase().startsWith('bearer ')
      ? authHeader.slice(7).trim()
      : '';

    if (!bearerToken) {
      return errorResponse(
        corsHeaders,
        401,
        'Authentication or a valid member token is required to view the staffing forecast.',
      );
    }

    const { data: authData, error: authError } = await supabase.auth.getUser(bearerToken);
    if (authError || !authData?.user) {
      return errorResponse(
        corsHeaders,
        401,
        'Invalid authentication session. Please sign in or look up your member ID again.',
      );
    }

    const authEmail = authData.user.email?.trim().toLowerCase();
    const { data: userById } = await supabase
      .from('users')
      .select('id, role, metadata, is_active')
      .eq('id', authData.user.id)
      .maybeSingle();

    let resolved = userById;
    if (!resolved && authEmail) {
      const { data: userByEmail } = await supabase
        .from('users')
        .select('id, role, metadata, is_active')
        .ilike('email', authEmail)
        .maybeSingle();
      resolved = userByEmail;
    }

    if (!resolved || !resolved.is_active) {
      return errorResponse(corsHeaders, 404, 'Member account not found or inactive');
    }

    requestingUserRow = {
      id: resolved.id,
      role: resolved.role,
      metadata: (resolved.metadata as Record<string, unknown> | null) ?? null,
    };
  }

  const requestingUserId = requestingUserRow.id;
  const { memberCommitments, hasAnyCommitments } = extractMemberCommitments(
    requestingUserRow.metadata,
  );

  // Fast path: when request_date is omitted, return member commitments only (used on Step 3 mount)
  if (!request_date) {
    return successResponse(corsHeaders, {
      success: true,
      memberCommitments,
      hasAnyCommitments,
    });
  }

  try {
    const [year, month, day] = request_date.split('-').map(Number);
    const monthIndex = month - 1;
    const sundayIndex = Math.min(4, Math.floor((day - 1) / 7));
    const sundayKey = SUNDAY_KEYS[sundayIndex] ?? 'fifth_sunday';
    const ordinalLabel = SUNDAY_ORDINALS[sundayIndex] ?? `${sundayIndex + 1}th Sunday`;
    const { startDate, endDate } = getEvaluationWindow(year, monthIndex);

    // 2. Fetch settings, active roster, excuses for request_date, and first page of commitment stats in parallel
    const [staffingTargets, confidenceThresholds, usersResult, excusesResult, firstStatsResult] =
      await Promise.all([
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
        supabase.from('users').select('id, role, metadata').eq('is_active', true),
        supabase
          .from('service_excuse_sundays')
          .select('user_id, services, services_str')
          .eq('sunday_date', request_date),
        supabase.rpc('get_commitment_dashboard_stats', {
          p_start_date: startDate,
          p_end_date: endDate,
          p_page: 1,
          p_page_size: 500,
        }),
      ]);

    if (usersResult.error) {
      console.error('[get-excuse-sunday-forecast] Users query error', usersResult.error);
      return errorResponse(corsHeaders, 500, 'Failed to load volunteer schedules');
    }

    if (excusesResult.error) {
      console.error('[get-excuse-sunday-forecast] Excuses query error', excusesResult.error);
      return errorResponse(corsHeaders, 500, 'Failed to load existing excuses');
    }

    const defaultTurnupRate =
      confidenceThresholds.default_turnup_rate ??
      DEFAULT_FORECAST_CONFIDENCE_THRESHOLDS.default_turnup_rate;

    // Build turnup rate map from commitment stats (paginating if > 500 rows)
    const turnupRateByUser = new Map<string, number>();
    if (firstStatsResult.error) {
      console.error(
        '[get-excuse-sunday-forecast] Stats RPC error, falling back to default turnup rate',
        firstStatsResult.error,
      );
    } else {
      const allStatsRows: CommitmentStatsRow[] = [
        ...((firstStatsResult.data ?? []) as CommitmentStatsRow[]),
      ];
      const totalCount = allStatsRows.length > 0 ? Number(allStatsRows[0].total_count ?? 0) : 0;
      const totalPages = Math.ceil(totalCount / 500);

      if (totalPages > 1) {
        const remainingResults = await Promise.all(
          Array.from({ length: totalPages - 1 }, (_, idx) =>
            supabase.rpc('get_commitment_dashboard_stats', {
              p_start_date: startDate,
              p_end_date: endDate,
              p_page: idx + 2,
              p_page_size: 500,
            }),
          ),
        );
        for (const res of remainingResults) {
          if (!res.error && Array.isArray(res.data)) {
            allStatsRows.push(...(res.data as CommitmentStatsRow[]));
          }
        }
      }

      for (const row of allStatsRows) {
        if (!row.user_id) continue;
        const committed = Number(row.committed ?? 0);
        const attended = Number(row.attended ?? 0);
        const excused = Number(row.excused ?? 0);
        const effectiveCommitted = Math.max(0, committed - excused);
        let rate = defaultTurnupRate;
        if (effectiveCommitted > 0) {
          rate = Math.min(1, Math.max(0, attended / effectiveCommitted));
        } else if (attended > 0) {
          rate = 1;
        }
        turnupRateByUser.set(row.user_id, rate);
      }
    }

    // Build excused slots map per user for request_date
    const excusedSlotsByUser = new Map<string, Set<TimeSlot>>();
    for (const row of (excusesResult.data ?? []) as ServiceExcuseSundayRow[]) {
      let servicesStr = row.services_str ?? '';
      if (!servicesStr) {
        if (Array.isArray(row.services)) {
          servicesStr = row.services.join(', ');
        } else if (typeof row.services === 'string') {
          servicesStr = row.services;
        }
      }
      const parsedSlots = parseServiceSlots(servicesStr);
      const existing = excusedSlotsByUser.get(row.user_id) ?? new Set<TimeSlot>();
      for (const s of parsedSlots) {
        existing.add(s);
      }
      excusedSlotsByUser.set(row.user_id, existing);
    }

    const activeUsers = (usersResult.data ?? []) as ActiveUserRow[];
    const memberNormalizedRole = normalizeStaffingRole(requestingUserRow.role);

    // Determine whether the requesting volunteer's role has configured staffing targets
    const staffedRoleKeys = new Set<string>();
    for (const slot of TIME_SLOTS) {
      const slotTargets = staffingTargets[slot] ?? DEFAULT_SERVICE_STAFFING_TARGETS[slot] ?? {};
      for (const roleKey of Object.keys(slotTargets)) {
        staffedRoleKeys.add(roleKey);
      }
    }

    const isRoleFiltered = staffedRoleKeys.has(memberNormalizedRole);
    const roleLabel = isRoleFiltered ? memberNormalizedRole : 'All Roles';

    const memberScheduledSlots = parseScheduledSlots(requestingUserRow.metadata?.[sundayKey]);
    const memberExcusedSlots = excusedSlotsByUser.get(requestingUserId) ?? new Set<TimeSlot>();
    const memberTurnupRate = turnupRateByUser.get(requestingUserId) ?? defaultTurnupRate;

    // 3. Aggregate per-slot forecast
    const slots: ExcuseSlotForecast[] = TIME_SLOTS.map((slot) => {
      const slotTargets = staffingTargets[slot] ?? DEFAULT_SERVICE_STAFFING_TARGETS[slot] ?? {};
      const target = isRoleFiltered
        ? (slotTargets[memberNormalizedRole] ?? 0)
        : Object.values(slotTargets).reduce((sum, val) => sum + val, 0);

      let scheduled = 0;
      let excused = 0;
      let rawExpected = 0;

      for (const user of activeUsers) {
        const userRole = normalizeStaffingRole(user.role);
        if (isRoleFiltered && userRole !== memberNormalizedRole) {
          continue;
        }
        if (!isRoleFiltered && !staffedRoleKeys.has(userRole)) {
          continue;
        }

        const userSlots = parseScheduledSlots(user.metadata?.[sundayKey]);
        if (!userSlots.has(slot)) {
          continue;
        }

        scheduled += 1;
        const isUserExcused = excusedSlotsByUser.get(user.id)?.has(slot) ?? false;
        if (isUserExcused) {
          excused += 1;
        } else {
          rawExpected += turnupRateByUser.get(user.id) ?? defaultTurnupRate;
        }
      }

      const activePool = Math.max(0, scheduled - excused);
      const expectedTurnup = Math.round(rawExpected);
      const deficit = Math.max(0, target - expectedTurnup);
      const surplus = Math.max(0, expectedTurnup - target);

      const isMemberScheduled = memberScheduledSlots.has(slot);
      const isMemberAlreadyExcused = memberExcusedSlots.has(slot);
      const memberCountsInForecast =
        isMemberScheduled &&
        !isMemberAlreadyExcused &&
        (isRoleFiltered || staffedRoleKeys.has(memberNormalizedRole));

      const projectedRawExpected = memberCountsInForecast
        ? Math.max(0, rawExpected - memberTurnupRate)
        : rawExpected;
      const projectedExpectedTurnupIfExcused = Math.round(projectedRawExpected);
      const projectedDeficitIfExcused = Math.max(0, target - projectedExpectedTurnupIfExcused);
      const projectedSurplusIfExcused = Math.max(0, projectedExpectedTurnupIfExcused - target);

      return {
        slot,
        target,
        scheduled,
        excused,
        activePool,
        expectedTurnup,
        deficit,
        surplus,
        isMemberScheduled,
        isMemberAlreadyExcused,
        projectedExpectedTurnupIfExcused,
        projectedDeficitIfExcused,
        projectedSurplusIfExcused,
      };
    });

    return successResponse(corsHeaders, {
      success: true,
      memberCommitments,
      hasAnyCommitments,
      requestDate: request_date,
      ordinalLabel,
      roleLabel,
      isRoleFiltered,
      slots,
    });
  } catch (err) {
    console.error('[get-excuse-sunday-forecast] Unexpected error', err);
    return errorResponse(corsHeaders, 500, 'Failed to compute Sunday staffing forecast');
  }
}
