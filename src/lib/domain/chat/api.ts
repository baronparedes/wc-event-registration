import { createEdgeFunctionCaller, createEdgeFunctionStreamCaller } from '@/lib/infrastructure';

import type {
  ChatStreamRequest,
  ResolveTokensRequest,
  ResolveTokensResponse,
  ResolvedToken,
} from './types';

export type {
  ChatMessage,
  ChatMessageRole,
  ChatStreamRequest,
  ResolveTokensRequest,
  ResolveTokensResponse,
  ResolvedToken,
} from './types';

const callChatStream = createEdgeFunctionStreamCaller<ChatStreamRequest>('chat');

export async function streamChatCompletion(
  payload: ChatStreamRequest,
  onChunk: (text: string) => void,
  options?: { signal?: AbortSignal },
): Promise<void> {
  await callChatStream(payload, onChunk, options);
}

export async function resolveUserTokens(
  payload: ResolveTokensRequest = {},
): Promise<Record<string, ResolvedToken>> {
  const caller = createEdgeFunctionCaller<ResolveTokensRequest, ResolveTokensResponse>(
    'resolve-user-tokens',
  );
  const response = await caller(payload);
  return response.data ?? {};
}
