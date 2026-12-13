import { useMutation } from '@tanstack/react-query';

import {
  type SendUpcomingSundayForecastPayload,
  type SendUpcomingSundayForecastResponse,
  sendUpcomingSundayForecast,
} from '@/lib/domain/hub-calendar';

export function useSendUpcomingSundayForecastMutation() {
  return useMutation<
    SendUpcomingSundayForecastResponse,
    Error,
    SendUpcomingSundayForecastPayload | undefined
  >({
    mutationFn: (payload) => sendUpcomingSundayForecast(payload ?? {}),
  });
}
