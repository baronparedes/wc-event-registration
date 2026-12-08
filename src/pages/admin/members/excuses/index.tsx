import { useMemo, useState } from 'react';

import { CalendarOff, RefreshCw, ShieldCheck, X } from 'lucide-react';
import { Link } from 'react-router-dom';

import { AdminBaseNavigation, AdminPageShell } from '@/components/layout';
import { AdminInfiniteScrollFooter, AlertBanner, Badge, Button, EmptyState } from '@/components/ui';
import { PAGINATION_DEFAULTS, ROUTE_PATHS } from '@/config/constants';
import { useAdminAuthQuery } from '@/hooks/domain/auth';
import {
  useAdminMembersExcusesDashboardQuery,
  useAdminMembersExcusesQuery,
} from '@/hooks/domain/members';
import { useDebounceSearch, useInfiniteScrollTrigger, useIsMobileViewport } from '@/hooks/utils';
import type {
  MemberExcuseKpiFilter,
  MemberExcuseStatusFilter,
  MemberExcuseTypeFilter,
} from '@/lib/domain/members';
import { MembersNavigationTabs } from '@/pages/admin/members/components';

import {
  ExcusesFiltersToolbar,
  ExcusesKpiCards,
  ExcusesListTable,
  ExcusesMobileList,
  getKpiFilterLabel,
} from './components';

