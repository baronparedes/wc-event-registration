import { useMemo, useState } from 'react';

import { Activity } from 'lucide-react';

import {
  AdminInfiniteScrollFooter,
  Avatar,
  Badge,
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
  MobileCardBody,
  MobileCardContent,
  MobileCardHeader,
} from '@/components/ui';
import { useAppAccessEventsQuery } from '@/hooks/domain/connected-apps';
import { useInfiniteScrollTrigger, useIsMobileViewport } from '@/hooks/utils';
import type { AppAccessEvent, ConnectedApp } from '@/lib/domain/connected-apps';
import { formatDateTime } from '@/lib/infrastructure';

interface AccessActivityTabProps {
  apps: ConnectedApp[];
}

function getResultBadgeVariant(
  result: string,
): 'default' | 'secondary' | 'destructive' | 'outline' {
  if (result === 'allowed' || result === 'delivered' || result === 'issued') return 'default';
  if (result === 'failed') return 'destructive';
  if (result === 'denied') return 'secondary';
  return 'outline';
}

function getEventLabel(event: AppAccessEvent['event']): string {
  switch (event) {
    case 'code_issued':
      return 'Code Issued';
    case 'exchange':
      return 'Code Exchange';
    case 'check':
      return 'Access Check';
    case 'webhook_sent':
      return 'Webhook Sent';
    case 'webhook_failed':
      return 'Webhook Failed';
  }
}

export function AccessActivityTab({ apps }: AccessActivityTabProps) {
  const isMobile = useIsMobileViewport();
  const [selectedApp, setSelectedApp] = useState<string>('all');
  const eventsQuery = useAppAccessEventsQuery(selectedApp);

  const filterOptions = [
    { value: 'all', label: 'All Connected Apps' },
    ...apps.map((app) => ({ value: app.slug, label: app.name })),
  ];

  const pages = eventsQuery.data?.pages;
  const events = useMemo(() => pages?.flatMap((page) => page.items) ?? [], [pages]);
  const totalCount = pages?.[0]?.totalCount ?? events.length;
  const hasNextPage = Boolean(eventsQuery.hasNextPage);
  const isFetchingNextPage = Boolean(eventsQuery.isFetchingNextPage);
  const fetchNextPage = eventsQuery.fetchNextPage;

  const { sentinelRef } = useInfiniteScrollTrigger({
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  });

  return (
    <div className="space-y-4">
      <div className="max-w-xs">
        <FormSelectField
          label="Filter by App"
          placeholder=""
          options={filterOptions}
          value={selectedApp}
          onChange={setSelectedApp}
        />
      </div>

      {eventsQuery.isLoading && (
        <p className="py-8 text-center text-sm text-muted">Loading recent activity…</p>
      )}
      {!eventsQuery.isLoading && events.length === 0 && (
        <EmptyState
          icon={<Activity className="h-8 w-8" aria-hidden="true" />}
          title="No access activity yet"
          description="Sign-in exchanges, live access checks, and revocation webhook deliveries will appear here."
        />
      )}
      {!eventsQuery.isLoading && events.length > 0 && isMobile && (
        <div className="space-y-3">
          {events.map((ev) => (
            <MobileCard key={ev.id}>
              <MobileCardHeader>
                <div>
                  <p className="font-medium text-sm text-text">{getEventLabel(ev.event)}</p>
                  <p className="text-xs text-muted">{ev.app_slug}</p>
                </div>
                <Badge variant={getResultBadgeVariant(ev.result)}>{ev.result}</Badge>
              </MobileCardHeader>
              <MobileCardBody>
                <MobileCardContent>
                  {ev.member && (
                    <div className="flex items-center gap-2 mb-1.5">
                      <Avatar
                        size="xs"
                        name={ev.member.full_name}
                        avatarObjectKey={ev.member.avatar_object_key}
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-text truncate">
                          {ev.member.full_name}
                        </p>
                        {ev.member.email && (
                          <p className="text-xs text-muted truncate">{ev.member.email}</p>
                        )}
                      </div>
                    </div>
                  )}
                  {!ev.member && ev.auth_user_id && (
                    <p className="font-mono text-xs text-muted mb-1">
                      Auth ID: {ev.auth_user_id.slice(0, 8)}…
                    </p>
                  )}
                  <p className="text-xs text-muted">{formatDateTime(ev.created_at)}</p>
                  {ev.reason && <p className="text-xs text-muted mt-1">Reason: {ev.reason}</p>}
                </MobileCardContent>
              </MobileCardBody>
            </MobileCard>
          ))}
        </div>
      )}
      {!eventsQuery.isLoading && events.length > 0 && !isMobile && (
        <div className="overflow-hidden rounded-2xl border border-border bg-surface">
          <ListTable>
            <ListTableHead>
              <ListTableHeaderRow>
                <ListTableHeaderCell>Time</ListTableHeaderCell>
                <ListTableHeaderCell>App</ListTableHeaderCell>
                <ListTableHeaderCell>Member</ListTableHeaderCell>
                <ListTableHeaderCell>Event</ListTableHeaderCell>
                <ListTableHeaderCell>Result</ListTableHeaderCell>
                <ListTableHeaderCell>Reason</ListTableHeaderCell>
              </ListTableHeaderRow>
            </ListTableHead>
            <ListTableBody>
              {events.map((ev) => (
                <ListTableRow key={ev.id}>
                  <ListTableCell className="text-xs text-muted whitespace-nowrap">
                    {formatDateTime(ev.created_at)}
                  </ListTableCell>
                  <ListTableCell className="font-mono text-xs">{ev.app_slug}</ListTableCell>
                  <ListTableCell>
                    {ev.member && (
                      <div className="flex items-center gap-2 min-w-0">
                        <Avatar
                          size="xs"
                          name={ev.member.full_name}
                          avatarObjectKey={ev.member.avatar_object_key}
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-text truncate">
                            {ev.member.full_name}
                          </p>
                          {ev.member.email && (
                            <p className="text-xs text-muted truncate">{ev.member.email}</p>
                          )}
                        </div>
                      </div>
                    )}
                    {!ev.member && ev.auth_user_id && (
                      <span className="font-mono text-xs text-muted">
                        {ev.auth_user_id.slice(0, 8)}…
                      </span>
                    )}
                    {!ev.member && !ev.auth_user_id && (
                      <span className="text-xs text-muted">—</span>
                    )}
                  </ListTableCell>
                  <ListTableCell className="text-sm">{getEventLabel(ev.event)}</ListTableCell>
                  <ListTableCell>
                    <Badge variant={getResultBadgeVariant(ev.result)}>{ev.result}</Badge>
                  </ListTableCell>
                  <ListTableCell className="text-xs text-muted">{ev.reason ?? '—'}</ListTableCell>
                </ListTableRow>
              ))}
            </ListTableBody>
          </ListTable>
        </div>
      )}

      {events.length > 0 && (
        <AdminInfiniteScrollFooter
          currentCount={events.length}
          totalCount={totalCount}
          entityName="event"
          hasNextPage={hasNextPage}
          isFetchingNextPage={isFetchingNextPage}
          onFetchNextPage={() => fetchNextPage()}
          sentinelRef={sentinelRef}
        />
      )}
    </div>
  );
}
