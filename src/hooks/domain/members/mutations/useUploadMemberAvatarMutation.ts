import { useMutation, useQueryClient } from '@tanstack/react-query';

import { uploadMemberAvatar } from '@/lib/domain/members';

import { ADMIN_MEMBER_QUERY_KEY } from '../queries/useAdminMemberQuery';
import { ADMIN_MEMBERS_QUERY_KEY } from '../queries/useAdminMembersQuery';
import { CURRENT_PROFILE_QUERY_KEY } from '../queries/useCurrentProfileQuery';
import { memberAvatarQueryKey } from '../queries/useMemberAvatarQuery';

export function useUploadMemberAvatarMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: uploadMemberAvatar,
    onSuccess: ({ avatar_object_key }, { id }) => {
      queryClient.invalidateQueries({ queryKey: memberAvatarQueryKey(avatar_object_key) });
      queryClient.invalidateQueries({ queryKey: ADMIN_MEMBERS_QUERY_KEY() });
      queryClient.invalidateQueries({ queryKey: ADMIN_MEMBER_QUERY_KEY(id) });
      queryClient.invalidateQueries({ queryKey: CURRENT_PROFILE_QUERY_KEY });
    },
  });
}
