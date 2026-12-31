export const QUERY_KEYS = {
  appSettings: () => ['app-settings'] as const,
  publicAppSettings: () => ['public-app-settings'] as const,
  recruitmentSettings: () => ['recruitment-settings'] as const,
  publicRecruitmentConfig: () => ['public-recruitment-config'] as const,
  myRecruitmentApplication: (authUserId?: string) =>
    authUserId
      ? (['my-recruitment-application', authUserId] as const)
      : (['my-recruitment-application'] as const),
  myRecruitmentAssignments: () => ['my-recruitment-assignments'] as const,
  myRecruitmentAssignmentDetail: (applicationId: string | undefined) =>
    ['my-recruitment-assignment-detail', applicationId] as const,
  recruitmentApplicationByToken: (token: string | null | undefined) =>
    ['recruitment-application-by-token', token ?? ''] as const,
  adminRecruitmentApplications: () => ['admin-recruitment-applications'] as const,
  adminRecruitmentApplication: (applicationId: string | undefined) =>
    ['admin-recruitment-application', applicationId] as const,
  adminRecruitmentEligibleOrientationApplicants: () =>
    ['admin-recruitment-eligible-orientation-applicants'] as const,
  adminRecruitmentBatchCompletableApplicants: (stepNumber?: number) =>
    stepNumber !== undefined
      ? (['admin-recruitment-batch-completable-applicants', stepNumber] as const)
      : (['admin-recruitment-batch-completable-applicants'] as const),
  recruitmentAgentQueue: (status?: string, category?: string) =>
    ['recruitment-agent-queue', status ?? 'pending', category ?? 'all'] as const,
  reviewerUsers: (searchTerm?: string) => ['reviewer-users', searchTerm ?? ''] as const,
  reviewerUserById: (id?: string) => ['reviewer-user', id ?? ''] as const,
  publicEventBySlug: (slug: string | null | undefined) => ['public-event-by-slug', slug] as const,
  publicEventListing: () => ['public-event-listing'] as const,
  publicEventFields: (eventId: string | undefined, audience: 'members' | 'guests' | undefined) =>
    ['public-event-fields', eventId, audience] as const,
  eventSlotAvailability: (eventId: string | undefined) =>
    ['event-slot-availability', eventId] as const,
  adminAttendanceSettings: (eventId: string | undefined) =>
    ['admin-attendance-settings', eventId] as const,
  adminAttendanceFields: (eventId: string | undefined) =>
    ['admin-attendance-fields', eventId] as const,
  adminAttendanceFieldsByActivity: (eventId: string | undefined, activeOnly: boolean) =>
    [...QUERY_KEYS.adminAttendanceFields(eventId), { activeOnly }] as const,
  adminAttendanceAnswers: (eventId: string | undefined) =>
    ['admin-attendance-answers', eventId] as const,
  adminAttendanceSlotSummaries: (eventId: string | undefined) =>
    ['admin-attendance-slot-summaries', eventId] as const,
  adminAttendanceSearchByTerm: (eventId: string | undefined, searchTerm: string) =>
    ['admin-attendance-search', eventId, searchTerm] as const,
  adminAttendeesLocalCache: (eventId: string | undefined) =>
    ['admin-attendees-local-cache', eventId] as const,
  adminAttendanceUnregisteredMembers: (
    eventId: string | undefined,
    pageSize: number,
    searchTerm: string,
  ) => ['admin-attendance-unregistered-members', eventId, pageSize, searchTerm] as const,
  adminAttendanceSavedViews: (eventId: string | undefined) =>
    ['admin-attendance-saved-views', eventId] as const,
  adminAttendanceSavedView: (viewId: string | undefined) =>
    ['admin-attendance-saved-view', viewId] as const,
} as const;

export const connectedAppsKeys = {
  all: ['connected-apps'] as const,
  list: () => [...connectedAppsKeys.all, 'list'] as const,
  keys: (appSlug: string) => [...connectedAppsKeys.all, 'keys', appSlug] as const,
  events: (appSlug?: string) => [...connectedAppsKeys.all, 'events', appSlug ?? 'all'] as const,
  member: (userId: string) => [...connectedAppsKeys.all, 'member', userId] as const,
  mine: () => [...connectedAppsKeys.all, 'mine'] as const,
  memberSearch: (query: string) => [...connectedAppsKeys.all, 'member-search', query] as const,
  roleCounts: () => [...connectedAppsKeys.all, 'role-counts'] as const,
  membersByRoles: (roles: string[]) =>
    [...connectedAppsKeys.all, 'members-by-roles', ...[...roles].sort()] as const,
  connectInspect: (appSlug: string, redirectUri: string, forceConsent: boolean) =>
    [...connectedAppsKeys.all, 'connect', appSlug, redirectUri, forceConsent] as const,
};
