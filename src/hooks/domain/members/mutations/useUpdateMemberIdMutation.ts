import { useMutation, useQueryClient } from '@tanstack/react-query';

import { type UpdateMemberIdResponse, updateMemberId } from '@/lib/domain/members';

import { ADMIN_MEMBER_QUERY_KEY } from '../queries/useAdminMemberQuery';
import { ADMIN_MEMBERS_QUERY_KEY } from '../queries/useAdminMembersQuery';
import { CURRENT_PROFILE_QUERY_KEY } from '../queries/useCurrentProfileQuery';

/**
 * Updates a member's ID with admin verification via Edge Function.
 * Invalidates admin members and specific member query cache on success.
 */
export function useUpdateMemberIdMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      newMemberId,
    }: {
      id: string;
      newMemberId: string;
    }): Promise<UpdateMemberIdResponse> =>
      updateMemberId({
        id,
        member_id: newMemberId.trim(),
      }),
    onSuccess: (_data, { id }) => {
      queryClient.invalidateQueries({ queryKey: ADMIN_MEMBERS_QUERY_KEY() });
      queryClient.invalidateQueries({ queryKey: ADMIN_MEMBER_QUERY_KEY(id) });
      queryClient.invalidateQueries({ queryKey: CURRENT_PROFILE_QUERY_KEY });
    },
  });
}
