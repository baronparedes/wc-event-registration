export const connectedAppsKeys = {
  all: ['connected-apps'] as const,
  list: () => [...connectedAppsKeys.all, 'list'] as const,
  keys: (appSlug: string) => [...connectedAppsKeys.all, 'keys', appSlug] as const,
  events: (appSlug?: string) => [...connectedAppsKeys.all, 'events', appSlug ?? 'all'] as const,
  member: (userId: string) => [...connectedAppsKeys.all, 'member', userId] as const,
  mine: () => [...connectedAppsKeys.all, 'mine'] as const,
};
