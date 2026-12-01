import { Fragment } from 'react';

import { ChevronDown, ChevronRight, RefreshCw } from 'lucide-react';

import {
  AlertBanner,
  Button,
  ButtonGroup,
  ListTable,
  ListTableBody,
  ListTableCell,
  ListTableHead,
  ListTableHeaderCell,
  ListTableHeaderRow,
  ListTableRow,
} from '@/components/ui';
import type { GoogleMemberSyncPreviewResult, MemberCsvPreviewRow } from '@/lib/domain/members';
import { formatDateTime } from '@/lib/infrastructure';
import {
  getOperationBadgeClass,
  getOperationLabel,
  getRowSummaryNote,
} from '@/pages/admin/members/import/utils';

import { ImportPreviewRowDetails } from '../ImportPreviewRowDetails';
import { type PreviewFilterMode, isRowUnchanged } from './constants';

export interface GoogleSheetPreviewTableProps {
  preview: GoogleMemberSyncPreviewResult;
  filteredRows: MemberCsvPreviewRow[];
  filterMode: PreviewFilterMode;
  changesAndErrorsCount: number;
  expandedRowNumbers: Set<number>;
  allFilteredExpanded: boolean;
  onFilterModeChange: (mode: PreviewFilterMode) => void;
  onRefreshPreview: () => void;
  onToggleAllRows: () => void;
  onToggleRow: (rowNumber: number) => void;
}

