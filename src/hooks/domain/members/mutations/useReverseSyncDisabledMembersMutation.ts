import { useMutation, useQueryClient } from '@tanstack/react-query';

import {
  type GoogleSheetReverseSyncResult,
  executeReverseSyncDisabledMembers,
} from '@/lib/domain/members';

import { GOOGLE_SHEET_MEMBERS_PREVIEW_QUERY_KEY } from '../queries/useGoogleSheetMembersPreviewQuery';
import { GOOGLE_SHEET_REVERSE_SYNC_PREVIEW_QUERY_KEY } from '../queries/useGoogleSheetReverseSyncPreviewQuery';

/** Executes manual reverse sync of disabled Hub members to Google Sheets (appending _deleted to RFID cells). */
export function useReverseSyncDisabledMembersMutation() {
  const queryClient = useQueryClient();

  return useMutation<GoogleSheetReverseSyncResult, Error, void>({
    mutationFn: executeReverseSyncDisabledMembers,
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: GOOGLE_SHEET_REVERSE_SYNC_PREVIEW_QUERY_KEY(),
      });
      queryClient.invalidateQueries({
        queryKey: GOOGLE_SHEET_MEMBERS_PREVIEW_QUERY_KEY(),
      });
    },
  });
}
