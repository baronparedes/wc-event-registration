// Queries
export { useMemberLookupQuery } from './queries/useMemberLookupQuery';
export { useAdminMembersQuery, ADMIN_MEMBERS_QUERY_KEY } from './queries/useAdminMembersQuery';
export { useAdminMembersDashboardQuery } from './queries/useAdminMembersDashboardQuery';
export {
  useAdminMembersExcusesDashboardQuery,
  ADMIN_MEMBERS_EXCUSES_DASHBOARD_QUERY_KEY,
} from './queries/useAdminMembersExcusesDashboardQuery';
export {
  useAdminMembersExcusesQuery,
  ADMIN_MEMBERS_EXCUSES_QUERY_KEY,
  type AdminMembersExcusesPageParams,
  type AdminMembersExcusesPage,
} from './queries/useAdminMembersExcusesQuery';
export { useAdminMembersMilestonesQuery } from './queries/useAdminMembersMilestonesQuery';
export { useAdminMembersSchedulesQuery } from './queries/useAdminMembersSchedulesQuery';
export type {
  MemberScheduleEntry,
  TimeSlot,
  SundayKey,
} from './queries/useAdminMembersSchedulesQuery';
export { useAdminMemberQuery } from './queries/useAdminMemberQuery';
export { useAdminMembersImportSnapshotQuery } from './queries/useAdminMembersImportSnapshotQuery';
export { useMemberAvatarQuery } from './queries/useMemberAvatarQuery';
export { useMemberEventHistoryQuery } from './queries/useMemberEventHistoryQuery';
export {
  useCurrentProfileQuery,
  CURRENT_PROFILE_QUERY_KEY,
} from './queries/useCurrentProfileQuery';
export { useGetExcusedMembers } from './queries/useGetExcusedMembers';
export type { ExcusedMemberRecord } from './queries/useGetExcusedMembers';
export { useGetMemberExcusedSchedule } from './queries/useGetMemberExcusedSchedule';
export { useMembersAttendanceScoresQuery } from './queries/useMembersAttendanceScoresQuery';
export {
  useGoogleSheetMembersPreviewQuery,
  GOOGLE_SHEET_MEMBERS_PREVIEW_QUERY_KEY,
} from './queries/useGoogleSheetMembersPreviewQuery';
export {
  useGoogleSheetReverseSyncPreviewQuery,
  GOOGLE_SHEET_REVERSE_SYNC_PREVIEW_QUERY_KEY,
} from './queries/useGoogleSheetReverseSyncPreviewQuery';

// Mutations
export { useUpdateMemberMutation } from './mutations/useUpdateMemberMutation';
export { useUpdateMemberIdMutation } from './mutations/useUpdateMemberIdMutation';
export { useCreateMemberMutation } from './mutations/useCreateMemberMutation';
export { useBulkUpsertMembersMutation } from './mutations/useBulkUpsertMembersMutation';
export { useExportMembersCSVMutation } from './mutations/useExportMembersCSVMutation';
export { useSoftDeleteMemberMutation } from './mutations/useSoftDeleteMemberMutation';
export { useRestoreMemberMutation } from './mutations/useRestoreMemberMutation';
export { useUploadMemberAvatarMutation } from './mutations/useUploadMemberAvatarMutation';
export { useSyncMembersFromSheetMutation } from './mutations/useSyncMembersFromSheetMutation';
export { useReverseSyncDisabledMembersMutation } from './mutations/useReverseSyncDisabledMembersMutation';

// State
export {
  useMemberLookupState,
  type MemberLookupState,
  type MemberLookupActions,
} from './state/useMemberLookupState';

// Domain types re-exported for convenience
export type {
  MemberLookupProfile,
  MemberLookupResult,
  ExistingRegistrationState,
  AdminMember,
} from '@/lib/domain/members';
