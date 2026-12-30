import { describe, expect, it } from 'vitest';

import {
  doesRoleUseEvaluationForm,
  formatDualRoleWithPrayerCoach,
  getNextStepForRole,
  hasPrayerCoachRole,
  hasUsherOrBackroomRole,
  isStepSkippedForRole,
} from '../constants';

describe('recruitment role upgrade helpers', () => {
  it('detects Prayer Coach and Usher/Backroom role tokens', () => {
    expect(hasPrayerCoachRole('Prayer Coach')).toBe(true);
    expect(hasPrayerCoachRole('Usher / Prayer Coach')).toBe(true);
    expect(hasPrayerCoachRole('Usher')).toBe(false);
    expect(hasPrayerCoachRole(null)).toBe(false);

    expect(hasUsherOrBackroomRole('Usher')).toBe(true);
    expect(hasUsherOrBackroomRole('Backroom Support')).toBe(true);
    expect(hasUsherOrBackroomRole('IMT Support / Usher')).toBe(true);
    expect(hasUsherOrBackroomRole('VMT Support')).toBe(false);
    expect(hasUsherOrBackroomRole('IMT Support')).toBe(false);
  });

  it('formats dual role with Prayer Coach appended', () => {
    expect(formatDualRoleWithPrayerCoach('Usher')).toBe('Usher / Prayer Coach');
    expect(formatDualRoleWithPrayerCoach('VMT Support')).toBe('VMT Support / Prayer Coach');
    expect(formatDualRoleWithPrayerCoach('Usher / Prayer Coach')).toBe('Usher / Prayer Coach');
    expect(formatDualRoleWithPrayerCoach('')).toBe('Prayer Coach');
  });

  it('skips Steps 6, 7, and 8 for role_upgrade when source role is Usher or Backroom Support', () => {
    for (const sourceRole of ['Usher', 'Backroom Support', 'VMT Support / Usher']) {
      expect(isStepSkippedForRole(2, 'Prayer Coach', 'role_upgrade', sourceRole)).toBe(false);
      expect(isStepSkippedForRole(3, 'Prayer Coach', 'role_upgrade', sourceRole)).toBe(false);
      expect(isStepSkippedForRole(4, 'Prayer Coach', 'role_upgrade', sourceRole)).toBe(false);
      expect(isStepSkippedForRole(5, 'Prayer Coach', 'role_upgrade', sourceRole)).toBe(false);
      expect(isStepSkippedForRole(6, 'Prayer Coach', 'role_upgrade', sourceRole)).toBe(true);
      expect(isStepSkippedForRole(7, 'Prayer Coach', 'role_upgrade', sourceRole)).toBe(true);
      expect(isStepSkippedForRole(8, 'Prayer Coach', 'role_upgrade', sourceRole)).toBe(true);
      expect(isStepSkippedForRole(9, 'Prayer Coach', 'role_upgrade', sourceRole)).toBe(false);
    }
  });

  it('requires Step 6 and skips Steps 7 and 8 for role_upgrade when source role is VMT or IMT', () => {
    for (const sourceRole of ['VMT Support', 'IMT Support']) {
      expect(isStepSkippedForRole(6, 'Prayer Coach', 'role_upgrade', sourceRole)).toBe(false);
      expect(isStepSkippedForRole(7, 'Prayer Coach', 'role_upgrade', sourceRole)).toBe(true);
      expect(isStepSkippedForRole(8, 'Prayer Coach', 'role_upgrade', sourceRole)).toBe(true);
    }
  });

  it('computes next steps for role_upgrade transitions', () => {
    expect(getNextStepForRole(2, 'Prayer Coach', 2, false, 'role_upgrade', 'Usher')).toBe(3);
    expect(getNextStepForRole(2, 'Prayer Coach', 2, true, 'role_upgrade', 'Usher')).toBe(4);
    expect(getNextStepForRole(3, 'Prayer Coach', 3, false, 'role_upgrade', 'Usher')).toBe(4);
    expect(getNextStepForRole(4, 'Prayer Coach', 4, false, 'role_upgrade', 'Usher')).toBe(5);
    expect(getNextStepForRole(5, 'Prayer Coach', 5, false, 'role_upgrade', 'Usher')).toBe(9);
    expect(
      getNextStepForRole(5, 'Prayer Coach', 5, false, 'role_upgrade', 'Backroom Support'),
    ).toBe(9);
    expect(getNextStepForRole(5, 'Prayer Coach', 5, false, 'role_upgrade', 'VMT Support')).toBe(6);
    expect(getNextStepForRole(5, 'Prayer Coach', 5, false, 'role_upgrade', 'IMT Support')).toBe(6);
    expect(getNextStepForRole(6, 'Prayer Coach', 6, false, 'role_upgrade', 'VMT Support')).toBe(9);
    expect(doesRoleUseEvaluationForm('Prayer Coach', 'role_upgrade')).toBe(true);
  });
});
