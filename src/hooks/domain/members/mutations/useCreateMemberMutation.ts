import { useMutation, useQueryClient } from '@tanstack/react-query';

import {
  type CreateMemberInput,
  type CreateMemberResponse,
  createMember,
} from '@/lib/domain/members';

import { ADMIN_MEMBERS_QUERY_KEY } from '../queries/useAdminMembersQuery';

/**
 * Creates a new member record with unique Member ID.
 * Invalidates admin members query cache on success.
 */
export function useCreateMemberMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateMemberInput): Promise<CreateMemberResponse> => createMember(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ADMIN_MEMBERS_QUERY_KEY() });
    },
  });
}
