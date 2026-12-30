import { describe, expect, it } from 'vitest';

import { getRecruitmentRoleBadgeClassName } from '../roleBadgeStyles';

describe('getRecruitmentRoleBadgeClassName', () => {
  it('returns distinct tinted badge classes for known recruitment roles', () => {
    expect(getRecruitmentRoleBadgeClassName('Usher')).toContain('sky');
    expect(getRecruitmentRoleBadgeClassName('Prayer Coach')).toContain('violet');
    expect(getRecruitmentRoleBadgeClassName('VMT Support')).toContain('emerald');
    expect(getRecruitmentRoleBadgeClassName('IMT Support')).toContain('indigo');
    expect(getRecruitmentRoleBadgeClassName('Backroom Support')).toContain('amber');
  });

  it('falls back to primary tint for empty or custom roles', () => {
    expect(getRecruitmentRoleBadgeClassName(null)).toContain('text-primary');
    expect(getRecruitmentRoleBadgeClassName('')).toContain('text-primary');
    expect(getRecruitmentRoleBadgeClassName('Usher / Prayer Coach')).toContain('text-primary');
  });
});
