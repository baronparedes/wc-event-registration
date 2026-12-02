import { useState } from 'react';

import { ArrowRight, RefreshCw, UploadCloud } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

import {
  AlertBanner,
  Badge,
  Button,
  ButtonGroup,
  ConfirmDialog,
  ListTable,
  ListTableBody,
  ListTableCell,
  ListTableHead,
  ListTableHeaderCell,
  ListTableHeaderRow,
  ListTableRow,
  MobileCard,
  MobileCardBody,
  MobileCardContent,
  MobileCardHeader,
  Spinner,
} from '@/components/ui';
import { ROUTE_PATHS } from '@/config/constants';
import {
  useGoogleSheetReverseSyncPreviewQuery,
  useReverseSyncDisabledMembersMutation,
} from '@/hooks/domain/members';
import { useIsMobileViewport } from '@/hooks/utils';
import type {
  GoogleSheetReverseSyncRow,
  GoogleSheetReverseSyncRowStatus,
} from '@/lib/domain/members';
import { formatDateTime } from '@/lib/infrastructure';

type ReverseSyncFilterMode = 'will_update' | 'already_marked' | 'not_found_in_sheet' | 'all';

function getStatusBadge(status: GoogleSheetReverseSyncRowStatus): {
  label: string;
  variant: 'default' | 'secondary' | 'outline';
} {
  switch (status) {
    case 'will_update':
      return { label: 'Will Append _deleted', variant: 'default' };
    case 'already_marked':
      return { label: 'Already Marked', variant: 'secondary' };
    case 'not_found_in_sheet':
    default:
      return { label: 'Not in Sheet', variant: 'outline' };
  }
}

function formatMemberName(row: GoogleSheetReverseSyncRow): string {
  const fullName = `${row.first_name} ${row.last_name}`.trim();
  if (!fullName) return '—';
  return row.nickname ? `${fullName} (${row.nickname})` : fullName;
}

