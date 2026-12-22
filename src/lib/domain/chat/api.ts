import { createEdgeFunctionCaller } from '@/lib/infrastructure';

import type { ResolveTokensRequest, ResolveTokensResponse, ResolvedToken } from './types';

export type { ResolveTokensRequest, ResolveTokensResponse, ResolvedToken } from './types';

export async function resolveUserTokens(
  payload: ResolveTokensRequest = {},
): Promise<Record<string, ResolvedToken>> {
  const caller = createEdgeFunctionCaller<ResolveTokensRequest, ResolveTokensResponse>(
    'resolve-user-tokens',
  );
  const response = await caller(payload);
  return response.data ?? {};
}
