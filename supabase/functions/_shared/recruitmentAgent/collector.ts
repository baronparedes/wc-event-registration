import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database } from '@/shared/database.types.ts';

import {
  type CollectedApplicantSignal,
  type CollectedCoachInfo,
  type PipelineSnapshot,
  type RunRecruitmentAgentPayload,
  extractUserGender,
  isOicRole,
  normalizeGenderValue,
} from './types.ts';

const COACH_ROLES_PRIORITY = [
  'Prayer Coach',
  'OIC',
  'VMT Support',
  'IMT Support',
  'Backroom Support',
];
const SCHEDULABLE_STEPS = new Set([2, 3, 4, 5]);
const ACTIVE_TX_STATUSES = new Set(['scheduled', 'in_progress']);
const STALLED_DAYS_THRESHOLD = 10;
const ARCHIVE_DAYS_THRESHOLD = 30;
const ENDORSEMENT_NUDGE_DAYS_THRESHOLD = 5;

function getUpcomingSundaysManila(now: Date, count = 4): string[] {
  const manilaMs = now.getTime() + 8 * 60 * 60 * 1000;
  const manilaDate = new Date(manilaMs);
  const dayOfWeek = manilaDate.getUTCDay();
  const daysUntilSunday = dayOfWeek === 0 ? 7 : 7 - dayOfWeek;

  const sundays: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const target = new Date(manilaMs + (daysUntilSunday + i * 7) * 24 * 60 * 60 * 1000);
    const yyyy = target.getUTCFullYear();
    const mm = String(target.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(target.getUTCDate()).padStart(2, '0');
    sundays.push(`${yyyy}-${mm}-${dd}`);
  }
  return sundays;
}

function diffDays(now: Date, isoDate: string | null | undefined): number {
  if (!isoDate) return 0;
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return 0;
  return Math.max(0, Math.floor((now.getTime() - parsed.getTime()) / (24 * 60 * 60 * 1000)));
}

function extractDGroupLeader(dgroupInfo: unknown): { name: string | null; email: string | null } {
  if (!dgroupInfo || typeof dgroupInfo !== 'object' || Array.isArray(dgroupInfo)) {
    return { name: null, email: null };
  }
  const obj = dgroupInfo as Record<string, unknown>;
  const name =
    typeof obj.leader_name === 'string' && obj.leader_name.trim() ? obj.leader_name.trim() : null;
  const email =
    typeof obj.leader_email === 'string' && obj.leader_email.trim()
      ? obj.leader_email.trim()
      : null;
  return { name, email };
}

