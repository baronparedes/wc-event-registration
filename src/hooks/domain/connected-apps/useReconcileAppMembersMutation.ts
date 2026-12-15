import { useMutation } from '@tanstack/react-query';

import { type ReconcileMemberRow, reconcileAppMembers } from '@/lib/domain/connected-apps';

export function useReconcileAppMembersMutation() {
  return useMutation<ReconcileMemberRow[], Error, { appSlug: string; emails: string[] }>({
    mutationFn: ({ appSlug, emails }) => reconcileAppMembers(appSlug, emails),
  });
}
