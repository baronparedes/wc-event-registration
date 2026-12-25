import { useMutation } from '@tanstack/react-query';

import {
  type SendAppNotificationPayload,
  type SendAppNotificationResponse,
  sendAppNotification,
} from '@/lib/domain/notifications';

export function useSendAppNotificationMutation() {
  return useMutation<SendAppNotificationResponse, Error, SendAppNotificationPayload>({
    mutationFn: (payload) => sendAppNotification(payload),
  });
}
