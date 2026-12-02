import type { GoogleMemberSyncStage, MemberCsvPreviewRow } from '@/lib/domain/members';

export type PreviewFilterMode = 'changes' | 'insert' | 'update' | 'unchanged' | 'error' | 'all';

export const PREVIEW_STAGES: ReadonlyArray<{ key: GoogleMemberSyncStage; label: string }> = [
  { key: 'fetching_sheet', label: 'Fetch member rows from Google Sheets' },
  { key: 'parsing_rows', label: 'Parse and validate sheet rows' },
  { key: 'loading_members', label: 'Load existing member records' },
  { key: 'resolving_rows', label: 'Compare rows and compute field changes' },
];

export const SYNC_STAGES: ReadonlyArray<{ key: GoogleMemberSyncStage; label: string }> = [
  { key: 'fetching_sheet', label: 'Fetch member rows from Google Sheets' },
  { key: 'parsing_rows', label: 'Parse and validate sheet rows' },
  { key: 'loading_members', label: 'Load existing member records' },
  { key: 'resolving_rows', label: 'Match rows and check conflicts' },
  { key: 'upserting_batches', label: 'Upsert members in batches' },
];

export function isRowUnchanged(row: MemberCsvPreviewRow): boolean {
  return row.operation === 'update' && row.field_changes.length === 0;
}