export function GoogleSheetPreviewTable({
  preview,
  filteredRows,
  filterMode,
  changesAndErrorsCount,
  expandedRowNumbers,
  allFilteredExpanded,
  onFilterModeChange,
  onRefreshPreview,
  onToggleAllRows,
  onToggleRow,
}: GoogleSheetPreviewTableProps) {
  return (
    <div className="space-y-3 rounded-xl border border-border bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-md border border-border bg-background px-2.5 py-1 text-xs text-muted">
            Total: <strong className="text-text">{preview.summary.total_rows}</strong>
          </span>
          <span className="rounded-md border border-secondary/30 bg-secondary/10 px-2.5 py-1 text-xs font-medium text-secondary">
            Insert: {preview.summary.insert_count}
          </span>
          <span className="rounded-md border border-primary/30 bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">
            Update: {preview.summary.update_count}
          </span>
          {preview.summary.update_member_id_count > 0 && (
            <span className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-700">
              Update Member ID: {preview.summary.update_member_id_count}
            </span>
          )}
          <span className="rounded-md border border-border bg-background px-2.5 py-1 text-xs text-muted">
            Unchanged: {preview.summary.unchanged_count}
          </span>
          {preview.summary.error_count > 0 && (
            <span className="rounded-md border border-danger/30 bg-danger/10 px-2.5 py-1 text-xs font-medium text-danger">
              Skipped: {preview.summary.error_count}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="primaryOutline" size="sm" onClick={onRefreshPreview}>
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
            Refresh Preview
          </Button>
          {filteredRows.length > 0 && (
            <Button type="button" variant="primaryOutline" size="sm" onClick={onToggleAllRows}>
              {allFilteredExpanded ? 'Collapse All Details' : 'Expand All Details'}
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <ButtonGroup
          size="sm"
          ariaLabel="Filter preview rows"
          value={filterMode}
          onChange={(value) => onFilterModeChange(value as PreviewFilterMode)}
          options={[
            { value: 'changes', label: `Changes & Skipped (${changesAndErrorsCount})` },
            { value: 'insert', label: `Insert (${preview.summary.insert_count})` },
            {
              value: 'update',
              label: `Update (${preview.summary.update_count + preview.summary.update_member_id_count})`,
            },
            { value: 'unchanged', label: `Unchanged (${preview.summary.unchanged_count})` },
            { value: 'error', label: `Skipped (${preview.summary.error_count})` },
            { value: 'all', label: `All (${preview.summary.total_rows})` },
          ]}
        />
        <span className="text-xs text-muted">Previewed on {formatDateTime(preview.timestamp)}</span>
      </div>

      {preview.summary.total_rows === 0 && (
        <AlertBanner
          variant="info"
          title="No data rows found in Google Sheet"
          description="The configured Google Sheet does not contain any member rows to sync."
        />
      )}
      {preview.summary.total_rows > 0 && filteredRows.length === 0 && (
        <div className="rounded-xl border border-border bg-background p-6 text-center text-sm text-muted space-y-2">
          <p>
            {filterMode === 'changes'
              ? 'All valid rows in the Google Sheet match the current member records — no field changes detected.'
              : 'No rows match the selected filter.'}
          </p>
          {filterMode !== 'all' && (
            <Button
              type="button"
              variant="primaryOutline"
              size="sm"
              onClick={() => onFilterModeChange('all')}
            >
              Show All Rows ({preview.summary.total_rows})
            </Button>
          )}
        </div>
      )}
      {preview.summary.total_rows > 0 && filteredRows.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-border">
          <ListTable density="dense" className="table-fixed">
            <ListTableHead>
              <ListTableHeaderRow variant="plain">
                <ListTableHeaderCell className="w-10 text-center">
                  <span className="sr-only">Toggle row details</span>
                </ListTableHeaderCell>
                <ListTableHeaderCell className="w-16">Row</ListTableHeaderCell>
                <ListTableHeaderCell className="w-32">RFID</ListTableHeaderCell>
                <ListTableHeaderCell className="w-48">Name</ListTableHeaderCell>
                <ListTableHeaderCell className="w-36">Action</ListTableHeaderCell>
                <ListTableHeaderCell>Pending Changes / Notes</ListTableHeaderCell>
              </ListTableHeaderRow>
            </ListTableHead>
            <ListTableBody divider="default">
              {filteredRows.map((row) => {
                const isExpanded = expandedRowNumbers.has(row.row_number);
                const unchanged = isRowUnchanged(row);
                return (
                  <Fragment key={`${row.row_number}-${row.member_id}`}>
                    <ListTableRow hover="none">
                      <ListTableCell className="text-center">
                        <button
                          type="button"
                          onClick={() => onToggleRow(row.row_number)}
                          className="inline-flex h-6 w-6 items-center justify-center rounded text-muted transition-colors hover:bg-background hover:text-text focus:outline-none focus-visible:ring-1 focus-visible:ring-primary"
                          aria-label={
                            isExpanded
                              ? `Collapse details for row ${row.row_number}`
                              : `Expand details for row ${row.row_number}`
                          }
                          aria-expanded={isExpanded}
                        >
                          {isExpanded ? (
                            <ChevronDown className="h-4 w-4" />
                          ) : (
                            <ChevronRight className="h-4 w-4" />
                          )}
                        </button>
                      </ListTableCell>
                      <ListTableCell className="text-sm">{row.row_number}</ListTableCell>
                      <ListTableCell className="font-mono text-sm">
                        {row.member_id || '—'}
                      </ListTableCell>
                      <ListTableCell className="text-sm font-medium text-text">
                        {row.first_name || row.last_name ? (
                          <>
                            {row.first_name} {row.last_name}{' '}
                            {row.nickname && (
                              <span className="font-normal text-muted">({row.nickname})</span>
                            )}
                          </>
                        ) : (
                          <span className="text-muted">—</span>
                        )}
                      </ListTableCell>
                      <ListTableCell>
                        {unchanged ? (
                          <span className="inline-flex rounded-full bg-background border border-border px-2 py-0.5 text-xs font-medium text-muted">
                            Unchanged
                          </span>
                        ) : (
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${getOperationBadgeClass(
                              row.operation,
                            )}`}
                          >
                            {row.operation === 'error'
                              ? 'Skipped'
                              : getOperationLabel(row.operation)}
                          </span>
                        )}
                      </ListTableCell>
                      <ListTableCell className="truncate text-xs text-muted">
                        {getRowSummaryNote(row)}
                      </ListTableCell>
                    </ListTableRow>

                    {isExpanded && (
                      <ListTableRow hover="none">
                        <ListTableCell colSpan={6} className="bg-surface/50 p-3 pt-1">
                          <ImportPreviewRowDetails row={row} />
                        </ListTableCell>
                      </ListTableRow>
                    )}
                  </Fragment>
                );
              })}
            </ListTableBody>
          </ListTable>
        </div>
      )}
    </div>
  );
}
