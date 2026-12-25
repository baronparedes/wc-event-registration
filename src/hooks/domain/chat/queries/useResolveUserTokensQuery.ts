import { useMemo } from 'react';

import type { ResolveTokensRequest, ResolveTokensResponse, ResolvedToken } from '@/lib/domain/chat';

import {
  CACHE_DURATION_MS,
  USER_TOKEN_MAP_QUERY_KEY,
  useUserTokenMapQuery,
} from './useUserTokenMapQuery';

export { CACHE_DURATION_MS, USER_TOKEN_MAP_QUERY_KEY };
export type { ResolveTokensRequest, ResolveTokensResponse, ResolvedToken };

/**
 * Hook to resolve specific user tokens (or all tokens) from the in-memory React Query map.
 */
export function useResolveUserTokensQuery(tokens?: string[]) {
  const query = useUserTokenMapQuery();

  const resolved = useMemo(() => {
    const tokenMap = query.data ?? {};
    if (!tokens || tokens.length === 0) {
      return tokenMap;
    }
    const result: Record<string, ResolvedToken> = {};
    for (const t of tokens) {
      if (tokenMap[t]) {
        result[t] = tokenMap[t];
      }
    }
    return result;
  }, [query.data, tokens]);

  return {
    ...query,
    data: resolved,
  };
}
