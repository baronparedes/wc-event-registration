import { useQuery } from '@tanstack/react-query';

import { QUERY_STALE_TIME_MS } from '@/config/constants';
import { type AppNotificationRecipient, fetchUserNotifications } from '@/lib/domain/notifications';

import {
  NOTIFICATIONS_QUERY_KEY,
  useNotificationsRealtime,
} from './state/useNotificationsRealtime';

export { NOTIFICATIONS_QUERY_KEY };
export type { AppNotification, AppNotificationRecipient } from '@/lib/domain/notifications';

export function useNotificationsQuery() {
  useNotificationsRealtime();

  return useQuery<AppNotificationRecipient[]>({
    queryKey: NOTIFICATIONS_QUERY_KEY,
    queryFn: fetchUserNotifications,
    staleTime: QUERY_STALE_TIME_MS.detail,
  });
}
