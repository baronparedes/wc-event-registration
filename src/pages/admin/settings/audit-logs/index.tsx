import { useMemo, useState } from 'react';

import { Download, ExternalLink, Eye, RotateCcw, ScrollText, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';

import { AdminBaseNavigation, AdminPageShell } from '@/components/layout';
import {
  AdminInfiniteScrollFooter,
  AlertBanner,
  Avatar,
  Badge,
  Button,
  ButtonGroup,
  type ButtonGroupOption,
  EmptyState,
  FormSelectField,
  ListTable,
  ListTableBody,
  ListTableCell,
  ListTableHead,
  ListTableHeaderCell,
  ListTableHeaderRow,
  ListTableRow,
  MobileCard,
  MobileCardActionButton,
  MobileCardActions,
  MobileCardBody,
  MobileCardContent,
  MobileCardContentItem,
  MobileCardHeader,
  SearchInputField,
} from '@/components/ui';
import type { SelectOption } from '@/components/ui/FormSelectField';
import { ROUTE_PATHS } from '@/config/constants';
import {
  useAdminAuditFacetsQuery,
  useAdminAuditLogsInfiniteQuery,
  useExportAuditLogsCsvMutation,
} from '@/hooks/domain/admin-audit';
import { useDebounceSearch, useInfiniteScrollTrigger, useIsMobileViewport } from '@/hooks/utils';
import {
  AUDIT_SOURCE_META,
  type AdminAuditLogItem,
  type AdminAuditLogsFilters,
  type AuditLogSource,
  formatAuditSlugLabel,
  getAuditActionMeta,
  getAuditResourceTypeLabel,
  resolveAuditResourceRoute,
  summarizeAuditMetadata,
} from '@/lib/domain/admin-audit';
import { formatDateTime } from '@/lib/infrastructure';

import { AuditLogDetailDialog } from './components/AuditLogDetailDialog';

type DateRangePreset = '24h' | '7d' | '30d' | 'all';

const DATE_RANGE_OPTIONS: ButtonGroupOption<DateRangePreset>[] = [
  { value: '24h', label: 'Last 24h' },
  { value: '7d', label: '7d' },
  { value: '30d', label: '30d' },
  { value: 'all', label: 'All Time' },
];

const SOURCE_SELECT_OPTIONS: SelectOption[] = [
  { value: 'trigger', label: 'DB Trigger' },
  { value: 'edge_function', label: 'Edge Function' },
  { value: 'cron', label: 'Cron Job' },
  { value: 'system', label: 'System Sync' },
];

const PRESET_HOURS: Record<Exclude<DateRangePreset, 'all'>, number> = {
  '24h': 24,
  '7d': 24 * 7,
  '30d': 24 * 30,
};

function computeDateFromPreset(preset: DateRangePreset): string | undefined {
  if (preset === 'all') return undefined;
  const hours = PRESET_HOURS[preset];
  return new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
}

function triggerCsvBrowserDownload(csvText: string, filename: string) {
  const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(objectUrl);
}

export function AdminAuditLogsPage() {
  const isMobile = useIsMobileViewport();
  const { searchTerm, setSearchTerm, normalizedSearchTerm, clearSearch } = useDebounceSearch();

  const [resourceTypeFilter, setResourceTypeFilter] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [sourceFilter, setSourceFilter] = useState<AuditLogSource | ''>('');
  const [actorEmailFilter, setActorEmailFilter] = useState('');
  const [requestIdFilter, setRequestIdFilter] = useState('');
  const [datePreset, setDatePreset] = useState<DateRangePreset>('30d');
  const [dateFromIso, setDateFromIso] = useState<string | undefined>(() =>
    computeDateFromPreset('30d'),
  );
  const [selectedLog, setSelectedLog] = useState<AdminAuditLogItem | null>(null);

  const filters = useMemo<AdminAuditLogsFilters>(
    () => ({
      search: normalizedSearchTerm || undefined,
      resourceType: resourceTypeFilter || undefined,
      action: actionFilter || undefined,
      source: sourceFilter || undefined,
      actorEmail: actorEmailFilter || undefined,
      requestId: requestIdFilter || undefined,
      dateFrom: dateFromIso,
    }),
    [
      normalizedSearchTerm,
      resourceTypeFilter,
      actionFilter,
      sourceFilter,
      actorEmailFilter,
      requestIdFilter,
      dateFromIso,
    ],
  );

  const logsQuery = useAdminAuditLogsInfiniteQuery(filters);
  const facetsQuery = useAdminAuditFacetsQuery();
  const exportMutation = useExportAuditLogsCsvMutation();

  const logs = useMemo(
    () => logsQuery.data?.pages.flatMap((page) => page.items) ?? [],
    [logsQuery.data],
  );

  const { sentinelRef } = useInfiniteScrollTrigger({
    hasNextPage: logsQuery.hasNextPage,
    isFetchingNextPage: logsQuery.isFetchingNextPage,
    fetchNextPage: logsQuery.fetchNextPage,
  });

  const resourceTypeOptions = useMemo<SelectOption[]>(() => {
    const rawTypes = facetsQuery.data?.resource_types ?? [];
    return rawTypes.map((rt) => ({
      value: rt,
      label: getAuditResourceTypeLabel(rt),
    }));
  }, [facetsQuery.data?.resource_types]);

  const actionOptions = useMemo<SelectOption[]>(() => {
    const rawActions = facetsQuery.data?.actions ?? [];
    return rawActions.map((act) => ({
      value: act,
      label: `${getAuditActionMeta(act).label} (${act})`,
    }));
  }, [facetsQuery.data?.actions]);

  const actorOptions = useMemo<SelectOption[]>(() => {
    const rawActors = facetsQuery.data?.actors ?? [];
    return rawActors.map((actor) => ({
      value: actor.email,
      label: actor.name ? `${actor.name} (${actor.email})` : actor.email,
    }));
  }, [facetsQuery.data?.actors]);

  const hasActiveFilters = Boolean(
    normalizedSearchTerm ||
    resourceTypeFilter ||
    actionFilter ||
    sourceFilter ||
    actorEmailFilter ||
    requestIdFilter ||
    datePreset !== '30d',
  );

  function handleDatePresetChange(nextPreset: DateRangePreset) {
    setDatePreset(nextPreset);
    setDateFromIso(computeDateFromPreset(nextPreset));
  }

  function handleResetFilters() {
    clearSearch();
    setResourceTypeFilter('');
    setActionFilter('');
    setSourceFilter('');
    setActorEmailFilter('');
    setRequestIdFilter('');
    handleDatePresetChange('30d');
  }

  function handleFilterByRequestId(nextRequestId: string) {
    setRequestIdFilter(nextRequestId);
    handleDatePresetChange('all');
  }

  async function handleExportCsv() {
    try {
      const response = await exportMutation.mutateAsync(filters);
      const filename =
        response.filename || `audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
      triggerCsvBrowserDownload(response.text, filename);
      toast.success('Audit logs CSV exported.');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to export audit logs CSV.';
      toast.error(message);
    }
  }

  return (
    <AdminPageShell wide>
      <AdminPageShell.Header
        title="Audit Logs"
        description="Immutable trail of security, configuration, recruitment, and administrative actions across the platform."
        breadcrumbs={[
          { label: 'Settings', to: ROUTE_PATHS.adminSettings },
          { label: 'Audit Logs' },
        ]}
        actions={
          <Button
            type="button"
            variant="primaryOutline"
            size="sm"
            onClick={() => void handleExportCsv()}
            disabled={exportMutation.isPending || logsQuery.isLoading}
          >
            <Download className="mr-1.5 h-4 w-4" aria-hidden="true" />
            {exportMutation.isPending ? 'Exporting...' : 'Export Filtered CSV'}
          </Button>
        }
      />

      <AdminBaseNavigation />

      <AdminPageShell.Filters className="space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="w-full lg:max-w-md">
            <SearchInputField
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              onClear={clearSearch}
              placeholder="Search actor, action, resource ID, or request ID..."
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ButtonGroup
              value={datePreset}
              onChange={handleDatePresetChange}
              options={DATE_RANGE_OPTIONS}
              size="sm"
              ariaLabel="Filter audit logs by timeframe"
            />
            {hasActiveFilters && (
              <Button type="button" variant="primaryOutline" size="sm" onClick={handleResetFilters}>
                <RotateCcw className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                Reset
              </Button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <FormSelectField
            id="audit-filter-resource-type"
            label="Resource Type"
            value={resourceTypeFilter}
            onChange={setResourceTypeFilter}
            options={resourceTypeOptions}
            placeholder="All Resource Types"
          />

          <FormSelectField
            id="audit-filter-action"
            label="Action"
            value={actionFilter}
            onChange={setActionFilter}
            options={actionOptions}
            placeholder="All Actions"
            searchable
            searchPlaceholder="Search actions..."
          />

          <FormSelectField
            id="audit-filter-actor"
            label="Actor"
            value={actorEmailFilter}
            onChange={setActorEmailFilter}
            options={actorOptions}
            placeholder="All Actors"
            searchable
            searchPlaceholder="Search actors..."
          />

          <FormSelectField
            id="audit-filter-source"
            label="Source"
            value={sourceFilter}
            onChange={(next) => setSourceFilter((next || '') as AuditLogSource | '')}
            options={SOURCE_SELECT_OPTIONS}
            placeholder="All Sources"
          />
        </div>

        {requestIdFilter && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface-subtle px-3.5 py-2.5">
            <div className="flex min-w-0 items-center gap-2 text-xs">
              <span className="font-semibold text-text">Correlated Request ID:</span>
              <code className="truncate font-mono text-primary">{requestIdFilter}</code>
            </div>
            <Button
              type="button"
              variant="primaryOutline"
              size="sm"
              onClick={() => setRequestIdFilter('')}
            >
              <X className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
              Clear Correlation Filter
            </Button>
          </div>
        )}
      </AdminPageShell.Filters>

      <AdminPageShell.Content
        isLoading={logsQuery.isLoading}
        loadingMessage="Loading audit trail..."
      >
        {logsQuery.isError && (
          <AlertBanner
            variant="error"
            title="Unable to load audit logs"
            description={
              logsQuery.error instanceof Error
                ? logsQuery.error.message
                : 'An unexpected error occurred while reading audit logs.'
            }
          />
        )}

        {!logsQuery.isError && logs.length === 0 ? (
          <div className="rounded-2xl border border-border bg-surface px-6 py-12">
            <EmptyState
              icon={<ScrollText className="h-8 w-8 text-muted" />}
              title={hasActiveFilters ? 'No matching audit logs' : 'No audit logs recorded yet'}
              description={
                hasActiveFilters
                  ? 'Try broadening your timeframe or clearing active filters.'
                  : 'Administrative actions and security events will appear here automatically.'
              }
              action={
                hasActiveFilters ? (
                  <Button type="button" variant="primaryOutline" onClick={handleResetFilters}>
                    Reset Filters
                  </Button>
                ) : undefined
              }
            />
          </div>
        ) : (
          !logsQuery.isError && (
            <div className="overflow-hidden rounded-2xl border border-border bg-surface">
              {isMobile ? (
                <div className="space-y-3 p-4">
                  {logs.map((log) => {
                    const actionMeta = getAuditActionMeta(log.action);
                    const resourceLabel = getAuditResourceTypeLabel(log.resource_type);
                    const sourceMeta = AUDIT_SOURCE_META[log.source] ?? AUDIT_SOURCE_META.trigger;
                    const actorName =
                      log.actor_name ||
                      log.actor_email ||
                      (log.source === 'cron' ? 'Automated Cron' : 'System Process');
                    const summary = summarizeAuditMetadata(log.metadata);

                    return (
                      <MobileCard key={log.id}>
                        <MobileCardHeader>
                          <div className="flex min-w-0 items-center gap-2.5">
                            <Avatar
                              avatarObjectKey={log.actor_avatar_object_key}
                              name={actorName}
                              className="h-9 w-9 shrink-0 ring-1 ring-border"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-semibold text-text">
                                {actorName}
                              </p>
                              <p className="truncate text-xs text-muted">
                                {formatDateTime(log.created_at)}
                              </p>
                            </div>
                          </div>
                          <Badge variant={actionMeta.variant}>{actionMeta.label}</Badge>
                        </MobileCardHeader>

                        <MobileCardBody>
                          <MobileCardContent>
                            <MobileCardContentItem
                              label="Resource"
                              value={
                                <span className="inline-flex flex-wrap items-center gap-1.5">
                                  <span>{resourceLabel}</span>
                                  {log.resource_id && (
                                    <code className="font-mono text-xs text-muted">
                                      ({log.resource_id.slice(0, 12)}
                                      {log.resource_id.length > 12 ? '…' : ''})
                                    </code>
                                  )}
                                </span>
                              }
                            />
                            <MobileCardContentItem
                              label="Source"
                              value={<Badge variant={sourceMeta.variant}>{sourceMeta.label}</Badge>}
                            />
                            {summary !== '—' && (
                              <MobileCardContentItem label="Summary" value={summary} />
                            )}
                          </MobileCardContent>

                          <MobileCardActions>
                            <MobileCardActionButton onClick={() => setSelectedLog(log)}>
                              Inspect Details
                            </MobileCardActionButton>
                          </MobileCardActions>
                        </MobileCardBody>
                      </MobileCard>
                    );
                  })}
                </div>
              ) : (
                <ListTable>
                  <ListTableHead>
                    <ListTableHeaderRow>
                      <ListTableHeaderCell>Timestamp</ListTableHeaderCell>
                      <ListTableHeaderCell>Actor</ListTableHeaderCell>
                      <ListTableHeaderCell>Action</ListTableHeaderCell>
                      <ListTableHeaderCell>Resource</ListTableHeaderCell>
                      <ListTableHeaderCell>Source</ListTableHeaderCell>
                      <ListTableHeaderCell>Summary</ListTableHeaderCell>
                      <ListTableHeaderCell className="text-right">Details</ListTableHeaderCell>
                    </ListTableHeaderRow>
                  </ListTableHead>
                  <ListTableBody>
                    {logs.map((log) => {
                      const actionMeta = getAuditActionMeta(log.action);
                      const resourceLabel = getAuditResourceTypeLabel(log.resource_type);
                      const sourceMeta = AUDIT_SOURCE_META[log.source] ?? AUDIT_SOURCE_META.trigger;
                      const resourceRoute = resolveAuditResourceRoute(
                        log.resource_type,
                        log.resource_id,
                        log.metadata,
                      );
                      const actorName =
                        log.actor_name ||
                        log.actor_email ||
                        (log.source === 'cron' ? 'Automated Cron' : 'System Process');
                      const summary = summarizeAuditMetadata(log.metadata);

                      return (
                        <ListTableRow key={log.id}>
                          <ListTableCell className="whitespace-nowrap text-xs text-muted">
                            {formatDateTime(log.created_at)}
                          </ListTableCell>

                          <ListTableCell>
                            <div className="flex items-center gap-2.5">
                              <Avatar
                                avatarObjectKey={log.actor_avatar_object_key}
                                name={actorName}
                                className="h-8 w-8 shrink-0 ring-1 ring-border"
                              />
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="truncate text-sm font-medium text-text">
                                    {actorName}
                                  </span>
                                  {log.actor_role && (
                                    <Badge variant="outline">
                                      {formatAuditSlugLabel(log.actor_role)}
                                    </Badge>
                                  )}
                                </div>
                                {log.actor_email && log.actor_name && (
                                  <p className="truncate text-xs text-muted">{log.actor_email}</p>
                                )}
                              </div>
                            </div>
                          </ListTableCell>

                          <ListTableCell>
                            <Badge variant={actionMeta.variant}>{actionMeta.label}</Badge>
                          </ListTableCell>

                          <ListTableCell>
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-semibold text-text">
                                  {resourceLabel}
                                </span>
                                {resourceRoute && (
                                  <Link
                                    to={resourceRoute}
                                    className="inline-flex items-center text-primary hover:underline"
                                    aria-label={`Open ${resourceLabel}`}
                                  >
                                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                                  </Link>
                                )}
                              </div>
                              {log.resource_id && (
                                <p className="max-w-[10rem] truncate font-mono text-xs text-muted">
                                  {log.resource_id}
                                </p>
                              )}
                            </div>
                          </ListTableCell>

                          <ListTableCell>
                            <Badge variant={sourceMeta.variant}>{sourceMeta.label}</Badge>
                          </ListTableCell>

                          <ListTableCell className="max-w-[18rem] truncate text-xs text-muted">
                            {summary}
                          </ListTableCell>

                          <ListTableCell className="text-right">
                            <Button
                              type="button"
                              variant="primaryOutline"
                              size="sm"
                              onClick={() => setSelectedLog(log)}
                            >
                              <Eye className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                              Inspect
                            </Button>
                          </ListTableCell>
                        </ListTableRow>
                      );
                    })}
                  </ListTableBody>
                </ListTable>
              )}

              <AdminInfiniteScrollFooter
                currentCount={logs.length}
                totalCount={logs.length}
                summaryText={
                  logsQuery.hasNextPage
                    ? `Showing ${logs.length} audit log entries (scroll for older entries)`
                    : `Showing all ${logs.length} matching audit log ${logs.length === 1 ? 'entry' : 'entries'}`
                }
                hasNextPage={logsQuery.hasNextPage}
                isFetchingNextPage={logsQuery.isFetchingNextPage}
                onFetchNextPage={() => void logsQuery.fetchNextPage()}
                sentinelRef={sentinelRef}
              />
            </div>
          )
        )}
      </AdminPageShell.Content>

      <AuditLogDetailDialog
        key={selectedLog?.id ?? 'closed'}
        log={selectedLog}
        isOpen={Boolean(selectedLog)}
        onClose={() => setSelectedLog(null)}
        onFilterByRequestId={handleFilterByRequestId}
      />
    </AdminPageShell>
  );
}