function formatReverseSyncSuccessMessage(updatedCount: number): string {
  return `Updated ${updatedCount} disabled ${updatedCount === 1 ? 'member' : 'members'} in Google Sheet.`;
}

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export function GoogleSheetReverseSyncPanel() {
  const navigate = useNavigate();
  const isMobileViewport = useIsMobileViewport();
  const previewQuery = useGoogleSheetReverseSyncPreviewQuery({ enabled: true });
  const reverseSyncMutation = useReverseSyncDisabledMembersMutation();

  const [filterMode, setFilterMode] = useState<ReverseSyncFilterMode>('will_update');
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);

  const preview = previewQuery.data ?? null;
  const syncResult = reverseSyncMutation.data ?? null;
  const isPreviewLoading = previewQuery.isFetching;
  const isSyncing = reverseSyncMutation.isPending;

  let syncErrorMessage: string | null = null;
  if (reverseSyncMutation.error instanceof Error) {
    syncErrorMessage = reverseSyncMutation.error.message;
  } else if (reverseSyncMutation.error) {
    syncErrorMessage = 'Failed to reverse sync disabled members to Google Sheet.';
  }

  const allRows = preview?.rows ?? [];
  const filteredRows = allRows.filter((row) => {
    if (filterMode === 'all') return true;
    return row.status === filterMode;
  });

  const toUpdateCount = preview?.summary.to_update_count ?? 0;

  function handleRefreshPreview() {
    reverseSyncMutation.reset();
    void previewQuery.refetch();
  }

  async function handleConfirmReverseSync() {
    setIsConfirmOpen(false);
    try {
      const result = await reverseSyncMutation.mutateAsync();
      if (result.updated_count === 0) {
        toast.info('No Google Sheet RFID cells needed updating.');
      } else {
        toast.success(formatReverseSyncSuccessMessage(result.updated_count));
      }
    } catch (error) {
      toast.error(
        getErrorMessage(error, 'Failed to reverse sync disabled members to Google Sheet.'),
      );
    }
  }

  if (isSyncing) {
    return (
      <div
        className="flex flex-col items-center justify-center gap-3 rounded-xl border border-border bg-surface p-8 text-center"
        aria-live="polite"
      >
        <Spinner size="md" />
        <div className="space-y-1">
          <p className="text-sm font-semibold text-text">
            Updating disabled member RFIDs in Google Sheet...
          </p>
          <p className="text-xs text-muted">
            Appending <code className="font-mono">_deleted</code> to matching sheet rows. Hub
            records remain unchanged.
          </p>
        </div>
      </div>
    );
  }

  if (syncResult) {
    const updatedNoun = syncResult.updated_count === 1 ? 'cell' : 'cells';
    return (
      <div className="space-y-4">
        <AlertBanner
          variant="success"
          title={`Reverse sync completed — updated ${syncResult.updated_count} RFID ${updatedNoun} in "${syncResult.sheet_title}"`}
          description={`Completed on ${formatDateTime(syncResult.timestamp)}. Hub member IDs were left unchanged.`}
        />

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-border bg-surface p-4">
            <p className="text-xs text-muted">Disabled Members</p>
            <p className="mt-1 text-xl font-semibold tabular-nums text-text">
              {syncResult.total_disabled_members}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-surface p-4">
            <p className="text-xs text-muted">Updated in Sheet</p>
            <p className="mt-1 text-xl font-semibold tabular-nums text-primary">
              {syncResult.updated_count}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-surface p-4">
            <p className="text-xs text-muted">Already Marked</p>
            <p className="mt-1 text-xl font-semibold tabular-nums text-text">
              {syncResult.already_marked_count}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-surface p-4">
            <p className="text-xs text-muted">Not in Sheet</p>
            <p className="mt-1 text-xl font-semibold tabular-nums text-muted">
              {syncResult.not_found_count}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-3 border-t border-border pt-4">
          <Button type="button" variant="primaryOutline" onClick={handleRefreshPreview}>
            <RefreshCw className="mr-2 h-4 w-4" />
            Preview Again
          </Button>
          <Button type="button" onClick={() => navigate(ROUTE_PATHS.adminMembers)}>
            Back to Members
          </Button>
        </div>
      </div>
    );
  }

  if (isPreviewLoading) {
    return (
      <div
        className="flex flex-col items-center justify-center gap-3 rounded-xl border border-border bg-surface p-8 text-center"
        aria-live="polite"
      >
        <Spinner size="md" />
        <div className="space-y-1">
          <p className="text-sm font-semibold text-text">
            Loading disabled members reverse sync preview...
          </p>
          <p className="text-xs text-muted">
            Matching disabled Hub members against the configured Google Sheet by RFID.
          </p>
        </div>
      </div>
    );
  }

  if (previewQuery.isError) {
    return (
      <div className="space-y-4">
        <AlertBanner
          variant="error"
          title="Failed to load reverse sync preview"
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

  return (
    <div className="space-y-4">
      {syncErrorMessage && (
        <AlertBanner
          variant="error"
          title="Google Sheet reverse sync failed"
          description={syncErrorMessage}
        />
      )}

      <AlertBanner
        variant="info"
        title="Manual Reverse Sync for Disabled Members"
        description={
          <span>
            Matches disabled (soft-deleted) Hub members by RFID and appends{' '}
            <code className="font-mono">_deleted</code> to their RFID cell in Google Sheets. Hub
            member records are not modified, and rows ending in{' '}
            <code className="font-mono">_deleted</code> are automatically skipped during future
            forward syncs.
          </span>
        }
      />

      {preview && (
        <div className="space-y-3 rounded-xl border border-border bg-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md border border-border bg-background px-2.5 py-1 text-xs text-muted">
                Disabled Members:{' '}
                <strong className="text-text">{preview.summary.total_disabled_members}</strong>
              </span>
              <span className="rounded-md border border-primary/30 bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">
                Will Update: {preview.summary.to_update_count}
              </span>
              <span className="rounded-md border border-secondary/30 bg-secondary/10 px-2.5 py-1 text-xs font-medium text-secondary">
                Already Marked: {preview.summary.already_marked_count}
              </span>
              <span className="rounded-md border border-border bg-background px-2.5 py-1 text-xs text-muted">
                Not in Sheet: {preview.summary.not_found_count}
              </span>
            </div>

            <Button type="button" variant="primaryOutline" size="sm" onClick={handleRefreshPreview}>
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
              Refresh Preview
            </Button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <ButtonGroup
              size="sm"
              ariaLabel="Filter reverse sync rows"
              value={filterMode}
              onChange={(value) => setFilterMode(value as ReverseSyncFilterMode)}
              options={[
                { value: 'will_update', label: `To Update (${preview.summary.to_update_count})` },
                {
                  value: 'already_marked',
                  label: `Already Marked (${preview.summary.already_marked_count})`,
                },
                {
                  value: 'not_found_in_sheet',
                  label: `Not in Sheet (${preview.summary.not_found_count})`,
                },
                { value: 'all', label: `All (${preview.rows.length})` },
              ]}
            />
            <span className="text-xs text-muted">
              Sheet: <strong className="text-text">{preview.sheet_title}</strong> &middot; Previewed
              on {formatDateTime(preview.timestamp)}
            </span>
          </div>

          {preview.summary.total_disabled_members === 0 && (
            <AlertBanner
              variant="info"
              title="No disabled members found in the Hub"
              description="There are currently no soft-deleted members to reverse sync to Google Sheets."
            />
          )}

          {preview.summary.total_disabled_members > 0 && filteredRows.length === 0 && (
            <div className="space-y-2 rounded-xl border border-border bg-background p-6 text-center text-sm text-muted">
              <p>
                {filterMode === 'will_update'
                  ? 'All matching disabled members in the Google Sheet are already marked with _deleted.'
                  : 'No disabled members match the selected filter.'}
              </p>
              {filterMode !== 'all' && (
                <Button
                  type="button"
                  variant="primaryOutline"
                  size="sm"
                  onClick={() => setFilterMode('all')}
                >
                  Show All ({preview.rows.length})
                </Button>
              )}
            </div>
          )}

          {preview.summary.total_disabled_members > 0 && filteredRows.length > 0 && (
            <>
              {isMobileViewport ? (
                <div className="space-y-2.5">
                  {filteredRows.map((row) => {
                    const badge = getStatusBadge(row.status);
                    return (
                      <MobileCard key={`${row.member_uuid}-${row.row_number ?? 'missing'}`}>
                        <MobileCardBody>
                          <MobileCardHeader>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-text">
                                {formatMemberName(row)}
                              </p>
                              <p className="text-xs text-muted">
                                {row.row_number ? `Sheet Row ${row.row_number}` : 'Not in Sheet'}
                              </p>
                            </div>
                            <Badge variant={badge.variant}>{badge.label}</Badge>
                          </MobileCardHeader>
                          <MobileCardContent>
                            <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs">
                              <span className="text-text">{row.current_rfid}</span>
                              {row.next_rfid && (
                                <>
                                  <ArrowRight className="h-3.5 w-3.5 text-muted" />
                                  <span className="font-semibold text-primary">
                                    {row.next_rfid}
                                  </span>
                                </>
                              )}
                            </div>
                          </MobileCardContent>
                        </MobileCardBody>
                      </MobileCard>
                    );
                  })}
                </div>
              ) : (
                <div className="overflow-hidden rounded-xl border border-border">
                  <ListTable density="dense">
                    <ListTableHead>
                      <ListTableHeaderRow variant="plain">
                        <ListTableHeaderCell className="w-20">Row</ListTableHeaderCell>
                        <ListTableHeaderCell>Member</ListTableHeaderCell>
                        <ListTableHeaderCell>Current RFID</ListTableHeaderCell>
                        <ListTableHeaderCell>New RFID in Sheet</ListTableHeaderCell>
                        <ListTableHeaderCell className="w-44">Status</ListTableHeaderCell>
                      </ListTableHeaderRow>
                    </ListTableHead>
                    <ListTableBody divider="default">
                      {filteredRows.map((row) => {
                        const badge = getStatusBadge(row.status);
                        return (
                          <ListTableRow
                            key={`${row.member_uuid}-${row.row_number ?? 'missing'}`}
                            hover="none"
                          >
                            <ListTableCell className="text-sm tabular-nums text-muted">
                              {row.row_number ?? '—'}
                            </ListTableCell>
                            <ListTableCell className="text-sm font-medium text-text">
                              {formatMemberName(row)}
                            </ListTableCell>
                            <ListTableCell className="font-mono text-sm text-text">
                              {row.current_rfid}
                            </ListTableCell>
                            <ListTableCell className="font-mono text-sm">
                              {row.next_rfid ? (
                                <span className="font-semibold text-primary">{row.next_rfid}</span>
                              ) : (
                                <span className="text-muted">—</span>
                              )}
                            </ListTableCell>
                            <ListTableCell>
                              <Badge variant={badge.variant}>{badge.label}</Badge>
                            </ListTableCell>
                          </ListTableRow>
                        );
                      })}
                    </ListTableBody>
                  </ListTable>
                </div>
              )}
            </>
          )}
        </div>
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
          disabled={!preview || toUpdateCount === 0}
        >
          <UploadCloud className="mr-2 h-4 w-4" />
          Confirm &amp; Update Sheet ({toUpdateCount})
        </Button>
      </div>

      <ConfirmDialog
        isOpen={isConfirmOpen}
        title="Confirm Google Sheet reverse sync"
        description={
          <div className="space-y-2 text-sm text-muted">
            <p>
              You are about to update <strong className="text-text">{toUpdateCount}</strong> RFID{' '}
              {toUpdateCount === 1 ? 'cell' : 'cells'} in{' '}
              <strong className="text-text">{preview?.sheet_title}</strong> by appending{' '}
              <code className="font-mono text-text">_deleted</code>.
            </p>
            <ul className="list-disc space-y-1 pl-5 text-xs">
              <li>Only the RFID column in the Google Sheet will be updated.</li>
              <li>Hub member records and member IDs will remain unchanged.</li>
              <li>
                Future forward syncs will automatically skip rows whose RFID ends with{' '}
                <code className="font-mono">_deleted</code>.
              </li>
            </ul>
          </div>
        }
        confirmLabel="Update Google Sheet"
        confirmLoadingLabel="Updating..."
        isPending={isSyncing}
        onCancel={() => setIsConfirmOpen(false)}
        onConfirm={() => {
          void handleConfirmReverseSync();
        }}
      />
    </div>
  );
}
