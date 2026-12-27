import { useMutation } from '@tanstack/react-query';

import {
  type SendUpcomingRecruitmentRemindersPayload,
  type SendUpcomingRecruitmentRemindersResponse,
  sendUpcomingRecruitmentReminders,
} from '@/lib/domain/hub-calendar';

export function useSendUpcomingRecruitmentRemindersMutation() {
  return useMutation<
    SendUpcomingRecruitmentRemindersResponse,
    Error,
    SendUpcomingRecruitmentRemindersPayload | undefined
  >({
    mutationFn: (payload) => sendUpcomingRecruitmentReminders(payload ?? {}),
  });
}
