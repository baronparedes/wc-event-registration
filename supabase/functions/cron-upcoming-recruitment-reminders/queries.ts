import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database } from '@/shared/database.types.ts';
import type { RecruitmentStepCountItem } from '@/shared/emailTemplates/index.ts';

import type {
  CoachActivityGroup,
  ResolvedCoachContact,
  ScheduledRecruitmentActivity,
} from './types.ts';

const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const SCHEDULABLE_STEPS = [2, 3, 4, 5, 6] as const;

const STEP_LABELS: Record<number, string> = {
  2: 'Interview',
  3: 'Orientation',
  4: 'Observation',
  5: 'Evaluation',
  6: 'Onboarding',
};

function formatDateUtc(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Resolves the upcoming Sunday date (YYYY-MM-DD) in Asia/Manila (UTC+8).
 * If an explicit YYYY-MM-DD date is passed, returns it directly.
 */
export function resolveUpcomingSundayDate(
  explicitDate?: string,
  referenceEpochMs = Date.now(),
): string {
  if (explicitDate && /^\d{4}-\d{2}-\d{2}$/.test(explicitDate)) {
    return explicitDate;
  }

  const manilaNow = new Date(referenceEpochMs + MANILA_OFFSET_MS);
  const dayOfWeek = manilaNow.getUTCDay(); // 0 = Sunday
  const daysUntilSunday = dayOfWeek === 0 ? 0 : 7 - dayOfWeek;
  const target = new Date(
    Date.UTC(
      manilaNow.getUTCFullYear(),
      manilaNow.getUTCMonth(),
      manilaNow.getUTCDate() + daysUntilSunday,
    ),
  );
  return formatDateUtc(target);
}

/**
 * Computes the UTC ISO start (inclusive) and end (exclusive) timestamps for a YYYY-MM-DD
 * calendar day in Asia/Manila (UTC+8).
 */
export function getManilaDayBoundsIso(isoDate: string): { startIso: string; endIso: string } {
  const startDate = new Date(`${isoDate}T00:00:00+08:00`);
  const endDate = new Date(startDate.getTime() + DAY_MS);
  return {
    startIso: startDate.toISOString(),
    endIso: endDate.toISOString(),
  };
}

/**
 * Formats a YYYY-MM-DD date string into a human-readable Manila date label
 * (e.g. "Sunday, January 3, 2027").
 */
export function formatManilaDateLabel(isoDate: string): string {
  const date = new Date(`${isoDate}T12:00:00+08:00`);
  if (Number.isNaN(date.getTime())) {
    return isoDate;
  }
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Manila',
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(date);
}

/**
 * Formats an ISO timestamp into a Manila 12-hour clock label (e.g. "9:00 AM").
 */
export function formatManilaTimeLabel(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Manila',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

export function getRecruitmentStepLabel(stepNumber: number): string {
  return STEP_LABELS[stepNumber] ?? `Step ${stepNumber}`;
}

interface RawScheduledTransactionRow {
  id: string;
  application_id: string;
  step_number: number;
  status: string;
  scheduled_at: string | null;
  assigned_reviewer_id: string | null;
  assigned_reviewer_name: string | null;
  recruitment_applications:
    | {
        id: string;
        auth_user_id: string | null;
        access_token: string | null;
        email: string;
        full_name: string;
        desired_role: string;
        confirmed_role: string | null;
        status: string;
      }
    | Array<{
        id: string;
        auth_user_id: string | null;
        access_token: string | null;
        email: string;
        full_name: string;
        desired_role: string;
        confirmed_role: string | null;
        status: string;
      }>
    | null;
}

/**
 * Fetches all open scheduled recruitment activities (Steps 2-6) for active applicants
 * occurring on the specified Asia/Manila date.
 */
export async function fetchUpcomingRecruitmentActivities(
  supabase: SupabaseClient<Database>,
  targetDate: string,
): Promise<ScheduledRecruitmentActivity[]> {
  const { startIso, endIso } = getManilaDayBoundsIso(targetDate);

  const { data, error } = await supabase
    .from('recruitment_pipeline_transactions')
    .select(
      `
      id,
      application_id,
      step_number,
      status,
      scheduled_at,
      assigned_reviewer_id,
      assigned_reviewer_name,
      recruitment_applications!inner (
        id,
        auth_user_id,
        access_token,
        email,
        full_name,
        desired_role,
        confirmed_role,
        status
      )
    `,
    )
    .in('step_number', [...SCHEDULABLE_STEPS])
    .in('status', ['scheduled', 'in_progress'])
    .gte('scheduled_at', startIso)
    .lt('scheduled_at', endIso)
    .eq('recruitment_applications.status', 'active')
    .order('scheduled_at', { ascending: true });

  if (error) {
    throw new Error(`Failed to fetch scheduled recruitment activities: ${error.message}`);
  }

  const rows = (data ?? []) as unknown as RawScheduledTransactionRow[];
  const activities: ScheduledRecruitmentActivity[] = [];

  for (const row of rows) {
    if (!row.scheduled_at) continue;
    const app = Array.isArray(row.recruitment_applications)
      ? row.recruitment_applications[0]
      : row.recruitment_applications;
    if (!app || app.status !== 'active') continue;

    activities.push({
      transactionId: row.id,
      applicationId: row.application_id,
      authUserId: app.auth_user_id ?? null,
      accessToken: app.access_token?.trim() || null,
      applicantEmail: app.email.trim().toLowerCase(),
      applicantName: app.full_name.trim(),
      role: (app.confirmed_role ?? app.desired_role).trim(),
      stepNumber: row.step_number,
      stepLabel: getRecruitmentStepLabel(row.step_number),
      scheduledAt: row.scheduled_at,
      timeLabel: formatManilaTimeLabel(row.scheduled_at),
      assignedReviewerId: row.assigned_reviewer_id ?? null,
      assignedReviewerName: row.assigned_reviewer_name?.trim() || null,
    });
  }

  activities.sort((a, b) => {
    const timeDiff = new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime();
    if (timeDiff !== 0) return timeDiff;
    if (a.stepNumber !== b.stepNumber) return a.stepNumber - b.stepNumber;
    return a.applicantName.localeCompare(b.applicantName);
  });

  return activities;
}

/**
 * Groups activities with an assigned coach/reviewer by `assignedReviewerId`.
 */
export function groupActivitiesByCoach(
  activities: ScheduledRecruitmentActivity[],
): CoachActivityGroup[] {
  const byCoach = new Map<string, CoachActivityGroup>();

  for (const activity of activities) {
    if (!activity.assignedReviewerId) continue;

    const existing = byCoach.get(activity.assignedReviewerId);
    if (existing) {
      existing.activities.push(activity);
      if (!existing.coachName && activity.assignedReviewerName) {
        existing.coachName = activity.assignedReviewerName;
      }
    } else {
      byCoach.set(activity.assignedReviewerId, {
        coachId: activity.assignedReviewerId,
        coachName: activity.assignedReviewerName ?? 'Recruitment Coach',
        activities: [activity],
      });
    }
  }

  return Array.from(byCoach.values());
}

/**
 * Computes step counts ordered by step number (Steps 2-6), omitting zero-count steps.
 */
export function computeStepCounts(
  activities: ScheduledRecruitmentActivity[],
): RecruitmentStepCountItem[] {
  const counts = new Map<number, number>();
  for (const activity of activities) {
    counts.set(activity.stepNumber, (counts.get(activity.stepNumber) ?? 0) + 1);
  }

  return SCHEDULABLE_STEPS.filter((step) => (counts.get(step) ?? 0) > 0).map((step) => ({
    stepLabel: getRecruitmentStepLabel(step),
    count: counts.get(step) ?? 0,
  }));
}

/**
 * Resolves verified email addresses and linked auth user IDs for assigned coach IDs.
 * Because `assigned_reviewer_id` may reference either `public.users.id` (volunteers/OIC/leaders)
 * or `auth.users.id`, this queries `public.users` on both `id` and `auth_user_id`, then falls
 * back to `supabase.auth.admin.getUserById` for any remaining IDs.
 */
export async function resolveCoachEmails(
  supabase: SupabaseClient<Database>,
  coachIds: string[],
): Promise<Map<string, ResolvedCoachContact>> {
  const uniqueIds = Array.from(new Set(coachIds.filter((id) => id.trim().length > 0)));
  const resolved = new Map<string, ResolvedCoachContact>();
  if (uniqueIds.length === 0) {
    return resolved;
  }

  const sanitizedIds = uniqueIds.map((id) => id.replace(/[^a-zA-Z0-9-]/g, '')).filter(Boolean);
  if (sanitizedIds.length > 0) {
    const idCsv = sanitizedIds.join(',');
    const { data: userRows } = await supabase
      .from('users')
      .select('id, auth_user_id, email, full_name')
      .or(`id.in.(${idCsv}),auth_user_id.in.(${idCsv})`)
      .not('email', 'is', null);

    if (Array.isArray(userRows)) {
      for (const row of userRows) {
        const email = row.email?.trim().toLowerCase();
        if (!email) continue;
        const contact: ResolvedCoachContact = {
          email,
          name: row.full_name?.trim() || undefined,
          authUserId: row.auth_user_id ?? null,
        };
        if (row.id && uniqueIds.includes(row.id)) {
          resolved.set(row.id, contact);
        }
        if (row.auth_user_id && uniqueIds.includes(row.auth_user_id)) {
          resolved.set(row.auth_user_id, contact);
        }
      }
    }
  }

  const missingIds = uniqueIds.filter((id) => !resolved.has(id));
  if (missingIds.length > 0) {
    const authResults = await Promise.allSettled(
      missingIds.map(async (id) => ({
        id,
        res: await supabase.auth.admin.getUserById(id),
      })),
    );

    for (const result of authResults) {
      if (result.status === 'fulfilled') {
        const { id, res } = result.value;
        const email = res.data?.user?.email?.trim().toLowerCase();
        if (!res.error && email) {
          const metaName =
            (res.data?.user?.user_metadata?.full_name as string | undefined)?.trim() ||
            (res.data?.user?.user_metadata?.name as string | undefined)?.trim();
          resolved.set(id, { email, name: metaName, authUserId: id });
        }
      }
    }
  }

  return resolved;
}
