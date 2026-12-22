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
