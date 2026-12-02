import { AlertTriangle, RefreshCw } from 'lucide-react';

import { AlertBanner, Badge, Button } from '@/components/ui';
import type { GoogleMemberSyncResult } from '@/lib/domain/members';
import { formatDateTime } from '@/lib/infrastructure';

export interface GoogleSheetSyncResultViewProps {
  syncResult: GoogleMemberSyncResult;
  onRefreshPreview: () => void;
  onBackToMembers: () => void;
}

export function GoogleSheetSyncResultView({
  syncResult,
  onRefreshPreview,
  onBackToMembers,
}: GoogleSheetSyncResultViewProps) {
  const skippedRows = syncResult.skipped_rows ?? [];
  let completionTitle = 'Google Sheet sync completed successfully';
  if (syncResult.total_sheet_rows === 0) {
    completionTitle = 'Sync completed — sheet has no data rows';
  } else if (syncResult.skipped_count > 0) {
    const rowNoun = syncResult.skipped_count === 1 ? 'row' : 'rows';
    completionTitle = `Sync completed with ${syncResult.skipped_count} skipped ${rowNoun}`;
  }

  return (
    <div className="space-y-4">
      <AlertBanner
        variant={syncResult.skipped_count > 0 ? 'warning' : 'success'}
        title={completionTitle}
        description={`Completed on ${formatDateTime(syncResult.timestamp)}`}
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-border bg-surface p-4">
          <p className="text-xs text-muted">Total Sheet Rows</p>
          <p className="mt-1 text-xl font-semibold tabular-nums text-text">
            {syncResult.total_sheet_rows}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-surface p-4">
          <p className="text-xs text-muted">Inserted</p>
          <p className="mt-1 text-xl font-semibold tabular-nums text-primary">
            {syncResult.inserted_count}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-surface p-4">
          <p className="text-xs text-muted">Updated</p>
          <p className="mt-1 text-xl font-semibold tabular-nums text-text">
            {syncResult.updated_count}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-surface p-4">
          <p className="text-xs text-muted">Skipped</p>
          <p
            className={`mt-1 text-xl font-semibold tabular-nums ${
              syncResult.skipped_count > 0 ? 'text-danger' : 'text-text'
            }`}
          >
            {syncResult.skipped_count}
          </p>
        </div>
      </div>

      {skippedRows.length > 0 && (
        <div className="space-y-2 rounded-xl border border-border bg-surface p-4">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-text">
            <AlertTriangle className="h-4 w-4 text-danger" />
            Skipped Rows ({syncResult.skipped_count})
          </h3>
          <div className="max-h-72 overflow-y-auto pr-1 space-y-2">
            {skippedRows.map((entry) => (
              <div
                key={`${entry.row_number}-${entry.member_id}`}
                className="rounded-xl border border-border bg-background p-3 text-sm space-y-1.5"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline">Row {entry.row_number}</Badge>
                  {entry.member_id && <Badge variant="secondary">{entry.member_id}</Badge>}
                </div>
                <ul className="list-disc pl-5 text-xs text-muted space-y-0.5">
                  {entry.reasons.map((reason) => (
                    <li key={reason}>{reason}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-wrap justify-end gap-3 border-t border-border pt-4">
        <Button type="button" variant="primaryOutline" onClick={onRefreshPreview}>
          <RefreshCw className="mr-2 h-4 w-4" />
          Preview Again
        </Button>
        <Button type="button" onClick={onBackToMembers}>
          Back to Members
        </Button>
      </div>
    </div>
  );
}
