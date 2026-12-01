export type MemberRoleStat = {
  role: string;
  count: number;
  percentage: number;
};

export type MemberAgeBracketStat = {
  bracket: string;
  minAge?: number;
  maxAge?: number;
  count: number;
  percentage: number;
};

export type MemberAgeDemographics = {
  totalWithDob: number;
  totalMembers: number;
  averageAge: number | null;
  medianAge: number | null;
  coveragePercentage: number;
  brackets: MemberAgeBracketStat[];
};

export type MemberSundayCommitmentMember = {
  id: string;
  fullName: string;
  role: string;
  avatarObjectKey: string | null;
};

export type MemberSundayCommitmentSlot = {
  sundayKey: 'first_sunday' | 'second_sunday' | 'third_sunday' | 'fourth_sunday' | 'fifth_sunday';
  sundayLabel: string;
  timeSlot: '9AM' | '12NN' | '3PM';
  timeSlotLabel: string;
  count: number;
  percentage: number;
  members: MemberSundayCommitmentMember[];
};

export type MemberSundayCommitmentHeatmap = {
  slots: MemberSundayCommitmentSlot[];
  maxCount: number;
  totalCommittedMembers: number;
  sundays: Array<{
    key: 'first_sunday' | 'second_sunday' | 'third_sunday' | 'fourth_sunday' | 'fifth_sunday';
    label: string;
    shortLabel: string;
  }>;
  timeSlots: Array<{
    key: '9AM' | '12NN' | '3PM';
    label: string;
  }>;
};

export type MemberDGroupRow = {
  id: string;
  memberId: string;
  fullName: string;
  role: string;
  avatarObjectKey: string | null;
  hasDGroup: boolean;
  dgroupLeader: string | null;
  dgroupStatus: string | null;
  dgroupMemberSince: string | null;
  isDGroupLeader: boolean;
};

export type MemberDGroupStatusStat = {
  status: string;
  count: number;
  percentage: number;
};

export type MemberDGroupAnalytics = {
  totalMembers: number;
  inDGroupCount: number;
  missingDGroupCount: number;
  coveragePercentage: number;
  dgroupLeaderCount: number;
  dgroupMemberCount: number;
  statusBreakdown: MemberDGroupStatusStat[];
  members: MemberDGroupRow[];
};

export const INACTIVE_VOLUNTEER_SUNDAYS_THRESHOLD = 13;

export type InactiveVolunteerRow = {
  id: string;
  memberId: string;
  fullName: string;
  role: string;
  email: string | null;
  phone: string | null;
  avatarObjectKey: string | null;
  lastActivity: string | null;
  sundaysInactive: number;
  neverAttended: boolean;
};

export type MemberInactivityAnalytics = {
  thresholdSundays: number;
  inactiveCount: number;
  percentage: number;
  members: InactiveVolunteerRow[];
};

export type VmtMigrationMissingMemberRow = {
  id: string;
  memberId: string;
  fullName: string;
  role: string;
  email: string | null;
  phone: string | null;
  avatarObjectKey: string | null;
  hasCcfVmtId: boolean;
  hasCcfVmtDate: boolean;
  ccfVmtId: string | null;
  ccfVmtDate: string | null;
};

export type MemberVmtMigrationAnalytics = {
  totalMembers: number;
  migratedCount: number;
  missingCount: number;
  missingBothCount: number;
  missingIdOnlyCount: number;
  missingDateOnlyCount: number;
  migratedPercentage: number;
  missingPercentage: number;
  missingMembers: VmtMigrationMissingMemberRow[];
};

export type MemberDashboardData = {
  totalActiveMembers: number;
  roleDistributions: MemberRoleStat[];
  ageDemographics: MemberAgeDemographics;
  commitmentHeatmap: MemberSundayCommitmentHeatmap;
  dgroupAnalytics: MemberDGroupAnalytics;
  inactivityAnalytics: MemberInactivityAnalytics;
  vmtMigrationAnalytics: MemberVmtMigrationAnalytics;
};