export function AdminMembersExcusesPage() {
  const { can } = useAdminAuthQuery();
  const isMobileViewport = useIsMobileViewport();
  const { searchTerm, setSearchTerm, normalizedSearchTerm, clearSearch } = useDebounceSearch();

  const [kpiFilter, setKpiFilter] = useState<MemberExcuseKpiFilter>('all');
  const [typeFilter, setTypeFilter] = useState<MemberExcuseTypeFilter>('all');
  const [statusFilter, setStatusFilter] = useState<MemberExcuseStatusFilter>('all');

  const kpisQuery = useAdminMembersExcusesDashboardQuery();
  const excusesQuery = useAdminMembersExcusesQuery({
    pageSize: PAGINATION_DEFAULTS.adminMemberExcusesPageSize,
    kpiFilter,
    typeFilter,
    statusFilter,
    searchTerm: normalizedSearchTerm,
  });

  const canManageApprovals = can('canWriteAdminData');
  const pages = excusesQuery.data?.pages;
  const records = useMemo(() => pages?.flatMap((page) => page.items) ?? [], [pages]);
  const totalCount = pages?.[0]?.totalCount ?? 0;
  const hasNextPage = Boolean(excusesQuery.hasNextPage);
  const isFetchingNextPage = Boolean(excusesQuery.isFetchingNextPage);
  const fetchNextPage = excusesQuery.fetchNextPage;

  const { sentinelRef } = useInfiniteScrollTrigger({
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  });

  const hasActiveFilters =
    kpiFilter !== 'all' ||
    typeFilter !== 'all' ||
    statusFilter !== 'all' ||
    normalizedSearchTerm.length > 0;

  const isInitialLoading = kpisQuery.isLoading && excusesQuery.isLoading;
  const isRefreshing = kpisQuery.isRefetching || excusesQuery.isRefetching;
  const topLevelError = kpisQuery.error ?? excusesQuery.error;

  const handleRefresh = () => {
    void Promise.all([kpisQuery.refetch(), excusesQuery.refetch()]);
  };

  const handleClearFilters = () => {
    setKpiFilter('all');
    setTypeFilter('all');
    setStatusFilter('all');
    clearSearch();
  };

  return (
    <AdminPageShell>
      <AdminPageShell.Header
        breadcrumbs={[
          { label: 'Members', to: ROUTE_PATHS.adminMembers },
          { label: 'Excuses & Leaves' },
        ]}
        title="Member Excuses & Long Leaves"
        description="Track active long leaves, upcoming Sunday excuses, pending leave approvals, and volunteers returning soon."
        actions={
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
            {canManageApprovals && (
              <Link
                to={ROUTE_PATHS.adminApprovals}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-2 text-sm font-medium text-text hover:bg-surface-hover transition-colors"
              >
                <ShieldCheck className="h-4 w-4 text-primary" />
                Approvals
              </Link>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleRefresh}
              disabled={isInitialLoading || isRefreshing}
              className="w-full sm:w-auto"
            >
              <RefreshCw className={`mr-2 h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} />
              {isRefreshing ? 'Refreshing...' : 'Refresh'}
            </Button>
          </div>
        }
      />

      <AdminBaseNavigation />
      <MembersNavigationTabs />

      <AdminPageShell.Content>
        {(() => {
          if (isInitialLoading) {
            return (
              <div className="flex flex-col gap-6 animate-pulse py-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  {[...Array(4)].map((_, i) => (
                    <div key={i} className="h-28 rounded-2xl bg-surface/80 border border-border" />
                  ))}
                </div>
                <div className="h-14 rounded-2xl bg-surface/80 border border-border" />
                <div className="h-72 rounded-2xl bg-surface/80 border border-border" />
              </div>
            );
          }

          if (topLevelError) {
            return (
              <div className="py-6">
                <AlertBanner
                  variant="error"
                  title="Failed to load excuses and long leaves"
                  description={
                    topLevelError.message ||
                    'An unexpected error occurred while loading member excuses and long leaves.'
                  }
                  action={
                    <Button type="button" variant="outline" size="sm" onClick={handleRefresh}>
                      Try Again
                    </Button>
                  }
                />
              </div>
            );
          }

          if (kpisQuery.data && kpisQuery.data.totalExcusesCount === 0 && !hasActiveFilters) {
            return (
              <div className="rounded-2xl border border-border bg-surface px-6 py-12">
                <EmptyState
                  icon={<CalendarOff className="h-6 w-6" />}
                  title="No excuses or long leaves found"
                  description="Single-Sunday excuses and long leave requests submitted by members will appear here."
                />
              </div>
            );
          }

          return (
            <div className="flex flex-col gap-6">
              {kpisQuery.data && (
                <ExcusesKpiCards
                  data={kpisQuery.data}
                  activeKpiFilter={kpiFilter}
                  onSelectKpiFilter={setKpiFilter}
                />
              )}

              <ExcusesFiltersToolbar
                typeFilter={typeFilter}
                onTypeChange={setTypeFilter}
                statusFilter={statusFilter}
                onStatusChange={setStatusFilter}
                searchQuery={searchTerm}
                onSearchChange={setSearchTerm}
                onSearchClear={clearSearch}
              />

              {kpiFilter !== 'all' && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface-subtle px-4 py-2.5">
                  <div className="flex items-center gap-2 text-sm text-text">
                    <span className="text-muted">Quick filter:</span>
                    <Badge variant="default">{getKpiFilterLabel(kpiFilter)}</Badge>
                    <span className="text-xs text-muted">
                      ({totalCount} {totalCount === 1 ? 'record' : 'records'})
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setKpiFilter('all')}
                  >
                    <X className="mr-1 h-3.5 w-3.5" />
                    Clear KPI filter
                  </Button>
                </div>
              )}

              {(() => {
                if (excusesQuery.isLoading) {
                  return (
                    <div className="h-72 animate-pulse rounded-2xl bg-surface/80 border border-border" />
                  );
                }

                if (records.length === 0) {
                  return (
                    <div className="rounded-2xl border border-border bg-surface px-6 py-12">
                      <EmptyState
                        icon={<CalendarOff className="h-6 w-6" />}
                        title="No matching excuses or long leaves"
                        description="Try adjusting your search query, type, status, or KPI filter."
                        action={
                          hasActiveFilters ? (
                            <Button type="button" variant="outline" onClick={handleClearFilters}>
                              Clear Filters
                            </Button>
                          ) : undefined
                        }
                      />
                    </div>
                  );
                }

                return (
                  <div className="space-y-4">
                    {isMobileViewport ? (
                      <ExcusesMobileList
                        records={records}
                        canManageApprovals={canManageApprovals}
                      />
                    ) : (
                      <ExcusesListTable records={records} canManageApprovals={canManageApprovals} />
                    )}

                    <AdminInfiniteScrollFooter
                      currentCount={records.length}
                      totalCount={totalCount}
                      entityName="record"
                      hasNextPage={hasNextPage}
                      isFetchingNextPage={isFetchingNextPage}
                      onFetchNextPage={() => fetchNextPage()}
                      sentinelRef={sentinelRef}
                    />
                  </div>
                );
              })()}
            </div>
          );
        })()}
      </AdminPageShell.Content>
    </AdminPageShell>
  );
}
