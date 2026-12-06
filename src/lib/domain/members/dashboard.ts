import type { MemberUserRow } from './api';
import {
  computeAgeDemographics,
  computeCommitmentHeatmap,
  computeRoleDistributions,
} from './dashboard/demographicsAndHeatmap';
import {
  computeDGroupAnalytics,
  computeInactivityAnalytics,
  computeVmtMigrationAnalytics,
} from './dashboard/engagementAnalytics';
import type { MemberDashboardData } from './dashboard/types';

export * from './dashboard/types';
export {
  VMT_METADATA_KEYS,
  getMemberCcfVmtInfo,
  getMetadataStringValue,
  calculateAge,
  parseSundayTimeSlots,
  extractPrimaryRole,
  countSundaysSince,
  normalizeDGroupStatus,
  type MemberCcfVmtInfo,
} from './dashboard/helpers';
export {
  buildInactiveVolunteersCsvExport,
  buildMissingVmtMembersCsvExport,
} from './dashboard/exports';

export function computeMemberDashboardData(
  members: MemberUserRow[],
  asOf: Date = new Date(),
): MemberDashboardData {
  const activeMembers = members.filter((m) => m.is_active !== false);

  return {
    totalActiveMembers: activeMembers.length,
    roleDistributions: computeRoleDistributions(activeMembers),
    ageDemographics: computeAgeDemographics(activeMembers, asOf),
    commitmentHeatmap: computeCommitmentHeatmap(activeMembers),
    dgroupAnalytics: computeDGroupAnalytics(activeMembers),
    inactivityAnalytics: computeInactivityAnalytics(activeMembers, asOf),
    vmtMigrationAnalytics: computeVmtMigrationAnalytics(activeMembers),
  };
}
