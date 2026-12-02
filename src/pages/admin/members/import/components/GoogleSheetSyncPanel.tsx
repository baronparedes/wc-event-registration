import { useState } from 'react';

import { RefreshCw } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

import { AlertBanner, Button, ConfirmDialog } from '@/components/ui';
import { ROUTE_PATHS } from '@/config/constants';
import {
  useGoogleSheetMembersPreviewQuery,
  useSyncMembersFromSheetMutation,
} from '@/hooks/domain/members';

import { GoogleSheetPreviewTable } from './google-sheet-sync/GoogleSheetPreviewTable';
import { GoogleSheetSyncResultView } from './google-sheet-sync/GoogleSheetSyncResultView';
import { StreamProgressCard } from './google-sheet-sync/StreamProgressCard';
import {
  PREVIEW_STAGES,
  type PreviewFilterMode,
  SYNC_STAGES,
  isRowUnchanged,
} from './google-sheet-sync/constants';

function formatSyncSkippedMessage(skippedCount: number): string {
  return `Google Sheet sync completed with ${skippedCount} skipped ${skippedCount === 1 ? 'row' : 'rows'}.`;
}

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export function GoogleSheetSyncPanel() {
  const navigate = useNavigate();
  const previewQuery = useGoogleSheetMembersPreviewQuery({ enabled: true });
  const syncMutation = useSyncMembersFromSheetMutation();

  const [filterMode, setFilterMode] = useState<PreviewFilterMode>('changes');
  const [expandedRowNumbers, setExpandedRowNumbers] = useState<Set<number>>(new Set());
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);

  const preview = previewQuery.data ?? null;
  const syncResult = syncMutation.data ?? null;
  const isPreviewLoading = previewQuery.isFetching;
  const isSyncing = syncMutation.isPending;

  let syncErrorMessage: string | null = null;
  if (syncMutation.error instanceof Error) {
    syncErrorMessage = syncMutation.error.message;
  } else if (syncMutation.error) {
    syncErrorMessage = 'Failed to sync members from Google Sheet.';
  }

  const allRows = preview?.preview_rows ?? [];
  const filteredRows = allRows.filter((row) => {
    switch (filterMode) {
      case 'changes':
        return !isRowUnchanged(row);
      case 'insert':
        return row.operation === 'insert';
      case 'update':
        return (
          (row.operation === 'update' && row.field_changes.length > 0) ||
          row.operation === 'update_member_id'
        );
      case 'unchanged':
        return isRowUnchanged(row);
      case 'error':
        return row.operation === 'error';
      case 'all':
      default:
        return true;
    }
  });

  const validRowCount = preview
    ? preview.summary.insert_count +
      preview.summary.update_count +
      preview.summary.update_member_id_count +
      preview.summary.unchanged_count
    : 0;
  const actionableChangeCount = preview
    ? preview.summary.insert_count +
      preview.summary.update_count +
      preview.summary.update_member_id_count
    : 0;
  const changesAndErrorsCount = preview ? actionableChangeCount + preview.summary.error_count : 0;

  function toggleRow(rowNumber: number) {
    setExpandedRowNumbers((prev) => {
      const next = new Set(prev);
      if (next.has(rowNumber)) {
        next.delete(rowNumber);
      } else {
        next.add(rowNumber);
      }
      return next;
    });
  }

  function handleToggleAllRows() {
    if (filteredRows.length === 0) return;
    const allFilteredExpanded = filteredRows.every((row) => expandedRowNumbers.has(row.row_number));
    if (allFilteredExpanded) {
      setExpandedRowNumbers(new Set());
    } else {
      setExpandedRowNumbers(new Set(filteredRows.map((row) => row.row_number)));
    }
  }

  function handleRefreshPreview() {
    syncMutation.resetSync();
    setExpandedRowNumbers(new Set());
    void previewQuery.refetch();
  }

  async function handleConfirmSync() {
    setIsConfirmOpen(false);
    try {
      const result = await syncMutation.mutateAsync();
      if (result.skipped_count > 0) {
        toast.warning(formatSyncSkippedMessage(result.skipped_count));
      } else {
        toast.success(
          `Synced ${result.inserted_count + result.updated_count} members from Google Sheet.`,
        );
      }
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to sync members from Google Sheet.'));
    }
  }

  if (isSyncing) {
    return (
      <StreamProgressCard
        title="Syncing members from Google Sheet"
        stages={SYNC_STAGES}
        progress={syncMutation.progress}
        showLiveCounts
      />
    );
  }

  if (syncResult) {
    return (
      <GoogleSheetSyncResultView
        syncResult={syncResult}
        onRefreshPreview={handleRefreshPreview}
        onBackToMembers={() => navigate(ROUTE_PATHS.adminMembers)}
      />
    );
  }

  if (isPreviewLoading) {
    return (
      <StreamProgressCard
        title="Loading Google Sheet sync preview"
        stages={PREVIEW_STAGES}
        progress={previewQuery.progress}
        showLiveCounts={false}
      />
    );
  }

  if (previewQuery.isError) {
    return (
      <div className="space-y-4">
        <AlertBanner
          variant="error"
          title="Failed to load Google Sheet preview"
          description={previewQuery.error.message}
          action={
            <Button type="button" variant="primaryOutline" size="sm" onClick={handleRefreshPreview}>
              <RefreshCw className="mr-2 h-4 w-4" />
              Retry Preview
            </Button>
          }
        />
        <div className="flex justify-end border-t border-border pt-4">
          <Button
            type="button"
            variant="primaryOutline"
            onClick={() => navigate(ROUTE_PATHS.adminMembers)}
          >
            Back to Members
          </Button>
        </div>
      </div>
    );
  }

  const allFilteredExpanded =
    filteredRows.length > 0 && filteredRows.every((row) => expandedRowNumbers.has(row.row_number));

  return (
    <div className="space-y-4">
      {syncErrorMessage && (
        <AlertBanner
          variant="error"
          title="Google Sheet sync failed"
          description={syncErrorMessage}
        />
      )}

      {preview && preview.summary.error_count > 0 && (
        <AlertBanner
          variant="warning"
          title={`${preview.summary.error_count} row(s) will be skipped`}
          description="Invalid or conflicting sheet rows will be skipped automatically during sync. Valid rows can still be synced."
        />
      )}

      {preview && (
        <GoogleSheetPreviewTable
          preview={preview}
          filteredRows={filteredRows}
          filterMode={filterMode}
          changesAndErrorsCount={changesAndErrorsCount}
          expandedRowNumbers={expandedRowNumbers}
          allFilteredExpanded={allFilteredExpanded}
          onFilterModeChange={setFilterMode}
          onRefreshPreview={handleRefreshPreview}
          onToggleAllRows={handleToggleAllRows}
          onToggleRow={toggleRow}
        />
      )}

      <div className="flex flex-wrap justify-end gap-3 border-t border-border pt-4">
        <Button
          type="button"
          variant="primaryOutline"
          onClick={() => navigate(ROUTE_PATHS.adminMembers)}
        >
          Cancel
        </Button>
        <Button
          type="button"
          onClick={() => setIsConfirmOpen(true)}
          disabled={!preview || validRowCount === 0}
        >
          <RefreshCw className="mr-2 h-4 w-4" />
          Confirm &amp; Sync
        </Button>
      </div>

      <ConfirmDialog
        isOpen={isConfirmOpen}
        title="Confirm Google Sheet member sync"
        description={
          <div className="space-y-2 text-sm text-muted">
            <p>
              You are about to sync <strong className="text-text">{validRowCount}</strong> valid
              row(s) from the configured Google Sheet:
            </p>
            <ul className="list-disc pl-5 space-y-1 text-xs">
              <li>
                <strong className="text-text">{preview?.summary.insert_count ?? 0}</strong> new
                member(s) will be inserted.
              </li>
              <li>
                <strong className="text-text">{preview?.summary.update_count ?? 0}</strong> existing
                member(s) have field changes to update.
              </li>
              {Boolean(preview?.summary.update_member_id_count) && (
                <li>
                  <strong className="text-text">{preview?.summary.update_member_id_count}</strong>{' '}
                  member ID(s) will be reassigned.
                </li>
              )}
              {Boolean(preview?.summary.unchanged_count) && (
                <li>
                  <strong className="text-text">{preview?.summary.unchanged_count}</strong> matched
                  member(s) have no field changes.
                </li>
              )}
              {Boolean(preview?.summary.error_count) && (
                <li>
                  <strong className="text-danger">{preview?.summary.error_count}</strong> invalid or
                  conflicting row(s) will be skipped.
                </li>
              )}
            </ul>
          </div>
        }
        confirmLabel="Start Sync"
        confirmLoadingLabel="Syncing..."
        isPending={isSyncing}
        onCancel={() => setIsConfirmOpen(false)}
        onConfirm={() => {
          void handleConfirmSync();
        }}
      />
    </div>
  );
}
