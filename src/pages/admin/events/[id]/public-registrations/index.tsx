import { useMemo } from 'react';

import { useQueryClient } from '@tanstack/react-query';
import { Upload } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';

import { AdminPageShell } from '@/components/layout';
import { AdminInfiniteScrollFooter, AlertBanner, Button, SearchInputField } from '@/components/ui';
import { PAGINATION_DEFAULTS, ROUTE_PATHS, toRoute } from '@/config/constants';
import { useAdminAuthQuery } from '@/hooks/domain/auth';
import { useAdminEventQuery } from '@/hooks/domain/events';
import {
  ADMIN_PUBLIC_REGISTRATIONS_QUERY_KEY,
  useAdminPublicRegistrationsQuery,
  usePublicRegistrationsRealtime,
} from '@/hooks/domain/public-registrations';
import { useDebounceSearch, useDebouncedCallback, useInfiniteScrollTrigger } from '@/hooks/utils';
import { EventNavigationLinks } from '@/pages/admin/events/components';

import { PublicRegistrationsList } from '../registrations/components';

export function AdminPublicRegistrationsPage() {
  const { id: eventId } = useParams<{ id: string }>();
  const { can } = useAdminAuthQuery();

  const { searchTerm, setSearchTerm, normalizedSearchTerm, clearSearch } = useDebounceSearch();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const eventQuery = useAdminEventQuery(eventId ?? '');
  const publicRegistrationsQuery = useAdminPublicRegistrationsQuery(eventId ?? '', {
    pageSize: PAGINATION_DEFAULTS.adminRegistrationsPageSize,
    searchTerm: normalizedSearchTerm,
  });

  const handlePublicRegistrationChange = useDebouncedCallback(() => {
    if (!eventId) return;
    void queryClient.invalidateQueries({
      queryKey: ADMIN_PUBLIC_REGISTRATIONS_QUERY_KEY(eventId),
    });
  }, 1000);

  usePublicRegistrationsRealtime(eventId, {
    onRegistrationChange: handlePublicRegistrationChange,
  });

  const pages = publicRegistrationsQuery.data?.pages;
  const registrations = useMemo(() => pages?.flatMap((page) => page.items) ?? [], [pages]);
  const totalCount = pages?.[0]?.totalCount ?? 0;
  const hasNextPage = Boolean(publicRegistrationsQuery.hasNextPage);
  const isFetchingNextPage = Boolean(publicRegistrationsQuery.isFetchingNextPage);
  const fetchNextPage = publicRegistrationsQuery.fetchNextPage;

  const { sentinelRef } = useInfiniteScrollTrigger({
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  });

  if (!eventId) {
    return (
      <AdminPageShell>
        <AdminPageShell.Header title="Manage Public Registrations" />
        <AdminPageShell.Content>
          <p className="text-sm text-red-600">Invalid event ID</p>
        </AdminPageShell.Content>
      </AdminPageShell>
    );
  }

  const event = eventQuery.data;
  const isLoading = eventQuery.isLoading || publicRegistrationsQuery.isLoading;
  const error = eventQuery.error || publicRegistrationsQuery.error;
  const isEventArchived = event?.status === 'archived';
  const canWrite = can('canWriteAdminData');

  if (error) {
    return (
      <AdminPageShell>
        <AdminPageShell.Header title="Manage Public Registrations" />
        <AdminPageShell.Content>
          <div className="rounded-2xl border border-border bg-surface p-4">
            <p className="text-sm text-red-600">
              Error loading public registrations: {String(error)}
            </p>
          </div>
        </AdminPageShell.Content>
      </AdminPageShell>
    );
  }

  const navActions = (
    <>
      <Button
        asChild
        variant="primaryOutline"
        onClick={() => navigate(toRoute('adminRegistrations', { id: eventId }))}
      >
        View Member Registrations
      </Button>
      {canWrite && (
        <Button
          variant="primaryOutline"
          onClick={() => navigate(toRoute('adminPublicRegistrationsBulkUpload', { id: eventId }))}
        >
          <Upload className="mr-2 h-4 w-4" />
          Upload CSV
        </Button>
      )}
    </>
  );

  return (
    <AdminPageShell>
      <AdminPageShell.Header
        breadcrumbs={[
          { label: 'Events', to: ROUTE_PATHS.adminEvents },
          { label: event?.title ?? 'Event', to: toRoute('adminEventDetail', { id: eventId }) },
          { label: 'Public Registrations' },
        ]}
        navLinks={<EventNavigationLinks eventId={eventId} currentSection="public-registrations" />}
        title="Manage Public Registrations"
        description={`${totalCount} public registrations`}
        actions={navActions}
      />

      {event && event.status !== 'draft' && (
        <AlertBanner
          variant={event.status === 'archived' ? 'warning' : 'info'}
          description={
            isEventArchived
              ? 'This event is archived. Public registrations are read-only.'
              : 'This event is published. All public registrations are visible.'
          }
        />
      )}

      <AdminPageShell.Filters>
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
          <SearchInputField
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            onClear={clearSearch}
            placeholder="Search by name or email"
          />
          <Button
            type="button"
            variant="primaryOutline"
            onClick={clearSearch}
            disabled={normalizedSearchTerm.length === 0}
          >
            Clear
          </Button>
        </div>
      </AdminPageShell.Filters>

      <AdminPageShell.Content isLoading={isLoading} loadingMessage="Loading registrations...">
        <div className="rounded-2xl border border-border bg-surface">
          <PublicRegistrationsList
            registrations={registrations}
            isLoading={isLoading}
            eventId={eventId}
            isEventArchived={isEventArchived}
            searchTerm={normalizedSearchTerm}
            canWrite={canWrite}
          />

          <AdminInfiniteScrollFooter
            currentCount={registrations.length}
            totalCount={totalCount}
            entityName="public registration"
            hasNextPage={hasNextPage}
            isFetchingNextPage={isFetchingNextPage}
            onFetchNextPage={() => fetchNextPage()}
            sentinelRef={sentinelRef}
          />
        </div>
      </AdminPageShell.Content>
    </AdminPageShell>
  );
}
