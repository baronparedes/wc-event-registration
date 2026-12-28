import { Calendar } from 'lucide-react';

import { EmptyState } from '@/components/ui';
import { Skeleton } from '@/components/ui/Skeleton';
import { useAdminAuthQuery } from '@/hooks/domain/auth';
import { useMyConnectedAppsQuery } from '@/hooks/domain/connected-apps';
import { usePublicEventListingQuery } from '@/hooks/domain/events';
import { usePublicFormsQuery } from '@/hooks/domain/forms';
import { useCurrentProfileQuery } from '@/hooks/domain/members';
import { isFormSubmissionOpenNow } from '@/lib/domain/forms';
import {
  HubSection,
  PastEventList,
  RecruitmentHubBanner,
  WelcomeHelloBanner,
} from '@/pages/home/components';
import { CommunityWelcome } from '@/pages/home/components/CommunityWelcome';
import { ConnectedAppsHubSection } from '@/pages/home/components/ConnectedAppsHubSection';
import type { HubItem } from '@/pages/home/components/HubSection';

const PERMANENT_EXCUSE_ITEM: HubItem = {
  type: 'excuse',
  id: 'permanent-volunteer-excuse-request',
  title: 'Excuse Request',
  description:
    'Please use this registration form to request an excuse from your committed volunteer schedule. This helps us track and manage volunteer attendance effectively.',
  status: 'published',
};

const PERMANENT_LONG_LEAVE_ITEM: HubItem = {
  type: 'long-leave',
  id: 'permanent-volunteer-long-leave-request',
  title: 'Long Leave Request',
  description:
    'Going on a multi-week leave? Use this form to request a long leave (4+ weeks) from your Sunday commitments.',
  status: 'published',
};

export function HomePage() {
  const { data: adminAuth, isLoading: isAdminAuthLoading, isKioskSession } = useAdminAuthQuery();
  const { data: currentProfile } = useCurrentProfileQuery();
  const hasSignedInSession = !isAdminAuthLoading && !isKioskSession && Boolean(adminAuth?.session);
  const { data: myConnectedApps } = useMyConnectedAppsQuery(hasSignedInSession);
  const isVerifiedMember =
    !isAdminAuthLoading && !isKioskSession && Boolean(currentProfile?.member_id);
  const publicListingAuthScope = isVerifiedMember ? `member:${currentProfile?.member_id}` : 'anon';
  const {
    data: events,
    isLoading: eventsLoading,
    isError: eventsError,
  } = usePublicEventListingQuery(publicListingAuthScope);
  const {
    data: forms,
    isLoading: formsLoading,
    isError: formsError,
  } = usePublicFormsQuery(publicListingAuthScope);

  const visibleEvents =
    events?.filter(
      (e) => e.public_registration_access !== 'signed_in_members' || isVerifiedMember,
    ) ?? [];
  const openEvents = visibleEvents.filter((e) => e.listingStatus === 'open');
  const upcomingEvents = visibleEvents.filter((e) => e.listingStatus === 'upcoming');
  const pastEvents = visibleEvents.filter((e) => e.listingStatus === 'past');

  const openForms =
    forms?.filter(
      (f) => isFormSubmissionOpenNow(f) && (f.audience !== 'signed_in_members' || isVerifiedMember),
    ) ?? [];

  const isLoading = eventsLoading || formsLoading;

  const isLegacyExcuseEvent = (event: { id?: string; title?: string; slug?: string }) =>
    (event.title ?? '').toLowerCase().includes('excuse') ||
    (event.slug ?? '').toLowerCase().includes('excuse');

  const filteredOpenEvents = openEvents.filter((e) => !isLegacyExcuseEvent(e));
  const filteredUpcomingEvents = upcomingEvents.filter((e) => !isLegacyExcuseEvent(e));
  const filteredPastEvents = pastEvents.filter((e) => !isLegacyExcuseEvent(e));

  // Mix permanent excuse request, open events, and forms
  const availableItems: HubItem[] = [
    PERMANENT_EXCUSE_ITEM,
    ...(isVerifiedMember ? [PERMANENT_LONG_LEAVE_ITEM] : []),
    ...filteredOpenEvents.map((e) => ({ ...e, type: 'event' as const })),
    ...openForms.map((f) => ({ ...f, type: 'form' as const })),
  ];

  // Upcoming items (currently only events)
  const upcomingItems: HubItem[] = filteredUpcomingEvents.map((e) => ({
    ...e,
    type: 'event' as const,
  }));

  return (
    <>
      <section className="space-y-10">
        <WelcomeHelloBanner />
        <CommunityWelcome />
        {hasSignedInSession && myConnectedApps && myConnectedApps.length > 0 && (
          <ConnectedAppsHubSection apps={myConnectedApps} />
        )}
        {isLoading && (
          <div className="space-y-6" aria-hidden="true">
            <div className="space-y-3">
              <Skeleton className="h-5 w-44" />
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {Array.from({ length: 6 }).map((_, index) => (
                  <div
                    key={`events-skeleton-${index}`}
                    className="space-y-3 rounded-xl border border-border bg-surface p-5 shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <Skeleton className="h-5 w-2/3" />
                      <Skeleton className="h-5 w-14 rounded-full" />
                    </div>
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-5/6" />
                    <div className="space-y-2 pt-1">
                      <Skeleton className="h-3 w-1/3" />
                      <Skeleton className="h-3 w-1/2" />
                      <Skeleton className="h-3 w-2/5" />
                    </div>
                    <Skeleton className="mt-2 h-9 w-36" />
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {eventsError && (
          <p className="text-sm text-danger">Unable to load events. Please try again.</p>
        )}

        {formsError && (
          <p className="text-sm text-danger">Unable to load forms. Please try again.</p>
        )}

        {!isLoading && (
          <>
            {!eventsError &&
              !formsError &&
              availableItems.length === 0 &&
              upcomingItems.length === 0 && (
                <div className="border-y border-border py-8 sm:py-10">
                  <EmptyState
                    icon={<Calendar aria-hidden="true" className="h-6 w-6" />}
                    title="A quiet moment between activities"
                    description="There are no open registrations or forms right now."
                  />
                </div>
              )}

            <HubSection items={availableItems} title="Available Now" />
            <HubSection items={upcomingItems} title="Upcoming Events" />
            <PastEventList events={filteredPastEvents} />
            <RecruitmentHubBanner />
          </>
        )}
      </section>
    </>
  );
}