export async function collectPipelineSnapshot(
  supabase: SupabaseClient<Database>,
  filters: Pick<RunRecruitmentAgentPayload, 'stepNumber' | 'role' | 'applicationId'>,
  now = new Date(),
): Promise<PipelineSnapshot> {
  let appQuery = supabase
    .from('recruitment_applications')
    .select(
      'id, full_name, nickname, gender, email, phone, desired_role, confirmed_role, current_step, application_type, status, dgroup_approval_id, dgroup_info, survey_score, survey_total, created_at, updated_at',
    )
    .eq('status', 'active')
    .order('updated_at', { ascending: true })
    .limit(60);

  if (filters.applicationId) {
    appQuery = appQuery.eq('id', filters.applicationId);
  }
  if (filters.stepNumber) {
    appQuery = appQuery.eq('current_step', filters.stepNumber);
  }
  if (filters.role) {
    appQuery = appQuery.or(`desired_role.eq.${filters.role},confirmed_role.eq.${filters.role}`);
  }

  const [appsResult, coachesResult] = await Promise.all([
    appQuery,
    supabase
      .from('users')
      .select('id, full_name, role, category, metadata')
      .eq('is_active', true)
      .order('full_name', { ascending: true })
      .limit(200),
  ]);

  if (appsResult.error) {
    throw new Error(`Failed to fetch active recruitment applications: ${appsResult.error.message}`);
  }

  const applications = appsResult.data ?? [];
  const applicationIds = applications.map((a) => a.id);

  const [txResult, approvalsResult] = await Promise.all([
    applicationIds.length > 0
      ? supabase
          .from('recruitment_pipeline_transactions')
          .select(
            'application_id, step_number, attempt_number, status, scheduled_at, assigned_reviewer_id, assigned_reviewer_name, notes, created_at',
          )
          .in('application_id', applicationIds)
          .order('created_at', { ascending: false })
      : Promise.resolve({ data: [], error: null }),
    applicationIds.length > 0
      ? supabase
          .from('approval_requests')
          .select('id, entity_id, status, created_at, updated_at')
          .eq('entity_type', 'recruitment_endorsement')
          .in('entity_id', applicationIds)
          .order('created_at', { ascending: false })
      : Promise.resolve({ data: [], error: null }),
  ]);

  const transactions = txResult.data ?? [];
  const approvals = approvalsResult.data ?? [];

  // Map coach active assignment counts across all active transactions
  const coachLoadMap = new Map<string, number>();
  for (const tx of transactions) {
    if (tx.assigned_reviewer_id && ACTIVE_TX_STATUSES.has(tx.status)) {
      coachLoadMap.set(
        tx.assigned_reviewer_id,
        (coachLoadMap.get(tx.assigned_reviewer_id) ?? 0) + 1,
      );
    }
  }

  // Group transactions and approvals by application_id
  const txByApp = new Map<string, typeof transactions>();
  for (const tx of transactions) {
    const list = txByApp.get(tx.application_id) ?? [];
    list.push(tx);
    txByApp.set(tx.application_id, list);
  }

  const approvalByApp = new Map<string, (typeof approvals)[number]>();
  for (const approval of approvals) {
    if (!approvalByApp.has(approval.entity_id)) {
      approvalByApp.set(approval.entity_id, approval);
    }
  }

  const signals: CollectedApplicantSignal[] = applications.map((app) => {
    const appTxs = txByApp.get(app.id) ?? [];
    const currentStepTx = appTxs.find((t) => t.step_number === app.current_step) ?? null;
    const latestTx = appTxs[0] ?? null;
    const latestActivityIso = latestTx?.created_at ?? app.updated_at ?? app.created_at;
    const daysSinceActivity = diffDays(now, latestActivityIso);

    const approval = approvalByApp.get(app.id);
    let endorsementStatus: 'approved' | 'pending' | 'rejected' | 'missing' = 'missing';
    let endorsementPendingDays: number | null = null;
    if (approval) {
      if (approval.status === 'approved') {
        endorsementStatus = 'approved';
      } else if (approval.status === 'pending') {
        endorsementStatus = 'pending';
        endorsementPendingDays = diffDays(now, approval.created_at);
      } else if (approval.status === 'rejected') {
        endorsementStatus = 'rejected';
      }
    }

    const hasTriageNote = appTxs.some(
      (t) =>
        t.step_number === 1 &&
        typeof t.notes === 'string' &&
        t.notes.toLowerCase().includes('[ai screening triage]'),
    );

    const isSchedulableStep = SCHEDULABLE_STEPS.has(app.current_step);
    const isUnscheduledCoaching =
      isSchedulableStep && (!currentStepTx || currentStepTx.status === 'pending');
    const isMissingCoach =
      isSchedulableStep &&
      Boolean(
        currentStepTx &&
        ACTIVE_TX_STATUSES.has(currentStepTx.status) &&
        !currentStepTx.assigned_reviewer_id,
      );

    const scheduledDateMs = currentStepTx?.scheduled_at
      ? new Date(currentStepTx.scheduled_at).getTime()
      : null;
    const isPastScheduledWithCoach = Boolean(
      currentStepTx &&
      ACTIVE_TX_STATUSES.has(currentStepTx.status) &&
      currentStepTx.assigned_reviewer_id &&
      scheduledDateMs !== null &&
      !Number.isNaN(scheduledDateMs) &&
      scheduledDateMs < now.getTime(),
    );

    const leader = extractDGroupLeader(app.dgroup_info);

    return {
      id: app.id,
      full_name: app.full_name,
      nickname: app.nickname,
      gender: normalizeGenderValue(app.gender),
      email: app.email,
      phone: app.phone,
      desired_role: app.desired_role,
      confirmed_role: app.confirmed_role,
      current_step: app.current_step,
      application_type: app.application_type,
      created_at: app.created_at,
      updated_at: app.updated_at,
      days_since_activity: daysSinceActivity,
      latest_step_status: currentStepTx?.status ?? null,
      latest_scheduled_at: currentStepTx?.scheduled_at ?? null,
      assigned_reviewer_id: currentStepTx?.assigned_reviewer_id ?? null,
      assigned_reviewer_name: currentStepTx?.assigned_reviewer_name ?? null,
      endorsement_status: endorsementStatus,
      endorsement_pending_days: endorsementPendingDays,
      dgroup_leader_name: leader.name,
      dgroup_leader_email: leader.email,
      survey_score: app.survey_score,
      survey_total: app.survey_total,
      has_triage_note: hasTriageNote,
      flags: {
        unscheduled_coaching: isUnscheduledCoaching,
        missing_coach: isMissingCoach,
        stalled: daysSinceActivity >= STALLED_DAYS_THRESHOLD,
        archive_candidate: daysSinceActivity >= ARCHIVE_DAYS_THRESHOLD,
        needs_endorsement_nudge:
          endorsementStatus === 'pending' &&
          (endorsementPendingDays ?? 0) >= ENDORSEMENT_NUDGE_DAYS_THRESHOLD,
        needs_screening_triage:
          app.current_step <= 2 && app.survey_total !== null && !hasTriageNote,
        orientation_batch_candidate: app.current_step === 3 && isUnscheduledCoaching,
        completion_ready: isPastScheduledWithCoach,
      },
    };
  });

  const allMappedCoaches: CollectedCoachInfo[] = (coachesResult.data ?? [])
    .filter((u) => {
      const r = (u.role ?? '').toLowerCase();
      return COACH_ROLES_PRIORITY.some((allowed) => r.includes(allowed.toLowerCase()));
    })
    .map((u) => ({
      id: u.id,
      full_name: u.full_name,
      role: u.role ?? 'Volunteer',
      is_oic: isOicRole(u.role),
      gender: extractUserGender(u.metadata, u.category),
      active_assignments: coachLoadMap.get(u.id) ?? 0,
    }))
    .sort(
      (a, b) =>
        a.active_assignments - b.active_assignments || a.full_name.localeCompare(b.full_name),
    );

  // Always retain all active OICs (for Step 2 same-gender interview matching) plus up to 20 other coaches
  const oicCoaches = allMappedCoaches.filter((c) => c.is_oic);
  const otherCoaches = allMappedCoaches.filter((c) => !c.is_oic).slice(0, 20);
  const coaches: CollectedCoachInfo[] = [...oicCoaches, ...otherCoaches];

  return {
    scanned_at_iso: now.toISOString(),
    upcoming_sundays: getUpcomingSundaysManila(now, 4),
    total_active_applicants: signals.length,
    applicants: signals,
    coaches,
  };
}
