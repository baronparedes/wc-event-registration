import { useInfiniteQuery } from '@tanstack/react-query';

import { connectedAppsKeys } from '@/config/constants';
import { fetchAppAccessEventsPage } from '@/lib/domain/connected-apps';

const ACTIVITY_PAGE_SIZE = 25;

export function useAppAccessEventsQuery(appSlug?: string, enabled = true) {
  return useInfiniteQuery({
    queryKey: connectedAppsKeys.events(appSlug),
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      fetchAppAccessEventsPage({
        appSlug,
        offset: pageParam,
        pageSize: ACTIVITY_PAGE_SIZE,
      }),
    getNextPageParam: (lastPage, allPages) => {
      const loaded = allPages.reduce((sum, page) => sum + page.items.length, 0);
      return loaded < lastPage.totalCount ? loaded : undefined;
    },
    enabled,
  });
}
