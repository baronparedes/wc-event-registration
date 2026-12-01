import type { MemberUserRow } from '../api';
import {
  PROMOTED_DGROUP_KEYS,
  VMT_METADATA_KEYS,
  countSundaysSince,
  extractPrimaryRole,
  getMetadataStringValue,
  normalizeDGroupStatus,
} from './helpers';
import {
  INACTIVE_VOLUNTEER_SUNDAYS_THRESHOLD,
  type InactiveVolunteerRow,
  type MemberDGroupAnalytics,
  type MemberDGroupRow,
  type MemberDGroupStatusStat,
  type MemberInactivityAnalytics,
  type MemberVmtMigrationAnalytics,
  type VmtMigrationMissingMemberRow,
} from './types';

export function computeDGroupAnalytics(activeMembers: MemberUserRow[]): MemberDGroupAnalytics {
  const totalActiveMembers = activeMembers.length;
  const referencedLeaders = new Set<string>();

  for (const member of activeMembers) {
    const metadata = (member.metadata as Record<string, unknown> | null) ?? {};
    const leaderVal = getMetadataStringValue(metadata, PROMOTED_DGROUP_KEYS.leader);
    if (leaderVal) {
      referencedLeaders.add(leaderVal.toLowerCase());
    }
  }

  const dgroupRows: MemberDGroupRow[] = [];
  let inDGroupCount = 0;
  let dgroupLeaderCount = 0;
  const statusCounts = new Map<string, number>();

  for (const member of activeMembers) {
    const metadata = (member.metadata as Record<string, unknown> | null) ?? {};
    const leaderVal = getMetadataStringValue(metadata, PROMOTED_DGROUP_KEYS.leader) ?? null;
    const rawStatusVal = getMetadataStringValue(metadata, PROMOTED_DGROUP_KEYS.status) ?? null;
    const memberSinceVal =
      getMetadataStringValue(metadata, PROMOTED_DGROUP_KEYS.memberSince) ?? null;
    const isLeaderVal = getMetadataStringValue(metadata, PROMOTED_DGROUP_KEYS.isLeader);

    const roleStr = typeof member.role === 'string' ? member.role : '';
    const fullNameNorm = (member.full_name ?? '').trim().toLowerCase();

    const isExplicitMember = Boolean(
      rawStatusVal && ['member', 'dgroup member'].includes(rawStatusVal.toLowerCase().trim()),
    );
    const isLeaderByStatus = Boolean(
      rawStatusVal &&
      ['leader', 'dgroup leader', 'head', 'co-leader'].includes(rawStatusVal.toLowerCase().trim()),
    );
    const isLeaderByFlag = Boolean(
      isLeaderVal && ['yes', 'true', '1', 'leader'].includes(isLeaderVal.toLowerCase().trim()),
    );
    const isLeaderByRole = roleStr.toLowerCase().includes('dgroup leader');
    const isLeaderByRef = fullNameNorm !== '' && referencedLeaders.has(fullNameNorm);

    // If metadata explicitly declares "member", they are strictly a member (never a leader)
    const isDGroupLeader =
      !isExplicitMember && (isLeaderByStatus || isLeaderByFlag || isLeaderByRole || isLeaderByRef);
    const hasDGroup = Boolean(leaderVal || rawStatusVal || memberSinceVal || isDGroupLeader);

    if (hasDGroup) {
      inDGroupCount++;
    }
    if (isDGroupLeader) {
      dgroupLeaderCount++;
    }

    const statusVal = normalizeDGroupStatus(rawStatusVal);
    if (statusVal) {
      statusCounts.set(statusVal, (statusCounts.get(statusVal) ?? 0) + 1);
    }

    dgroupRows.push({
      id: member.id,
      memberId: member.member_id,
      fullName: member.full_name,
      role: extractPrimaryRole(member.role),
      avatarObjectKey: member.avatar_object_key,
      hasDGroup,
      dgroupLeader: leaderVal,
      dgroupStatus: statusVal,
      dgroupMemberSince: memberSinceVal,
      isDGroupLeader,
    });
  }

  const missingDGroupCount = totalActiveMembers - inDGroupCount;
  const coveragePercentage =
    totalActiveMembers > 0 ? Math.round((inDGroupCount / totalActiveMembers) * 1000) / 10 : 0;
  const dgroupMemberCount = Math.max(0, inDGroupCount - dgroupLeaderCount);

  const statusBreakdown: MemberDGroupStatusStat[] = Array.from(statusCounts.entries())
    .map(([status, count]) => ({
      status,
      count,
      percentage: inDGroupCount > 0 ? Math.round((count / inDGroupCount) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.count - a.count);

  return {
    totalMembers: totalActiveMembers,
    inDGroupCount,
    missingDGroupCount,
    coveragePercentage,
    dgroupLeaderCount,
    dgroupMemberCount,
    statusBreakdown,
    members: dgroupRows,
  };
}

export function computeInactivityAnalytics(
  activeMembers: MemberUserRow[],
  asOf: Date,
): MemberInactivityAnalytics {
  const totalActiveMembers = activeMembers.length;
  const inactiveMembers: InactiveVolunteerRow[] = [];

  for (const member of activeMembers) {
    const hasActivity =
      typeof member.last_activity === 'string' && member.last_activity.trim() !== '';
    const referenceIso = hasActivity ? member.last_activity : member.created_at;
    const sundaysElapsed = countSundaysSince(referenceIso, asOf);

    if (sundaysElapsed !== null && sundaysElapsed > INACTIVE_VOLUNTEER_SUNDAYS_THRESHOLD) {
      inactiveMembers.push({
        id: member.id,
        memberId: member.member_id,
        fullName: member.full_name,
        role: extractPrimaryRole(member.role),
        email: member.email ?? null,
        phone: member.phone ?? null,
        avatarObjectKey: member.avatar_object_key,
        lastActivity: hasActivity ? (member.last_activity ?? null) : null,
        sundaysInactive: sundaysElapsed,
        neverAttended: !hasActivity,
      });
    }
  }

  inactiveMembers.sort((a, b) => {
    if (b.sundaysInactive !== a.sundaysInactive) {
      return b.sundaysInactive - a.sundaysInactive;
    }
    return (a.fullName ?? '').localeCompare(b.fullName ?? '');
  });

  const inactiveCount = inactiveMembers.length;
  return {
    thresholdSundays: INACTIVE_VOLUNTEER_SUNDAYS_THRESHOLD,
    inactiveCount,
    percentage:
      totalActiveMembers > 0 ? Math.round((inactiveCount / totalActiveMembers) * 1000) / 10 : 0,
    members: inactiveMembers,
  };
}

export function computeVmtMigrationAnalytics(
  activeMembers: MemberUserRow[],
): MemberVmtMigrationAnalytics {
  const totalActiveMembers = activeMembers.length;
  const vmtMissingMembers: VmtMigrationMissingMemberRow[] = [];
  let migratedCount = 0;
  let missingBothCount = 0;
  let missingIdOnlyCount = 0;
  let missingDateOnlyCount = 0;

  for (const member of activeMembers) {
    const metadata = (member.metadata as Record<string, unknown> | null) ?? {};
    const ccfVmtId = getMetadataStringValue(metadata, VMT_METADATA_KEYS.id) ?? null;
    const ccfVmtDate = getMetadataStringValue(metadata, VMT_METADATA_KEYS.date) ?? null;
    const hasCcfVmtId = Boolean(ccfVmtId);
    const hasCcfVmtDate = Boolean(ccfVmtDate);

    if (hasCcfVmtId && hasCcfVmtDate) {
      migratedCount++;
      continue;
    }

    if (!hasCcfVmtId && !hasCcfVmtDate) {
      missingBothCount++;
    } else if (!hasCcfVmtId) {
      missingIdOnlyCount++;
    } else {
      missingDateOnlyCount++;
    }

    vmtMissingMembers.push({
      id: member.id,
      memberId: member.member_id,
      fullName: member.full_name,
      role: extractPrimaryRole(member.role),
      email: member.email ?? null,
      phone: member.phone ?? null,
      avatarObjectKey: member.avatar_object_key,
      hasCcfVmtId,
      hasCcfVmtDate,
      ccfVmtId,
      ccfVmtDate,
    });
  }

  // Sort missing-both first, then partial records, then alphabetically by full name
  vmtMissingMembers.sort((a, b) => {
    const aMissingBoth = !a.hasCcfVmtId && !a.hasCcfVmtDate ? 0 : 1;
    const bMissingBoth = !b.hasCcfVmtId && !b.hasCcfVmtDate ? 0 : 1;
    if (aMissingBoth !== bMissingBoth) {
      return aMissingBoth - bMissingBoth;
    }
    return (a.fullName ?? '').localeCompare(b.fullName ?? '');
  });

  const missingCount = vmtMissingMembers.length;
  return {
    totalMembers: totalActiveMembers,
    migratedCount,
    missingCount,
    missingBothCount,
    missingIdOnlyCount,
    missingDateOnlyCount,
    migratedPercentage:
      totalActiveMembers > 0 ? Math.round((migratedCount / totalActiveMembers) * 1000) / 10 : 0,
    missingPercentage:
      totalActiveMembers > 0 ? Math.round((missingCount / totalActiveMembers) * 1000) / 10 : 0,
    missingMembers: vmtMissingMembers,
  };
}
