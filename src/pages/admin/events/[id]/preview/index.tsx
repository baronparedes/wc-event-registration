import { useMemo, useState } from 'react';

import { FormInput, Settings } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';

import {
  InteractiveFieldsPreview,
  PreviewControlsBar,
  type PreviewRespondentMode,
  buildPreviewSlotMaps,
  extractPreviewMemberRoles,
  filterActiveEventFieldsForPreview,
  hasRoleAllotmentsConfigured,
} from '@/components/domain/preview';
import { AdminPageShell } from '@/components/layout';
import { AlertBanner, Button } from '@/components/ui';
import { EventHeaderCard } from '@/components/ui/EventHeaderCard';
import { ROUTE_PATHS, toRoute } from '@/config/constants';
import { useAdminAuthQuery } from '@/hooks/domain/auth';
import {
  useAdminEventFieldsQuery,
  useEventSlotAvailabilityQuery,
} from '@/hooks/domain/event-fields';
import { useAdminEventQuery } from '@/hooks/domain/events';
import {
  type AdminEvent,
  type EventAvailability,
  derivePublicRegistrationAccess,
} from '@/lib/domain/events';
import { EventNavigationLinks } from '@/pages/admin/events/components';
import { formatUtcDateTime } from '@/pages/events/[slug]/register/hooks/registrationFieldUtils';

function derivePreviewEventAvailability(event: AdminEvent): {
  availability: EventAvailability;
  notice: string;
  variant: 'info' | 'warning';
} {
  const totalCount =
    (event.member_registration_count ?? 0) + (event.public_registration_count ?? 0);

  if (event.status === 'draft') {
    return {
      availability: {
        status: 'unavailable',
        reason: 'not_found_or_unpublished',
        event,
        registration_count: totalCount,
      },
      notice:
        'Status: Draft — This event is not published yet and is hidden from respondents. You can test all fields and validations here.',
      variant: 'warning',
    };
  }

  if (event.status === 'archived') {
    return {
      availability: {
        status: 'unavailable',
        reason: 'registration_closed',
        event,
        registration_count: totalCount,
      },
      notice:
        'Status: Archived — This event is archived and no longer accepts live registrations. You can still test its fields here.',
      variant: 'warning',
    };
  }

  if (event.registration_mode === 'closed') {
    return {
      availability: {
        status: 'unavailable',
        reason: 'registration_closed',
        event,
        registration_count: totalCount,
      },
      notice:
        'Status: Published (Registration Closed) — Live registration is currently closed, but you can test validations here.',
      variant: 'warning',
    };
  }

  const nowMs = Date.now();
  const opensMs = event.registration_opens_at ? Date.parse(event.registration_opens_at) : null;
  const closesMs = event.registration_closes_at ? Date.parse(event.registration_closes_at) : null;

  if (opensMs !== null && !Number.isNaN(opensMs) && nowMs < opensMs) {
    return {
      availability: {
        status: 'unavailable',
        reason: 'not_open_yet',
        event,
        registration_count: totalCount,
      },
      notice:
        'Status: Published (Opens Soon) — Registration window has not started yet, but you can test validations here.',
      variant: 'warning',
    };
  }

  if (closesMs !== null && !Number.isNaN(closesMs) && nowMs > closesMs) {
    return {
      availability: {
        status: 'unavailable',
        reason: 'registration_closed',
        event,
        registration_count: totalCount,
      },
      notice:
        'Status: Published (Closed) — Registration window has ended, but you can test validations here.',
      variant: 'warning',
    };
  }

  return {
    availability: {
      status: 'available',
      reason: 'available',
      event,
      registration_count: totalCount,
    },
    notice:
      'Status: Published & Open — Live respondents can currently register for this event. Submissions here are simulated only.',
    variant: 'info',
  };
}

