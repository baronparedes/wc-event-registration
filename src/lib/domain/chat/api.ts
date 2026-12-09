import { createEdgeFunctionCaller } from '@/lib/infrastructure';

export type ResolvedToken = {
  id: string;
  name: string;
  avatarObjectKey?: string | null;
  fullName?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  nickname?: string | null;
};

export type ResolveTokensRequest = {
  tokens?: string[];
};

export type ResolveTokensResponse = {
  success: boolean;
  data: Record<string, ResolvedToken>;
};

export async function resolveUserTokens(
  payload: ResolveTokensRequest = {},
): Promise<Record<string, ResolvedToken>> {
  const caller = createEdgeFunctionCaller<ResolveTokensRequest, ResolveTokensResponse>(
    'resolve-user-tokens',
  );
  const response = await caller(payload);
  return response.data ?? {};
}
