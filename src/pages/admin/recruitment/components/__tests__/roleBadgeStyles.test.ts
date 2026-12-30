import { describe, expect, it } from 'vitest';

import { getRecruitmentRoleBadgeVariant } from '../roleBadgeStyles';

describe('getRecruitmentRoleBadgeVariant', () => {
  it('maps known recruitment roles to theme Badge variants', () => {
    expect(getRecruitmentRoleBadgeVariant('Usher')).toBe('default');
    expect(getRecruitmentRoleBadgeVariant('Prayer Coach')).toBe('tertiary');
    expect(getRecruitmentRoleBadgeVariant('VMT Support')).toBe('secondary');
    expect(getRecruitmentRoleBadgeVariant('IMT Support')).toBe('accent');
    expect(getRecruitmentRoleBadgeVariant('Backroom Support')).toBe('primaryOutline');
  });

  it('falls back to default primary theme variant for empty or custom roles', () => {
    expect(getRecruitmentRoleBadgeVariant(null)).toBe('default');
    expect(getRecruitmentRoleBadgeVariant('')).toBe('default');
    expect(getRecruitmentRoleBadgeVariant('Usher / Prayer Coach')).toBe('default');
  });
});
