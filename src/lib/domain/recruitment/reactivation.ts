import { countSundaysSince } from '@/lib/domain/members/dashboard/helpers';

import type { RecruitmentReactivationRules } from './types';

export const DEFAULT_REACTIVATION_RULES: RecruitmentReactivationRules = {
  orientation_sundays_threshold: 13,
  full_recruitment_sundays_threshold: 26,
};

export type ReactivationPolicyTier = 'direct' | 'orientation_only' | 'full_recruitment';

export type MemberReactivationPolicyEvaluation = {
  sundaysInactive: number;
  neverAttended: boolean;
  referenceDateIso: string | null;
  tier: ReactivationPolicyTier;
  orientationThreshold: number;
  fullRecruitmentThreshold: number;
};

export function resolveReactivationRules(
  rules?: Partial<RecruitmentReactivationRules> | null,
): RecruitmentReactivationRules {
  const orientation =
    typeof rules?.orientation_sundays_threshold === 'number' &&
    Number.isFinite(rules.orientation_sundays_threshold) &&
    rules.orientation_sundays_threshold >= 0
      ? Math.floor(rules.orientation_sundays_threshold)
      : DEFAULT_REACTIVATION_RULES.orientation_sundays_threshold;

  const fullRecruitmentRaw =
    typeof rules?.full_recruitment_sundays_threshold === 'number' &&
    Number.isFinite(rules.full_recruitment_sundays_threshold) &&
    rules.full_recruitment_sundays_threshold >= 0
      ? Math.floor(rules.full_recruitment_sundays_threshold)
      : DEFAULT_REACTIVATION_RULES.full_recruitment_sundays_threshold;

  return {
    orientation_sundays_threshold: orientation,
    full_recruitment_sundays_threshold: Math.max(orientation, fullRecruitmentRaw),
  };
}

/**
 * Evaluates which reactivation policy tier applies to a deactivated member based on
 * the number of Sundays elapsed since their last service attendance (or account creation
 * if they never attended a Sunday service).
 */
export function evaluateMemberReactivationPolicy(
  member: {
    last_activity?: string | null;
    created_at?: string | null;
  },
  rules?: Partial<RecruitmentReactivationRules> | null,
  asOf: Date = new Date(),
): MemberReactivationPolicyEvaluation {
  const resolved = resolveReactivationRules(rules);
  const hasActivity =
    typeof member.last_activity === 'string' && member.last_activity.trim() !== '';
  const referenceDateIso = hasActivity
    ? (member.last_activity ?? null)
    : (member.created_at ?? null);
  const sundaysInactive = countSundaysSince(referenceDateIso, asOf) ?? 0;

  let tier: ReactivationPolicyTier = 'direct';
  if (sundaysInactive > resolved.full_recruitment_sundays_threshold) {
    tier = 'full_recruitment';
  } else if (sundaysInactive > resolved.orientation_sundays_threshold) {
    tier = 'orientation_only';
  }

  return {
    sundaysInactive,
    neverAttended: !hasActivity,
    referenceDateIso,
    tier,
    orientationThreshold: resolved.orientation_sundays_threshold,
    fullRecruitmentThreshold: resolved.full_recruitment_sundays_threshold,
  };
}
