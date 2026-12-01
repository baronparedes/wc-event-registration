import type { MemberUserRow } from '../api';
import {
  SUNDAYS_CONFIG,
  TIME_SLOTS_CONFIG,
  calculateAge,
  extractPrimaryRole,
  parseSundayTimeSlots,
} from './helpers';
import type {
  MemberAgeBracketStat,
  MemberAgeDemographics,
  MemberRoleStat,
  MemberSundayCommitmentHeatmap,
  MemberSundayCommitmentMember,
  MemberSundayCommitmentSlot,
} from './types';

export function computeRoleDistributions(activeMembers: MemberUserRow[]): MemberRoleStat[] {
  const totalActiveMembers = activeMembers.length;
  const roleCounts = new Map<string, number>();

  for (const member of activeMembers) {
    const role = extractPrimaryRole(member.role);
    roleCounts.set(role, (roleCounts.get(role) ?? 0) + 1);
  }

  return Array.from(roleCounts.entries())
    .map(([role, count]) => ({
      role,
      count,
      percentage: totalActiveMembers > 0 ? Math.round((count / totalActiveMembers) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.count - a.count);
}

export function computeAgeDemographics(
  activeMembers: MemberUserRow[],
  asOf: Date,
): MemberAgeDemographics {
  const totalActiveMembers = activeMembers.length;
  const bracketsDefinition: Array<{
    bracket: string;
    minAge?: number;
    maxAge?: number;
  }> = [
    { bracket: '< 18', maxAge: 17 },
    { bracket: '18–24', minAge: 18, maxAge: 24 },
    { bracket: '25–34', minAge: 25, maxAge: 34 },
    { bracket: '35–44', minAge: 35, maxAge: 44 },
    { bracket: '45–54', minAge: 45, maxAge: 54 },
    { bracket: '55–64', minAge: 55, maxAge: 64 },
    { bracket: '65+', minAge: 65 },
    { bracket: 'Unspecified' },
  ];

  const bracketCounts = new Map<string, number>();
  for (const b of bracketsDefinition) {
    bracketCounts.set(b.bracket, 0);
  }

  const validAges: number[] = [];
  for (const member of activeMembers) {
    const age = calculateAge(member.date_of_birth, asOf);
    if (age === null) {
      bracketCounts.set('Unspecified', (bracketCounts.get('Unspecified') ?? 0) + 1);
    } else {
      validAges.push(age);
      if (age < 18) {
        bracketCounts.set('< 18', (bracketCounts.get('< 18') ?? 0) + 1);
      } else if (age <= 24) {
        bracketCounts.set('18–24', (bracketCounts.get('18–24') ?? 0) + 1);
      } else if (age <= 34) {
        bracketCounts.set('25–34', (bracketCounts.get('25–34') ?? 0) + 1);
      } else if (age <= 44) {
        bracketCounts.set('35–44', (bracketCounts.get('35–44') ?? 0) + 1);
      } else if (age <= 54) {
        bracketCounts.set('45–54', (bracketCounts.get('45–54') ?? 0) + 1);
      } else if (age <= 64) {
        bracketCounts.set('55–64', (bracketCounts.get('55–64') ?? 0) + 1);
      } else {
        bracketCounts.set('65+', (bracketCounts.get('65+') ?? 0) + 1);
      }
    }
  }

  const totalWithDob = validAges.length;
  let averageAge: number | null = null;
  let medianAge: number | null = null;

  if (totalWithDob > 0) {
    const sum = validAges.reduce((acc, curr) => acc + curr, 0);
    averageAge = Math.round((sum / totalWithDob) * 10) / 10;

    const sortedAges = [...validAges].sort((a, b) => a - b);
    const mid = Math.floor(sortedAges.length / 2);
    medianAge =
      sortedAges.length % 2 !== 0
        ? sortedAges[mid]
        : Math.round(((sortedAges[mid - 1] + sortedAges[mid]) / 2) * 10) / 10;
  }

  const ageBrackets: MemberAgeBracketStat[] = bracketsDefinition.map((def) => {
    const count = bracketCounts.get(def.bracket) ?? 0;
    return {
      bracket: def.bracket,
      minAge: def.minAge,
      maxAge: def.maxAge,
      count,
      percentage: totalActiveMembers > 0 ? Math.round((count / totalActiveMembers) * 1000) / 10 : 0,
    };
  });

  return {
    totalWithDob,
    totalMembers: totalActiveMembers,
    averageAge,
    medianAge,
    coveragePercentage:
      totalActiveMembers > 0 ? Math.round((totalWithDob / totalActiveMembers) * 1000) / 10 : 0,
    brackets: ageBrackets,
  };
}

export function computeCommitmentHeatmap(
  activeMembers: MemberUserRow[],
): MemberSundayCommitmentHeatmap {
  const slotMap = new Map<string, MemberSundayCommitmentMember[]>();
  for (const s of SUNDAYS_CONFIG) {
    for (const t of TIME_SLOTS_CONFIG) {
      slotMap.set(`${s.key}_${t.key}`, []);
    }
  }

  const committedMembersSet = new Set<string>();

  for (const member of activeMembers) {
    const metadata = (member.metadata as Record<string, unknown> | null) ?? {};
    let hasAnyCommitment = false;

    for (const s of SUNDAYS_CONFIG) {
      const rawSundayVal = metadata[s.key];
      const parsedSlots = parseSundayTimeSlots(rawSundayVal);

      for (const slot of parsedSlots) {
        const key = `${s.key}_${slot}`;
        const list = slotMap.get(key);
        if (list) {
          list.push({
            id: member.id,
            fullName: member.full_name,
            role: extractPrimaryRole(member.role),
            avatarObjectKey: member.avatar_object_key,
          });
          hasAnyCommitment = true;
        }
      }
    }

    if (hasAnyCommitment) {
      committedMembersSet.add(member.id);
    }
  }

  const totalCommittedMembers = committedMembersSet.size;
  let maxSlotCount = 0;

  const slots: MemberSundayCommitmentSlot[] = [];
  for (const s of SUNDAYS_CONFIG) {
    for (const t of TIME_SLOTS_CONFIG) {
      const list = slotMap.get(`${s.key}_${t.key}`) ?? [];
      const count = list.length;
      if (count > maxSlotCount) {
        maxSlotCount = count;
      }

      slots.push({
        sundayKey: s.key,
        sundayLabel: s.label,
        timeSlot: t.key,
        timeSlotLabel: t.label,
        count,
        percentage:
          totalCommittedMembers > 0 ? Math.round((count / totalCommittedMembers) * 1000) / 10 : 0,
        members: list,
      });
    }
  }

  return {
    slots,
    maxCount: maxSlotCount,
    totalCommittedMembers,
    sundays: SUNDAYS_CONFIG.map((s) => ({
      key: s.key,
      label: s.label,
      shortLabel: s.shortLabel,
    })),
    timeSlots: TIME_SLOTS_CONFIG.map((t) => ({
      key: t.key,
      label: t.label,
    })),
  };
}
