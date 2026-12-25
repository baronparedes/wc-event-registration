import { useMutation, useQueryClient } from '@tanstack/react-query';

import { connectedAppsKeys } from '@/config/constants';
import {
  type ManageConnectedAppPayload,
  type ManageConnectedAppResponse,
  callManageConnectedApp,
} from '@/lib/domain/connected-apps';

export function useManageConnectedAppMutation() {
  const queryClient = useQueryClient();

  return useMutation<ManageConnectedAppResponse, Error, ManageConnectedAppPayload>({
    mutationFn: (payload) => callManageConnectedApp(payload),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: connectedAppsKeys.list() });
      if (variables.action === 'create_key' || variables.action === 'revoke_key') {
        void queryClient.invalidateQueries({
          queryKey: connectedAppsKeys.keys(variables.app_slug),
        });
      }
      if (variables.action === 'unlink_member_auth') {
        void queryClient.invalidateQueries({
          queryKey: connectedAppsKeys.member(variables.user_id),
        });
      }
    },
  });
}
