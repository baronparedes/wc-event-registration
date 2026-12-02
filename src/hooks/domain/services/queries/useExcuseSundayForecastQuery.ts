import { useQuery } from '@tanstack/react-query';

import {
  type ExcuseSundayForecastRequest,
  type ExcuseSundayForecastResponse,
  fetchExcuseSundayForecast,
} from '@/lib/domain/services';

export interface UseExcuseSundayForecastQueryParams {
  requestDate?: string;
  memberToken?: string;
  isAuthenticated?: boolean;
  /** Used strictly to isolate React Query's client-side cache across signed-in sessions (never sent in the request body). */
  authUserId?: string;
  enabled?: boolean;
}

function isValidSundayIsoDate(dateStr?: string): boolean {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return false;
  const parsed = new Date(Date.UTC(y, m - 1, d));
  return (
    parsed.getUTCFullYear() === y &&
    parsed.getUTCMonth() === m - 1 &&
    parsed.getUTCDate() === d &&
    parsed.getUTCDay() === 0
  );
}

export function useExcuseSundayForecastQuery({
  requestDate,
  memberToken,
  isAuthenticated = false,
  authUserId,
  enabled = true,
}: UseExcuseSundayForecastQueryParams) {
  const hasAuth = Boolean(memberToken || isAuthenticated);
  const normalizedDate = requestDate && isValidSundayIsoDate(requestDate) ? requestDate : undefined;
  const isDateInputValid = !requestDate || Boolean(normalizedDate);

  let authScope = 'none';
  if (memberToken) {
    authScope = `token:${memberToken}`;
  } else if (isAuthenticated) {
    authScope = authUserId ? `auth:${authUserId}` : 'auth';
  }

  return useQuery<ExcuseSundayForecastResponse, Error>({
    queryKey: ['excuse-sunday-forecast', normalizedDate ?? 'commitments-only', authScope],
    queryFn: async () => {
      const payload: ExcuseSundayForecastRequest = {};
      if (normalizedDate) payload.request_date = normalizedDate;
      if (memberToken) payload.member_token = memberToken;

      return fetchExcuseSundayForecast(payload);
    },
    enabled: enabled && hasAuth && isDateInputValid,
    staleTime: 2 * 60 * 1000,
    retry: 1,
  });
}
