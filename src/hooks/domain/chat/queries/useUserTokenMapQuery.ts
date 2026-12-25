import { useQuery } from '@tanstack/react-query';

import { resolveUserTokens } from '@/lib/domain/chat';

export const USER_TOKEN_MAP_QUERY_KEY = ['user-token-map'] as const;
export const CACHE_DURATION_MS = 60 * 60 * 1000; // 1 hour

/**
 * Pre-fetches and caches all user tokens purely in React Query memory (no disk/sessionStorage).
 * Resolves all tokens in frontend memory without making repetitive network calls during chat streaming.
 */
export function useUserTokenMapQuery() {
  return useQuery({
    queryKey: USER_TOKEN_MAP_QUERY_KEY,
    queryFn: () => resolveUserTokens({}),
    staleTime: CACHE_DURATION_MS,
    gcTime: CACHE_DURATION_MS,
  });
}
