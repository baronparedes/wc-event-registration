import { useQuery } from '@tanstack/react-query';

import {
  type GoogleSheetReverseSyncPreviewResult,
  previewReverseSyncDisabledMembers,
} from '@/lib/domain/members';

export const GOOGLE_SHEET_REVERSE_SYNC_PREVIEW_QUERY_KEY = () =>
  ['admin-members-google-sheet-reverse-sync-preview'] as const;

/** Fetches a dry-run preview of disabled Hub members whose RFID cells in Google Sheets will have _deleted appended. */
export function useGoogleSheetReverseSyncPreviewQuery(options: { enabled: boolean }) {
  return useQuery<GoogleSheetReverseSyncPreviewResult, Error>({
    queryKey: GOOGLE_SHEET_REVERSE_SYNC_PREVIEW_QUERY_KEY(),
    enabled: options.enabled,
    staleTime: 0,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    queryFn: previewReverseSyncDisabledMembers,
  });
}