export function AdminEventPreviewPage() {
  const { id } = useParams<{ id: string }>();
  const { can } = useAdminAuthQuery();
  const canWrite = can('canWriteAdminData');

  const { data: event, isLoading: eventLoading, isError: eventError } = useAdminEventQuery(id);
  const { data: fields, isLoading: fieldsLoading } = useAdminEventFieldsQuery(id);
  const slotAvailabilityQuery = useEventSlotAvailabilityQuery(
    event?.status === 'published' ? event.id : undefined,
  );

  const [selectedMode, setSelectedMode] = useState<PreviewRespondentMode | null>(null);
  const [simulatedMemberRole, setSimulatedMemberRole] = useState('');

  const isLoading = eventLoading || fieldsLoading;

  const publicRegistrationAccess = event
    ? derivePublicRegistrationAccess({
        public_registration_access: event.metadata?.public_registration_access,
        allow_public_registrations: event.allow_public_registrations,
        require_id_lookup: event.require_id_lookup,
      })
    : 'members';

  const canToggleAudience = publicRegistrationAccess === 'members_and_public';
  let effectiveMode: PreviewRespondentMode = 'member';
  if (canToggleAudience) {
    effectiveMode = selectedMode ?? 'member';
  } else if (publicRegistrationAccess === 'public') {
    effectiveMode = 'guest';
  }

  let audienceBadgeLabel = 'Members Only';
  if (publicRegistrationAccess === 'public') {
    audienceBadgeLabel = 'Public Only';
  } else if (publicRegistrationAccess === 'signed_in_members') {
    audienceBadgeLabel = 'Signed-in Members Only';
  }

  const activeFields = useMemo(
    () => filterActiveEventFieldsForPreview(fields ?? [], effectiveMode),
    [fields, effectiveMode],
  );

  const showMemberRoleSelector = hasRoleAllotmentsConfigured(activeFields);
  const memberRoleOptions = useMemo(() => extractPreviewMemberRoles(activeFields), [activeFields]);

  const { remainingSlotsByFieldOption, remainingSlotsByRoleByFieldOption } = useMemo(
    () => buildPreviewSlotMaps(activeFields, slotAvailabilityQuery.data?.fields),
    [activeFields, slotAvailabilityQuery.data?.fields],
  );

  const fieldsSignature = activeFields.map((field) => `${field.id}:${field.field_key}`).join('|');

  const previewMeta = event ? derivePreviewEventAvailability(event) : null;
  const eventWindowText = event
    ? {
        opens: formatUtcDateTime(event.registration_opens_at),
        closes: formatUtcDateTime(event.registration_closes_at),
      }
    : null;

  const navLinks = id ? <EventNavigationLinks eventId={id} currentSection="preview" /> : undefined;

  return (
    <AdminPageShell>
      <AdminPageShell.Header
        breadcrumbs={[
          { label: 'Events', to: ROUTE_PATHS.adminEvents },
          {
            label: event?.title ?? 'Event',
            to: id && canWrite ? toRoute('adminEventDetail', { id }) : undefined,
          },
          { label: 'Preview' },
        ]}
        navLinks={navLinks}
        title="Event Preview"
        description={
          event
            ? `Test layout, conditional visibility, slot limits, and validations for ${event.title}`
            : 'Test event registration layout and validations without saving data'
        }
        actions={
          id && canWrite ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button asChild variant="outline">
                <Link to={toRoute('adminEventFields', { id })}>
                  <FormInput className="mr-1.5 h-4 w-4" />
                  Manage Fields
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link to={toRoute('adminEventDetail', { id })}>
                  <Settings className="mr-1.5 h-4 w-4" />
                  Edit Event
                </Link>
              </Button>
            </div>
          ) : undefined
        }
      />

      <AdminPageShell.Content isLoading={isLoading} loadingMessage="Loading event preview...">
        {eventError || !event ? (
          <AlertBanner
            variant="error"
            description={
              <>
                Event not found.{' '}
                <Link className="underline" to={ROUTE_PATHS.adminEvents}>
                  Back to events
                </Link>
              </>
            }
          />
        ) : (
          <div className="mx-auto max-w-4xl space-y-6">
            {previewMeta && (
              <PreviewControlsBar
                entityLabel="event"
                statusNotice={previewMeta.notice}
                statusVariant={previewMeta.variant}
                canToggleAudience={canToggleAudience}
                audienceBadgeLabel={audienceBadgeLabel}
                respondentMode={effectiveMode}
                onRespondentModeChange={setSelectedMode}
                showMemberRoleSelector={showMemberRoleSelector}
                memberRoleOptions={memberRoleOptions}
                simulatedMemberRole={simulatedMemberRole}
                onSimulatedMemberRoleChange={setSimulatedMemberRole}
              />
            )}

            <EventHeaderCard
              slug={event.slug}
              isLoading={false}
              isError={false}
              availability={previewMeta?.availability}
              isGateReady={previewMeta?.availability.status === 'available'}
              eventWindowText={eventWindowText}
              defaultExpanded
            />

            <InteractiveFieldsPreview
              key={`${effectiveMode}-${fieldsSignature}`}
              entityType="event"
              fields={activeFields}
              memberRole={effectiveMode === 'member' ? simulatedMemberRole || undefined : undefined}
              remainingSlotsByFieldOption={remainingSlotsByFieldOption}
              remainingSlotsByRoleByFieldOption={remainingSlotsByRoleByFieldOption}
            />
          </div>
        )}
      </AdminPageShell.Content>
    </AdminPageShell>
  );
}
