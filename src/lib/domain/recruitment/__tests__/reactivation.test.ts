import { describe, expect, it } from 'vitest';

import {
  DEFAULT_REACTIVATION_RULES,
  evaluateMemberReactivationPolicy,
  resolveReactivationRules,
} from '../reactivation';

describe('resolveReactivationRules', () => {
  it('returns default Sunday thresholds when rules are missing', () => {
    expect(resolveReactivationRules(undefined)).toEqual(DEFAULT_REACTIVATION_RULES);
    expect(resolveReactivationRules(null)).toEqual(DEFAULT_REACTIVATION_RULES);
  });

  it('clamps full_recruitment_sundays_threshold to be at least orientation_sundays_threshold', () => {
    expect(
      resolveReactivationRules({
        orientation_sundays_threshold: 20,
        full_recruitment_sundays_threshold: 10,
      }),
    ).toEqual({
      orientation_sundays_threshold: 20,
      full_recruitment_sundays_threshold: 20,
    });
  });
});

describe('evaluateMemberReactivationPolicy', () => {
  const asOf = new Date('2026-12-20T12:00:00+08:00'); // Sunday

  it('returns direct tier when Sundays inactive is at or below orientation threshold (13)', () => {
    // Exactly 13 Sundays before 2026-12-20 is 2026-09-20
    const result = evaluateMemberReactivationPolicy(
      { last_activity: '2026-09-20T09:00:00+08:00', created_at: '2025-01-01T00:00:00Z' },
      undefined,
      asOf,
    );

    expect(result.sundaysInactive).toBe(13);
    expect(result.neverAttended).toBe(false);
    expect(result.tier).toBe('direct');
  });

  it('returns orientation_only tier when Sundays inactive is > 13 and <= 26', () => {
    // 14 Sundays before 2026-12-20 is 2026-09-13
    const result14 = evaluateMemberReactivationPolicy(
      { last_activity: '2026-09-13T09:00:00+08:00', created_at: '2025-01-01T00:00:00Z' },
      undefined,
      asOf,
    );
    expect(result14.sundaysInactive).toBe(14);
    expect(result14.tier).toBe('orientation_only');

    // Exactly 26 Sundays before 2026-12-20 is 2026-06-21
    const result26 = evaluateMemberReactivationPolicy(
      { last_activity: '2026-06-21T09:00:00+08:00', created_at: '2025-01-01T00:00:00Z' },
      undefined,
      asOf,
    );
    expect(result26.sundaysInactive).toBe(26);
    expect(result26.tier).toBe('orientation_only');
  });

  it('returns full_recruitment tier when Sundays inactive exceeds 26', () => {
    // 27 Sundays before 2026-12-20 is 2026-06-14
    const result = evaluateMemberReactivationPolicy(
      { last_activity: '2026-06-14T09:00:00+08:00', created_at: '2025-01-01T00:00:00Z' },
      undefined,
      asOf,
    );

    expect(result.sundaysInactive).toBe(27);
    expect(result.tier).toBe('full_recruitment');
  });

  it('falls back to created_at when member has never attended a service', () => {
    const result = evaluateMemberReactivationPolicy(
      { last_activity: null, created_at: '2026-06-14T09:00:00+08:00' },
      undefined,
      asOf,
    );

    expect(result.neverAttended).toBe(true);
    expect(result.sundaysInactive).toBe(27);
    expect(result.tier).toBe('full_recruitment');
  });

  it('respects custom configured Sunday thresholds', () => {
    const result = evaluateMemberReactivationPolicy(
      { last_activity: '2026-11-08T09:00:00+08:00', created_at: '2025-01-01T00:00:00Z' },
      { orientation_sundays_threshold: 4, full_recruitment_sundays_threshold: 8 },
      asOf,
    );

    expect(result.sundaysInactive).toBe(6);
    expect(result.tier).toBe('orientation_only');
    expect(result.orientationThreshold).toBe(4);
    expect(result.fullRecruitmentThreshold).toBe(8);
  });
});
